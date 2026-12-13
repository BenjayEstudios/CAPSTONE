import { sql, type SQL } from "drizzle-orm";
import type {
  AnalisisRepository,
  CompradoresPeriodo,
  DemandaComuna,
  EventosPeriodo,
  MontoDia,
  ProveedorVolumen,
  RangoMes,
  ResumenUsoListaIA,
  TotalesAnalisis,
  UsoListaIA,
  UsoListaIARepository,
  VentaCategoria,
  VentaProductoAnalisis
} from "@cotizapp/domain";
import { consultar, type DbClient } from "../db/client.js";
import { auditoriaLog } from "../db/schema/auditoria-log.schema.js";
import { fechaChileDe } from "./analitica.repository.js";

// BI descriptivo del admin (GET /dashboard/analisis, 2026-12-12). Solo
// lectura y agregados en SQL; cada metodo es una consulta (sin N+1).
// Orden contada (igual que el dashboard, KAN-113): estado_pago = 'pagado' y
// estado <> 'reembolsada', por creada_en. Usa ix_orden_estado_pago
// (estado_pago, creada_en) para el rango.

const n = (v: unknown): number => Number(v ?? 0);
// mysql2 formatea un Date en hora local: se pasa ya como texto UTC (como en analitica.repository).
const utc = (d: Date): string => d.toISOString().slice(0, 19).replace("T", " ");
const contada = (r: RangoMes, a = "o"): SQL =>
  sql`${sql.raw(a)}.estado_pago = 'pagado' AND ${sql.raw(a)}.estado <> 'reembolsada' AND ${sql.raw(a)}.creada_en >= ${utc(r.desde)} AND ${sql.raw(a)}.creada_en < ${utc(r.hastaExclusivo)}`;
// Monto de la orden menos sus notas de credito parciales (DTE 61), como el dashboard.
const montoNeto = sql`o.total - COALESCE((SELECT SUM(d.total) FROM documento_tributario d WHERE d.orden_id = o.id AND d.tipo_dte = 61), 0)`;
// Lineas de envios no cancelados de ordenes contadas.
const lineasContadas = (r: RangoMes): SQL => sql`
  FROM orden_linea ol
  JOIN orden_envio oe ON oe.id = ol.orden_envio_id AND oe.estado <> 'cancelado'
  JOIN orden o ON o.id = oe.orden_id
  JOIN producto p ON p.id = ol.producto_id
  WHERE ${contada(r)}`;

export class DrizzleAnalisisRepository implements AnalisisRepository {
  constructor(private readonly db: DbClient) {}

  async totales(r: RangoMes): Promise<TotalesAnalisis> {
    const [f] = await consultar<{ ordenes: number; gmv: string | null; comision: string | null }>(
      this.db,
      sql`
        SELECT COUNT(*) AS ordenes,
               SUM(${montoNeto}) AS gmv,
               SUM((SELECT COALESCE(SUM(oe.comision_monto), 0) FROM orden_envio oe WHERE oe.orden_id = o.id AND oe.estado <> 'cancelado')) AS comision
        FROM orden o
        WHERE ${contada(r)}`
    );
    return { ordenes: n(f?.ordenes), gmv: n(f?.gmv), comision: n(f?.comision) };
  }

  // Por hora UTC y despues a dia de Chile (MySQL no tiene las zonas cargadas, KAN-218).
  async montoPorDia(r: RangoMes): Promise<MontoDia[]> {
    const filas = await consultar<{ hora: string; monto: string }>(
      this.db,
      sql`
        SELECT DATE_FORMAT(o.creada_en, '%Y-%m-%dT%H') AS hora, SUM(${montoNeto}) AS monto
        FROM orden o
        WHERE ${contada(r)}
        GROUP BY hora`
    );
    const porDia = new Map<string, number>();
    for (const x of filas) {
      const fecha = fechaChileDe(new Date(`${x.hora}:00:00.000Z`));
      porDia.set(fecha, (porDia.get(fecha) ?? 0) + n(x.monto));
    }
    return [...porDia.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([fecha, monto]) => ({ fecha, monto }));
  }

