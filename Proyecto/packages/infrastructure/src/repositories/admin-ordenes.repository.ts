import { sql, type SQL } from "drizzle-orm";
import type {
  AdminOrdenesRepository,
  ComunaConOrdenes,
  EstadoDevolucion,
  FiltrosOrdenesAdmin,
  FiltrosReembolsosAdmin,
  OrdenAdminFila,
  ReembolsoAdminFila
} from "@cotizapp/domain";
import { consultar, type DbClient } from "../db/client.js";

// Listados del panel de administracion (2026-12-12): GET /admin/ordenes y
// GET /reembolsos. SQL escrito a mano (como el catalogo) para resolver todo en
// una consulta por pagina: sin N+1 ni lineas de detalle.
//
// Fechas: el driver (typeCast de Drizzle) entrega DATETIME como texto UTC
// "yyyy-mm-dd hh:mm:ss"; los parametros de fecha se mandan en el mismo
// formato.

const aFechaSql = (d: Date) => d.toISOString().slice(0, 19).replace("T", " ");
const deFechaSql = (v: unknown): Date => (v instanceof Date ? v : new Date(`${String(v).replace(" ", "T")}Z`));
const fechaONull = (v: unknown) => (v === null || v === undefined ? null : deFechaSql(v));
const escaparLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
const json = (v: unknown): Record<string, unknown> => {
  if (v === null || v === undefined) return {};
  if (typeof v === "string") {
    try {
      return JSON.parse(v) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return v as Record<string, unknown>;
};
const texto = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);

/** Condicion de busqueda libre: folio, cliente, correo, organizacion y RUT (con o sin puntos y guion). */
function condicionBusqueda(q: string, extra: SQL[] = []): SQL {
  const patron = `%${escaparLike(q)}%`;
  const partes: SQL[] = [
    sql`o.codigo LIKE ${patron}`,
    sql`u.nombre LIKE ${patron}`,
    sql`u.email LIKE ${patron}`,
    sql`org.razon_social LIKE ${patron}`,
    sql`org.nombre_fantasia LIKE ${patron}`,
    ...extra
  ];
  const rut = q.replace(/[.\-\s]/g, "");
  if (/^\d{3,}[\dkK]?$/.test(rut)) {
    partes.push(sql`REPLACE(REPLACE(org.rut, '.', ''), '-', '') LIKE ${`%${rut}%`}`);
  }
  return sql`(${sql.join(partes, sql` OR `)})`;
}

const y = (conds: SQL[]) => (conds.length ? sql`WHERE ${sql.join(conds, sql` AND `)}` : sql``);

interface FilaOrden {
  id: number;
  codigo: string;
  estado: OrdenAdminFila["estado"];
  estado_pago: OrdenAdminFila["estadoPago"];
  medio_pago: OrdenAdminFila["medioPago"];
  creada_en: unknown;
  pagado_en: unknown;
  comuna: string | null;
  cliente: string;
  email: string;
  organizacion: string;
  rut: string;
  subtotal: number;
  costo_despacho_total: number;
  comision_total: number;
  total: number;
  envios: number;
}

interface FilaReembolso {
  id: number;
  folio: number;
  monto: number;
  emitido_en: unknown;
  orden_id: number;
  codigo: string;
  estado: OrdenAdminFila["estado"];
  estado_pago: OrdenAdminFila["estadoPago"];
  orden_total: number;
  cliente: string;
  organizacion: string;
  rut: string;
  datos_reembolso: unknown;
  emitido_por: string | null;
  datos_devolucion: unknown;
  devolucion: EstadoDevolucion;
  tipo: "total" | "parcial";
}

export class DrizzleAdminOrdenesRepository implements AdminOrdenesRepository {
  constructor(private readonly db: DbClient) {}

  async listarOrdenes(f: FiltrosOrdenesAdmin) {
    const conds: SQL[] = [];
    if (f.estado) conds.push(sql`o.estado = ${f.estado}`);
    if (f.medioPago) conds.push(sql`o.medio_pago = ${f.medioPago}`);
    if (f.comunaId) conds.push(sql`d.comuna_id = ${f.comunaId}`);
    if (f.conProblema) {
      // Misma regla que DrizzlePendientesRepository (contador del menu).
      const limite = aFechaSql(new Date(f.conProblema.ahora.getTime() - f.conProblema.horasAtraso * 3600_000));
      conds.push(sql`((o.estado = 'pendiente_pago' AND o.estado_pago = 'fallido')
        OR (o.estado IN ('pagada', 'en_preparacion') AND o.pagado_en IS NOT NULL AND o.pagado_en < ${limite}))`);
    }
    if (f.desde) conds.push(sql`o.creada_en >= ${aFechaSql(f.desde)}`);
    if (f.hastaExclusivo) conds.push(sql`o.creada_en < ${aFechaSql(f.hastaExclusivo)}`);
    if (f.q) conds.push(condicionBusqueda(f.q));
    const desde = sql`
      FROM orden o
      JOIN usuario u ON u.id = o.usuario_id
      JOIN organizacion org ON org.id = o.organizacion_id
      LEFT JOIN direccion d ON d.id = o.direccion_entrega_id
      LEFT JOIN comuna c ON c.id = d.comuna_id
      ${y(conds)}`;

    const [conteo] = await consultar<{ n: number }>(this.db, sql`SELECT COUNT(*) AS n ${desde}`);
    const filas = await consultar<FilaOrden>(
      this.db,
      sql`SELECT o.id, o.codigo, o.estado, o.estado_pago, o.medio_pago, o.creada_en, o.pagado_en,
                 c.nombre AS comuna, u.nombre AS cliente, u.email, org.razon_social AS organizacion, org.rut,
                 o.subtotal, o.costo_despacho_total, o.comision_total, o.total,
                 (SELECT COUNT(*) FROM orden_envio e WHERE e.orden_id = o.id) AS envios
          ${desde}
          ORDER BY o.creada_en DESC, o.id DESC
          LIMIT ${f.tamano} OFFSET ${(f.pagina - 1) * f.tamano}`
    );
    const items = filas.map(
      (r): OrdenAdminFila => ({
        id: Number(r.id),
        codigo: r.codigo,
        estado: r.estado,
        estadoPago: r.estado_pago,
        medioPago: r.medio_pago ?? null,
        creadaEn: deFechaSql(r.creada_en),
        pagadoEn: fechaONull(r.pagado_en),
        comuna: r.comuna ?? null,
        cliente: { nombre: r.cliente, email: r.email, organizacion: r.organizacion, rut: r.rut },
        subtotal: Number(r.subtotal),
        costoDespachoTotal: Number(r.costo_despacho_total),
        comisionTotal: Number(r.comision_total),
        total: Number(r.total),
        envios: Number(r.envios)
      })
    );
    return { items, total: Number(conteo?.n ?? 0) };
  }

  async comunasConOrdenes(): Promise<ComunaConOrdenes[]> {
    const filas = await consultar<{ id: number; nombre: string; ordenes: number }>(
      this.db,
      sql`SELECT c.id, c.nombre, COUNT(*) AS ordenes
          FROM orden o
          JOIN direccion d ON d.id = o.direccion_entrega_id
          JOIN comuna c ON c.id = d.comuna_id
          GROUP BY c.id, c.nombre
          ORDER BY c.nombre`
    );
    return filas.map((r) => ({ id: Number(r.id), nombre: r.nombre, ordenes: Number(r.ordenes) }));
  }

  // Un reembolso = una nota de credito (DTE 61). Su motivo y quien lo emitio
  // salen de la ultima auditoria "reembolsar" con ese notaCreditoId; la
  // devolucion, de la ultima "editar" con operacion devolucion_pasarela (igual
  // que DrizzleDocumentoTributarioRepository.listarReembolsos). Las dos se
  // agrupan una sola vez en tablas derivadas, no por fila.
  async listarReembolsos(f: FiltrosReembolsosAdmin) {
    const notaId = sql`CAST(JSON_UNQUOTE(JSON_EXTRACT(datos_despues, '$.notaCreditoId')) AS UNSIGNED)`;
    const devolucion = sql`(CASE WHEN ad.id IS NULL THEN 'manual'
      WHEN JSON_UNQUOTE(JSON_EXTRACT(ad.datos_despues, '$.resultado')) = 'ok' THEN 'devuelto' ELSE 'fallido' END)`;
    // esTotal (auditoria): la nota completo el reembolso de la orden. Sin auditoria: la nota cubre el total.
    const tipo = sql`(CASE WHEN COALESCE(JSON_UNQUOTE(JSON_EXTRACT(ar.datos_despues, '$.esTotal')) = 'true', dt.total >= o.total)
      THEN 'total' ELSE 'parcial' END)`;

    const conds: SQL[] = [sql`dt.tipo_dte = 61`];
    if (f.desde) conds.push(sql`dt.emitido_en >= ${aFechaSql(f.desde)}`);
    if (f.hastaExclusivo) conds.push(sql`dt.emitido_en < ${aFechaSql(f.hastaExclusivo)}`);
    if (f.devolucion) conds.push(sql`${devolucion} = ${f.devolucion}`);
    if (f.tipo) conds.push(sql`${tipo} = ${f.tipo}`);
    if (f.q) {
      const folio = /^\d{1,9}$/.test(f.q.trim()) ? [sql`dt.folio = ${Number(f.q.trim())}`] : [];
      conds.push(condicionBusqueda(f.q, folio));
    }
    const desde = sql`
      FROM documento_tributario dt
      JOIN orden o ON o.id = dt.orden_id
      JOIN usuario u ON u.id = o.usuario_id
      JOIN organizacion org ON org.id = o.organizacion_id
      LEFT JOIN (
        SELECT ${notaId} AS nc, MAX(id) AS id FROM auditoria_log
        WHERE entidad = 'orden' AND accion = 'reembolsar' GROUP BY nc
      ) ultr ON ultr.nc = dt.id
      LEFT JOIN auditoria_log ar ON ar.id = ultr.id
      LEFT JOIN usuario ue ON ue.id = ar.usuario_id
      LEFT JOIN (
        SELECT ${notaId} AS nc, MAX(id) AS id FROM auditoria_log
        WHERE entidad = 'orden' AND accion = 'editar'
          AND JSON_UNQUOTE(JSON_EXTRACT(datos_despues, '$.operacion')) = 'devolucion_pasarela' GROUP BY nc
      ) ultd ON ultd.nc = dt.id
      LEFT JOIN auditoria_log ad ON ad.id = ultd.id
      ${y(conds)}`;

    const [res] = await consultar<{ n: number; monto: number | null; amano: number | null }>(
      this.db,
      sql`SELECT COUNT(*) AS n, SUM(dt.total) AS monto, SUM(${devolucion} <> 'devuelto') AS amano ${desde}`
    );
    const filas = await consultar<FilaReembolso>(
      this.db,
      sql`SELECT dt.id, dt.folio, dt.total AS monto, dt.emitido_en,
                 o.id AS orden_id, o.codigo, o.estado, o.estado_pago, o.total AS orden_total,
                 u.nombre AS cliente, org.razon_social AS organizacion, org.rut,
                 ar.datos_despues AS datos_reembolso, ue.nombre AS emitido_por,
                 ad.datos_despues AS datos_devolucion, ${devolucion} AS devolucion, ${tipo} AS tipo
          ${desde}
          ORDER BY dt.emitido_en DESC, dt.id DESC
          LIMIT ${f.tamano} OFFSET ${(f.pagina - 1) * f.tamano}`
    );
    const items = filas.map((r): ReembolsoAdminFila => {
      const re = json(r.datos_reembolso);
      const de = json(r.datos_devolucion);
      return {
        notaCreditoId: Number(r.id),
        folio: Number(r.folio),
        monto: Number(r.monto),
        emitidoEn: deFechaSql(r.emitido_en),
        motivo: texto(re.motivo),
        emitidoPor: r.emitido_por ?? null,
        tipo: r.tipo,
        devolucion: r.devolucion,
        devolucionPasarela: texto(de.pasarela),
        devolucionReferencia: texto(de.referenciaDevolucion),
        devolucionError: texto(de.error),
        orden: {
          id: Number(r.orden_id),
          codigo: r.codigo,
          estado: r.estado,
          estadoPago: r.estado_pago,
          total: Number(r.orden_total),
          cliente: r.cliente,
          organizacion: r.organizacion,
          rut: r.rut
        }
      };
    });
    const total = Number(res?.n ?? 0);
    return {
      items,
      total,
      resumen: { cantidad: total, monto: Number(res?.monto ?? 0), porDevolverAMano: Number(res?.amano ?? 0) }
    };
  }
}
