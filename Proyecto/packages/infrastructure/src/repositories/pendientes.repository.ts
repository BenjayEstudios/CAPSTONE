import { sql, type SQL } from "drizzle-orm";
import type { ModuloPendiente, PendientesRepository, ResumenPendientes } from "@cotizapp/domain";
import { consultar, type DbClient } from "../db/client.js";

const aFechaSql = (d: Date) => d.toISOString().slice(0, 19).replace("T", " ");

// Contadores del menu del admin (2026-12-12). Cada uno es un COUNT sobre
// columnas con indice (estado, tipo) y se piden en paralelo; el menu los
// refresca cada 60 s, asi que tienen que ser baratos.
export class DrizzlePendientesRepository implements PendientesRepository {
  constructor(private readonly db: DbClient) {}

  async contar(modulos: ModuloPendiente[], opciones: { horasAtraso: number; ahora: Date }): Promise<ResumenPendientes> {
    const limite = aFechaSql(new Date(opciones.ahora.getTime() - opciones.horasAtraso * 3600_000));
    const consultas: Record<ModuloPendiente, SQL> = {
      moderacion: sql`SELECT COUNT(*) AS n FROM moderacion_caso WHERE estado = 'abierto'`,
      proveedores: sql`
        SELECT COUNT(*) AS n FROM organizacion o
        WHERE o.tipo = 'proveedor'
          AND (o.estado = 'en_revision'
               OR (o.estado = 'activa' AND EXISTS (
                 SELECT 1 FROM proveedor_documento d WHERE d.proveedor_id = o.id AND d.revision_estado = 'pendiente')))`,
      ordenes: sql`
        SELECT COUNT(*) AS n FROM orden
        WHERE (estado = 'pendiente_pago' AND estado_pago = 'fallido')
           OR (estado IN ('pagada', 'en_preparacion') AND pagado_en IS NOT NULL AND pagado_en < ${limite})`,
      reembolsos: sql`
        SELECT
          (SELECT COUNT(*) FROM moderacion_caso WHERE tipo = 'reembolso' AND estado = 'abierto')
          + (SELECT COUNT(*)
             FROM (
               SELECT CAST(JSON_UNQUOTE(JSON_EXTRACT(datos_despues, '$.notaCreditoId')) AS UNSIGNED) AS nc, MAX(id) AS id
               FROM auditoria_log
               WHERE entidad = 'orden' AND accion = 'editar'
                 AND JSON_UNQUOTE(JSON_EXTRACT(datos_despues, '$.operacion')) = 'devolucion_pasarela'
               GROUP BY nc
             ) ult
             JOIN auditoria_log a ON a.id = ult.id
             JOIN documento_tributario dt ON dt.id = ult.nc AND dt.tipo_dte = 61
             WHERE COALESCE(JSON_UNQUOTE(JSON_EXTRACT(a.datos_despues, '$.resultado')), '') <> 'ok') AS n`,
      liquidaciones: sql`SELECT COUNT(*) AS n FROM liquidacion WHERE estado = 'pendiente'`,
      anticipos: sql`SELECT COUNT(*) AS n FROM liquidacion_solicitud WHERE estado = 'pendiente'`
    };
    const valores = await Promise.all(
      modulos.map(async (m) => {
        const [fila] = await consultar<{ n: number | string }>(this.db, consultas[m]);
        return [m, Number(fila?.n ?? 0)] as const;
      })
    );
    return Object.fromEntries(valores);
  }
}