  async ventasPorCategoria(r: RangoMes): Promise<VentaCategoria[]> {
    const filas = await consultar<{ categoriaId: number; nombre: string; monto: string }>(
      this.db,
      sql`
        SELECT COALESCE(cp.id, c.id) AS categoriaId, COALESCE(cp.nombre, c.nombre) AS nombre, SUM(ol.total_linea) AS monto
        FROM orden_linea ol
        JOIN orden_envio oe ON oe.id = ol.orden_envio_id AND oe.estado <> 'cancelado'
        JOIN orden o ON o.id = oe.orden_id
        JOIN producto p ON p.id = ol.producto_id
        JOIN categoria c ON c.id = p.categoria_id
        LEFT JOIN categoria cp ON cp.id = c.padre_id
        WHERE ${contada(r)}
        GROUP BY COALESCE(cp.id, c.id), COALESCE(cp.nombre, c.nombre)
        ORDER BY monto DESC, categoriaId`
    );
    return filas.map((f) => ({ categoriaId: n(f.categoriaId), nombre: f.nombre, monto: n(f.monto) }));
  }

  async topProductos(r: RangoMes, limite: number): Promise<VentaProductoAnalisis[]> {
    const filas = await consultar<{ productoId: number; nombre: string; cajas: string; monto: string }>(
      this.db,
      sql`
        SELECT ol.producto_id AS productoId, p.nombre AS nombre, SUM(ol.cantidad) AS cajas, SUM(ol.total_linea) AS monto
        ${lineasContadas(r)}
        GROUP BY ol.producto_id, p.nombre
        ORDER BY monto DESC, productoId
        LIMIT ${limite}`
    );
    return filas.map((f) => ({ productoId: n(f.productoId), nombre: f.nombre, cajas: n(f.cajas), monto: n(f.monto) }));
  }

  async topProveedores(r: RangoMes, limite: number): Promise<ProveedorVolumen[]> {
    const filas = await consultar<{ proveedorId: number; nombre: string; ordenes: number; skus: number; monto: string }>(
      this.db,
      sql`
        SELECT oe.proveedor_id AS proveedorId, COALESCE(org.nombre_fantasia, org.razon_social) AS nombre,
               COUNT(DISTINCT oe.orden_id) AS ordenes,
               (SELECT COUNT(DISTINCT ol.producto_id) FROM orden_linea ol
                  JOIN orden_envio oe2 ON oe2.id = ol.orden_envio_id AND oe2.estado <> 'cancelado'
                  JOIN orden o2 ON o2.id = oe2.orden_id
                 WHERE oe2.proveedor_id = oe.proveedor_id AND ${contada(r, "o2")}) AS skus,
               SUM(oe.subtotal) AS monto
        FROM orden_envio oe
        JOIN orden o ON o.id = oe.orden_id
        JOIN organizacion org ON org.id = oe.proveedor_id
        WHERE oe.estado <> 'cancelado' AND ${contada(r)}
        GROUP BY oe.proveedor_id, org.nombre_fantasia, org.razon_social
        ORDER BY monto DESC, proveedorId
        LIMIT ${limite}`
    );
    return filas.map((f) => ({ proveedorId: n(f.proveedorId), nombre: f.nombre, ordenes: n(f.ordenes), skus: n(f.skus), monto: n(f.monto) }));
  }

  // Nuevo = la primera orden pagada de la organizacion cae dentro del periodo.
  async compradores(r: RangoMes): Promise<CompradoresPeriodo> {
    const [f] = await consultar<{ total: number; nuevos: string | null }>(
      this.db,
      sql`
        SELECT COUNT(*) AS total, SUM(t.primera >= ${utc(r.desde)}) AS nuevos
        FROM (
          SELECT o.organizacion_id,
                 (SELECT MIN(o2.creada_en) FROM orden o2 WHERE o2.organizacion_id = o.organizacion_id AND o2.estado_pago = 'pagado') AS primera
          FROM orden o
          WHERE ${contada(r)}
          GROUP BY o.organizacion_id
        ) t`
    );
    return { total: n(f?.total), nuevos: n(f?.nuevos) };
  }

  async comunas(r: RangoMes, limite: number): Promise<DemandaComuna[]> {
    const filas = await consultar<{ comunaId: number; nombre: string; ordenes: number; monto: string }>(
      this.db,
      sql`
        SELECT cm.id AS comunaId, cm.nombre AS nombre, COUNT(*) AS ordenes, SUM(${montoNeto}) AS monto
        FROM orden o
        JOIN direccion d ON d.id = o.direccion_entrega_id
        JOIN comuna cm ON cm.id = d.comuna_id
        WHERE ${contada(r)}
        GROUP BY cm.id, cm.nombre
        ORDER BY ordenes DESC, monto DESC, comunaId
        LIMIT ${limite}`
    );
    return filas.map((f) => ({ comunaId: n(f.comunaId), nombre: f.nombre, ordenes: n(f.ordenes), monto: n(f.monto) }));
  }

  // Particiones del rango + ix_evento_analitico_tipo_evento (como kpisPlataforma).
  async eventos(r: RangoMes): Promise<EventosPeriodo> {
    const [f] = await consultar<Record<keyof EventosPeriodo, string | null>>(
      this.db,
      sql`
        SELECT SUM(tipo_evento = 'vista_producto') AS vistas,
               SUM(tipo_evento = 'click_oferta') AS clicks,
               SUM(tipo_evento = 'click_oferta' AND convirtio = 1) AS conversiones,
               SUM(tipo_evento = 'busqueda') AS busquedas,
               SUM(tipo_evento = 'busqueda' AND resultados = 0) AS sinResultados
        FROM evento_analitico
        WHERE creado_en >= ${utc(r.desde)} AND creado_en < ${utc(r.hastaExclusivo)}`
    );
    return { vistas: n(f?.vistas), clicks: n(f?.clicks), conversiones: n(f?.conversiones), busquedas: n(f?.busquedas), sinResultados: n(f?.sinResultados) };
  }

  async terminosSinResultados(r: RangoMes, limite: number) {
    const filas = await consultar<{ termino: string; veces: number }>(
      this.db,
      sql`
        SELECT LOWER(TRIM(termino)) AS termino, COUNT(*) AS veces
        FROM evento_analitico
        WHERE tipo_evento = 'busqueda' AND resultados = 0
          AND creado_en >= ${utc(r.desde)} AND creado_en < ${utc(r.hastaExclusivo)}
        GROUP BY LOWER(TRIM(termino))
        ORDER BY veces DESC, termino
        LIMIT ${limite}`
    );
    return filas.map((f) => ({ termino: f.termino, veces: n(f.veces) }));
  }
}

/** Entidad de auditoria_log que registra cada uso de la lectura con IA (KAN-236). */
export const ENTIDAD_USO_LISTA_IA = "lista_precios_ia";

// Uso de la lectura de listas con IA: una fila 'crear' en auditoria_log por
// solicitud (entidad_id = proveedor), con los conteos en datos_despues. Sin
// cambios de esquema; el resumen usa auditoria_log_entidad_idx.
export class DrizzleUsoListaIARepository implements UsoListaIARepository {
  constructor(private readonly db: DbClient) {}

  async registrar(u: UsoListaIA): Promise<void> {
    await this.db.insert(auditoriaLog).values({
      usuarioId: u.usuarioId,
      entidad: ENTIDAD_USO_LISTA_IA,
      entidadId: u.proveedorId,
      accion: "crear",
      datosAntes: null,
      datosDespues: {
        leyoIA: u.leyoIA ? 1 : 0,
        simulacion: u.simulacion ? 1 : 0,
        filas: u.filas,
        reconocidas: u.reconocidas,
        noEncontradas: u.noEncontradas,
        creadas: u.creadas,
        actualizadas: u.actualizadas,
        sinCambios: u.sinCambios,
        errores: u.errores,
        modelo: u.modelo,
        tipoArchivo: u.tipoArchivo
      }
    });
  }

  async resumen(r: RangoMes): Promise<ResumenUsoListaIA> {
    const k = (campo: string) => sql.raw(`CAST(JSON_EXTRACT(datos_despues, '$.${campo}') AS UNSIGNED)`);
    const [f] = await consultar<Record<keyof ResumenUsoListaIA, string | null>>(
      this.db,
      sql`
        SELECT SUM(${k("leyoIA")} = 1) AS lecturas,
               SUM(IF(${k("leyoIA")} = 1, ${k("filas")}, 0)) AS filasLeidas,
               SUM(IF(${k("leyoIA")} = 1, ${k("reconocidas")}, 0)) AS filasReconocidas,
               SUM(${k("simulacion")} = 0) AS aplicaciones,
               SUM(IF(${k("simulacion")} = 0, ${k("creadas")}, 0)) AS ofertasCreadas,
               SUM(IF(${k("simulacion")} = 0, ${k("actualizadas")}, 0)) AS ofertasActualizadas,
               COUNT(DISTINCT entidad_id) AS proveedores
        FROM auditoria_log
        WHERE entidad = ${ENTIDAD_USO_LISTA_IA}
          AND creado_en >= ${utc(r.desde)} AND creado_en < ${utc(r.hastaExclusivo)}`
    );
    return {
      lecturas: n(f?.lecturas),
      filasLeidas: n(f?.filasLeidas),
      filasReconocidas: n(f?.filasReconocidas),
      aplicaciones: n(f?.aplicaciones),
      ofertasCreadas: n(f?.ofertasCreadas),
      ofertasActualizadas: n(f?.ofertasActualizadas),
      proveedores: n(f?.proveedores)
    };
  }
}
