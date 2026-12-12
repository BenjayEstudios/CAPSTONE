import { sql } from "drizzle-orm";
import type {
  AnaliticaRepository,
  EmbudoProducto,
  PotencialesComuna,
  ResumenBusquedas,
  StockDelMes,
  KpisPlataforma,
  RangoFechasAnalitica,
  TerminoSinResultados,
  TerminoSinResultadosEnCobertura,
  VentaProducto,
  VentaSemanal,
  VocabularioCategoria,
  PendientesProveedor
} from "@cotizapp/domain";
import { consultar, type DbClient } from "../db/client.js";

// MySQL devuelve SUM() como DECIMAL (string en mysql2) y NULL si no hay filas.
const n = (v: unknown): number => Number(v ?? 0);
const tasa = (parte: number, total: number): number | null => (total === 0 ? null : Math.round((parte / total) * 10000) / 10000);

const DIA = 24 * 60 * 60 * 1000;

// Drizzle guarda los datetime en UTC, pero un Date pasado como parametro en
// sql`` lo formatea mysql2 en hora local: se pasa ya como texto UTC.
const utc = (d: Date): string => d.toISOString().slice(0, 19).replace("T", " ");

// Semanas en hora de Chile (America/Santiago, con horario de verano), el
// criterio del proyecto (KAN-218): MySQL no tiene las zonas horarias cargadas,
// asi que el SQL agrupa por hora UTC y aca cada hora se pasa a su dia de Chile.
const diaChile = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" });
/** Dia calendario de Chile (AAAA-MM-DD) de un instante. */
export const fechaChileDe = (instante: Date): string => diaChile.format(instante);
/** Lunes (AAAA-MM-DD) de la semana de un dia calendario. */
export function lunesDe(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DIA).toISOString().slice(0, 10);
}

// Que cuenta como venta: envio no cancelado de una orden pagada, fechado
// por orden.creada_en. Compartido por las consultas del panel proveedor.
const ventaDelProveedor = (proveedorId: number, rango: RangoFechasAnalitica) => sql`
  oe.proveedor_id = ${proveedorId}
  AND oe.estado <> 'cancelado'
  AND o.estado_pago = 'pagado'
  AND o.creada_en >= ${utc(rango.desde)} AND o.creada_en < ${utc(rango.hasta)}`;

// Consultas de los paneles (KAN-143). SQL escrito a mano para que coincida
// con lo revisado con EXPLAIN en docs/CONSULTAS_ANALITICA.md; si se cambia
// una consulta, volver a revisar su plan.
export class DrizzleAnaliticaRepository implements AnaliticaRepository {
  constructor(private readonly db: DbClient) {}

  // Plan: orden_envio_proveedor_estado_idx -> orden por PRIMARY.
  async ventasPorSemana(proveedorId: number, rango: RangoFechasAnalitica): Promise<VentaSemanal[]> {
    const filas = await consultar<{ hora: string; envios: number; ventas: string; despacho: string; comision: string }>(
      this.db,
      sql`
        SELECT DATE_FORMAT(o.creada_en, '%Y-%m-%dT%H') AS hora,
               COUNT(*) AS envios,
               SUM(oe.subtotal) AS ventas,
               SUM(COALESCE(oe.costo_despacho, 0)) AS despacho,
               SUM(oe.comision_monto) AS comision
        FROM orden_envio oe
        JOIN orden o ON o.id = oe.orden_id
        WHERE ${ventaDelProveedor(proveedorId, rango)}
        GROUP BY hora`
    );
    // Cada hora UTC a la semana (lunes, hora de Chile) de su dia de Chile.
    const porSemana = new Map<string, { envios: number; ventas: number; despacho: number; comision: number }>();
    for (const f of filas) {
      const semana = lunesDe(fechaChileDe(new Date(`${f.hora}:00:00.000Z`)));
      const t = porSemana.get(semana) ?? { envios: 0, ventas: 0, despacho: 0, comision: 0 };
      porSemana.set(semana, { envios: t.envios + n(f.envios), ventas: t.ventas + n(f.ventas), despacho: t.despacho + n(f.despacho), comision: t.comision + n(f.comision) });
    }

    // Una fila por semana del rango (dias de Chile), con ceros donde no hubo ventas.
    const semanas: VentaSemanal[] = [];
    const ultimoDia = fechaChileDe(new Date(rango.hasta.getTime() - 1));
    for (let lunes = lunesDe(fechaChileDe(rango.desde)); lunes <= ultimoDia; lunes = lunesDe(new Date(Date.parse(`${lunes}T00:00:00Z`) + 7 * DIA).toISOString().slice(0, 10))) {
      const f = porSemana.get(lunes) ?? { envios: 0, ventas: 0, despacho: 0, comision: 0 };
      semanas.push({ semana: lunes, ...f, neto: f.ventas + f.despacho - f.comision });
    }
    return semanas;
  }

  // Plan: orden_envio_proveedor_estado_idx -> orden por PRIMARY -> orden_linea
  // por su FK (orden_envio_id) -> producto por PRIMARY.
  async ventasPorProducto(proveedorId: number, rango: RangoFechasAnalitica, limite = 10): Promise<VentaProducto[]> {
    const filas = await consultar<{ productoId: number; nombre: string; unidades: string; ventas: string }>(
      this.db,
      sql`
        SELECT l.producto_id AS productoId, p.nombre, SUM(l.cantidad) AS unidades, SUM(l.total_linea) AS ventas
        FROM orden_envio oe
        JOIN orden o ON o.id = oe.orden_id
        JOIN orden_linea l ON l.orden_envio_id = oe.id
        JOIN producto p ON p.id = l.producto_id
        WHERE ${ventaDelProveedor(proveedorId, rango)}
        GROUP BY l.producto_id, p.nombre
        ORDER BY ventas DESC, l.producto_id
        LIMIT ${limite}`
    );
    return filas.map((f) => ({ productoId: f.productoId, nombre: f.nombre, unidades: n(f.unidades), ventas: n(f.ventas) }));
  }

  // Una fila por oferta del proveedor (cualquier estado: una pausada pudo
  // tener clicks). Subconsultas correlacionadas porque el proveedor tiene
  // pocas ofertas y cada una se resuelve solo con el indice compuesto:
  // vistas con ix_evento_analitico_producto_id (producto_id, tipo_evento,
  // creado_en), clicks/conversiones con ix_evento_analitico_oferta_id
  // (oferta_id, creado_en, convirtio). El rango de fechas poda particiones.
  // Panel del proveedor (KAN-101). Cuatro consultas chicas por indice de
  // proveedor: ofertas (stock y conteo por estado), envios entregados sin
  // liquidar y por despachar, y liquidaciones pendientes.
  async pendientesProveedor(proveedorId: number, umbralStock: number): Promise<PendientesProveedor> {
    const [stockBajo, [ofertas], [envios], [liquidaciones]] = await Promise.all([
      consultar<{ ofertaId: number; productoId: number; producto: string; cajasDisponibles: number; cajasIniciales: number | null }>(
        this.db,
        sql`
          SELECT o.id AS ofertaId, o.producto_id AS productoId, p.nombre AS producto,
                 o.cajas_disponibles AS cajasDisponibles, o.cajas_iniciales AS cajasIniciales
          FROM oferta o JOIN producto p ON p.id = o.producto_id
          WHERE o.proveedor_id = ${proveedorId} AND o.estado = 'publicada'
            AND o.cajas_disponibles IS NOT NULL AND o.cajas_disponibles <= ${umbralStock}
          ORDER BY o.cajas_disponibles, o.id`
      ),
      consultar<{ publicadas: string; borradores: string }>(
        this.db,
        sql`
          SELECT COALESCE(SUM(estado = 'publicada'), 0) AS publicadas, COALESCE(SUM(estado = 'borrador'), 0) AS borradores
          FROM oferta WHERE proveedor_id = ${proveedorId}`
      ),
      consultar<{ sinLiquidar: string; porDespachar: string }>(
        this.db,
        sql`
          SELECT COALESCE(SUM(CASE WHEN oe.estado = 'entregado' AND oe.liquidacion_id IS NULL
                                   THEN oe.subtotal + COALESCE(oe.costo_despacho, 0) - oe.comision_monto END), 0) AS sinLiquidar,
                 COALESCE(SUM(oe.estado = 'por_despachar' AND o.estado_pago = 'pagado'), 0) AS porDespachar
          FROM orden_envio oe JOIN orden o ON o.id = oe.orden_id
          WHERE oe.proveedor_id = ${proveedorId}`
      ),
      consultar<{ pendientes: string }>(
        this.db,
        sql`SELECT COALESCE(SUM(monto_neto), 0) AS pendientes FROM liquidacion WHERE proveedor_id = ${proveedorId} AND estado = 'pendiente'`
      )
    ]);
    return {
      stockBajo: stockBajo.map((f) => ({ ...f, cajasDisponibles: n(f.cajasDisponibles), cajasIniciales: f.cajasIniciales === null ? null : n(f.cajasIniciales) })),
      entregadoSinLiquidar: n(envios?.sinLiquidar),
      liquidacionesPendientes: n(liquidaciones?.pendientes),
      enviosPorDespachar: n(envios?.porDespachar),
      ofertasPublicadas: n(ofertas?.publicadas),
      ofertasBorrador: n(ofertas?.borradores)
    };
  }

  async embudoPorProducto(proveedorId: number, rango: RangoFechasAnalitica): Promise<EmbudoProducto[]> {
    const filas = await consultar<{
      ofertaId: number; productoId: number; nombre: string; formato: string | null; estadoOferta: EmbudoProducto["estadoOferta"];
      vistas: number; clicks: number; conversiones: number; cajasVendidas: string | null;
    }>(
      this.db,
      sql`
        SELECT f.id AS ofertaId, f.producto_id AS productoId, p.nombre, p.formato, f.estado AS estadoOferta,
          (SELECT COUNT(*) FROM evento_analitico e
            WHERE e.producto_id = f.producto_id AND e.tipo_evento = 'vista_producto'
              AND e.creado_en >= ${utc(rango.desde)} AND e.creado_en < ${utc(rango.hasta)}) AS vistas,
          (SELECT COUNT(*) FROM evento_analitico e
            WHERE e.oferta_id = f.id AND e.creado_en >= ${utc(rango.desde)} AND e.creado_en < ${utc(rango.hasta)}) AS clicks,
          (SELECT COUNT(*) FROM evento_analitico e
            WHERE e.oferta_id = f.id AND e.convirtio = 1
              AND e.creado_en >= ${utc(rango.desde)} AND e.creado_en < ${utc(rango.hasta)}) AS conversiones,
          -- Venta = envio no cancelado de una orden pagada, fechada por la orden (como ventasPorProducto).
          (SELECT SUM(l.cantidad) FROM orden_linea l
            JOIN orden_envio oe ON oe.id = l.orden_envio_id AND oe.estado <> 'cancelado'
            JOIN orden o ON o.id = oe.orden_id AND o.estado_pago = 'pagado'
            WHERE l.oferta_id = f.id AND o.creada_en >= ${utc(rango.desde)} AND o.creada_en < ${utc(rango.hasta)}) AS cajasVendidas
        FROM oferta f
        JOIN producto p ON p.id = f.producto_id
        WHERE f.proveedor_id = ${proveedorId}
        ORDER BY f.producto_id`
    );
    return filas.map((f) => ({
      ofertaId: f.ofertaId,
      productoId: f.productoId,
      nombre: f.nombre,
      formato: f.formato,
      estadoOferta: f.estadoOferta,
      cajasVendidas: n(f.cajasVendidas),
      vistas: n(f.vistas),
      clicks: n(f.clicks),
      conversiones: n(f.conversiones),
      tasaClick: tasa(n(f.clicks), n(f.vistas)),
      tasaConversion: tasa(n(f.conversiones), n(f.clicks))
    }));
  }

  // Ofertas publicadas del proveedor (KAN-107). Las cajas del inicio del mes
  // salen del ultimo cambio de stock anterior al mes en
  // oferta_precio_historial (por su FK oferta_id); si no hay, de las cajas
  // iniciales de la oferta.
  async stockDelMes(proveedorId: number, inicioMes: Date): Promise<StockDelMes[]> {
    const filas = await consultar<{
      ofertaId: number; productoId: number; nombre: string; formato: string | null; cajasDisponibles: number | null;
      antesDelMes: number | null; cajasIniciales: number | null;
    }>(
      this.db,
      sql`
        SELECT f.id AS ofertaId, f.producto_id AS productoId, p.nombre, p.formato, f.cajas_disponibles AS cajasDisponibles,
          (SELECT h.cajas_nuevas FROM oferta_precio_historial h
            WHERE h.oferta_id = f.id AND h.cajas_nuevas IS NOT NULL AND h.cambiado_en < ${utc(inicioMes)}
            ORDER BY h.cambiado_en DESC, h.id DESC LIMIT 1) AS antesDelMes,
          f.cajas_iniciales AS cajasIniciales
        FROM oferta f
        JOIN producto p ON p.id = f.producto_id
        WHERE f.proveedor_id = ${proveedorId} AND f.estado = 'publicada'`
    );
    return filas.map((f) => ({
      ofertaId: f.ofertaId,
      productoId: f.productoId,
      nombre: f.nombre,
      formato: f.formato,
      cajasDisponibles: n(f.cajasDisponibles),
      cajasInicioMes: f.antesDelMes ?? f.cajasIniciales ?? null
    }));
  }

  // Clientes potenciales (KAN-107): organizaciones cuyos usuarios vieron (con
  // sesion iniciada) un producto que el proveedor ofrece y que en el mismo
  // rango se lo compraron a otro proveedor (envio no cancelado de una orden
  // pagada). Se ubican por la comuna de entrega de esa orden, o la de la
  // organizacion si fue retiro. Las vistas anonimas no cuentan: no se pueden
  // ligar a una compra. "cubre" mira proveedor_cobertura por comuna o region.
  async potencialesPorComuna(proveedorId: number, rango: RangoFechasAnalitica): Promise<PotencialesComuna[]> {
    const filas = await consultar<{ comunaId: number; comuna: string; region: string; clientes: number; cubre: number }>(
      this.db,
      sql`
        SELECT c.id AS comunaId, c.nombre AS comuna, c.region_nombre AS region, COUNT(DISTINCT x.organizacionId) AS clientes,
          EXISTS (SELECT 1 FROM proveedor_cobertura pc
                  WHERE pc.proveedor_id = ${proveedorId}
                    AND (pc.comuna_id = c.id OR (pc.comuna_id IS NULL AND pc.region_codigo = c.region_codigo))) AS cubre
        FROM (
          SELECT DISTINCT o.organizacion_id AS organizacionId, COALESCE(de.comuna_id, dorg.comuna_id) AS comunaId
          FROM evento_analitico e
          JOIN usuario u ON u.id = e.usuario_id
          JOIN oferta mia ON mia.producto_id = e.producto_id AND mia.proveedor_id = ${proveedorId}
          JOIN orden o ON o.organizacion_id = u.organizacion_id AND o.estado_pago = 'pagado'
            AND o.creada_en >= ${utc(rango.desde)} AND o.creada_en < ${utc(rango.hasta)}
          JOIN orden_envio oe ON oe.orden_id = o.id AND oe.proveedor_id <> ${proveedorId} AND oe.estado <> 'cancelado'
          JOIN orden_linea l ON l.orden_envio_id = oe.id AND l.producto_id = e.producto_id
          JOIN organizacion org ON org.id = o.organizacion_id
          LEFT JOIN direccion de ON de.id = o.direccion_entrega_id
          LEFT JOIN direccion dorg ON dorg.id = org.direccion_id
          WHERE e.tipo_evento = 'vista_producto'
            AND e.creado_en >= ${utc(rango.desde)} AND e.creado_en < ${utc(rango.hasta)}
        ) x
        JOIN comuna c ON c.id = x.comunaId
        GROUP BY c.id, c.nombre, c.region_nombre, c.region_codigo`
    );
    return filas.map((f) => ({ comunaId: f.comunaId, comuna: f.comuna, region: f.region, clientes: n(f.clientes), cubre: n(f.cubre) === 1 }));
  }

  // Dos consultas: ventas (ix_orden_estado_pago (estado_pago, creada_en))
  // y eventos (recorre solo las particiones del rango, que es lo que hay que
  // leer para contar todo).
  async kpisPlataforma(rango: RangoFechasAnalitica): Promise<KpisPlataforma> {
    const [ventas] = await consultar<{ ordenes: number; gmv: string; comisiones: string; clientes: number; proveedores: number }>(
      this.db,
      sql`
        SELECT COUNT(*) AS ordenes,
               -- GMV neto de reembolsos parciales (notas de credito), igual que el monto transado del dashboard.
               SUM(o.total - COALESCE((SELECT SUM(d.total) FROM documento_tributario d WHERE d.orden_id = o.id AND d.tipo_dte = 61), 0)) AS gmv,
               SUM(o.comision_total) AS comisiones,
               COUNT(DISTINCT o.organizacion_id) AS clientes,
               (SELECT COUNT(DISTINCT oe.proveedor_id)
                  FROM orden_envio oe JOIN orden o2 ON o2.id = oe.orden_id
                 WHERE oe.estado <> 'cancelado' AND o2.estado_pago = 'pagado'
                   AND o2.creada_en >= ${utc(rango.desde)} AND o2.creada_en < ${utc(rango.hasta)}) AS proveedores
        FROM orden o
        WHERE o.estado_pago = 'pagado' AND o.creada_en >= ${utc(rango.desde)} AND o.creada_en < ${utc(rango.hasta)}`
    );
    const [eventos] = await consultar<{ vistas: string; clicks: string; conversiones: string; busquedas: string; sinResultados: string }>(
      this.db,
      sql`
        SELECT SUM(tipo_evento = 'vista_producto') AS vistas,
               SUM(tipo_evento = 'click_oferta') AS clicks,
               SUM(tipo_evento = 'click_oferta' AND convirtio = 1) AS conversiones,
               SUM(tipo_evento = 'busqueda') AS busquedas,
               SUM(tipo_evento = 'busqueda' AND resultados = 0) AS sinResultados
        FROM evento_analitico
        WHERE creado_en >= ${utc(rango.desde)} AND creado_en < ${utc(rango.hasta)}`
    );

    const ordenes = n(ventas?.ordenes);
    const gmv = n(ventas?.gmv);
    const vistas = n(eventos?.vistas);
    const clicks = n(eventos?.clicks);
    // Conversiones reales (KAN-220): clics marcados al pagarse la orden.
    const conversiones = n(eventos?.conversiones);
    return {
      ordenes,
      gmv,
      ticketPromedio: ordenes === 0 ? null : Math.round(gmv / ordenes),
      comisiones: n(ventas?.comisiones),
      proveedoresConVentas: n(ventas?.proveedores),
      clientesConCompras: n(ventas?.clientes),
      vistas,
      clicks,
      conversiones,
      tasaClick: tasa(clicks, vistas),
      tasaConversion: tasa(conversiones, clicks),
      tasaVistaConversion: tasa(conversiones, vistas),
      busquedas: n(eventos?.busquedas),
      busquedasSinResultados: n(eventos?.sinResultados)
    };
  }

  // Dashboard del editor de catalogo (KAN-223). Mismo acceso que
  // terminosSinResultados: indice de tipo_evento y solo las particiones del
  // rango.
  async resumenBusquedas(rango: RangoFechasAnalitica): Promise<ResumenBusquedas> {
    const [fila] = await consultar<{ busquedas: number; sinResultados: string | null }>(
      this.db,
      sql`
        SELECT COUNT(*) AS busquedas, SUM(resultados = 0) AS sinResultados
        FROM evento_analitico
        WHERE tipo_evento = 'busqueda'
          AND creado_en >= ${utc(rango.desde)} AND creado_en < ${utc(rango.hasta)}`
    );
    return { busquedas: n(fila?.busquedas), sinResultados: n(fila?.sinResultados) };
  }

  // Plan: range scan en ix_evento_analitico_tipo_evento (tipo_evento,
  // creado_en) sobre las particiones del rango.
  async terminosSinResultados(rango: RangoFechasAnalitica, limite = 10): Promise<TerminoSinResultados[]> {
    const filas = await consultar<{ termino: string; veces: number }>(
      this.db,
      sql`
        SELECT LOWER(TRIM(termino)) AS termino, COUNT(*) AS veces
        FROM evento_analitico
        WHERE tipo_evento = 'busqueda' AND resultados = 0
          AND creado_en >= ${utc(rango.desde)} AND creado_en < ${utc(rango.hasta)}
        GROUP BY LOWER(TRIM(termino))
        ORDER BY veces DESC, termino
        LIMIT ${limite}`
    );
    return filas.map((f) => ({ termino: f.termino, veces: n(f.veces) }));
  }

  // KAN-241. La comuna de una busqueda es la del evento o, si no la trae, la
  // de la direccion de la organizacion del comprador (como en
  // potencialesPorComuna). Se cuenta si el proveedor la cubre por comuna o
  // por region. Se agrupa por termino y comuna y se suma en memoria para
  // devolver las comunas de cada termino ordenadas. Plan: range scan en
  // ix_evento_analitico_tipo_evento sobre las particiones del rango.
  async terminosSinResultadosEnCobertura(proveedorId: number, rango: RangoFechasAnalitica, limite: number): Promise<TerminoSinResultadosEnCobertura[]> {
    const filas = await consultar<{ termino: string; comuna: string; veces: number }>(
      this.db,
      sql`
        SELECT LOWER(TRIM(e.termino)) AS termino, c.nombre AS comuna, COUNT(*) AS veces
        FROM evento_analitico e
        LEFT JOIN usuario u ON u.id = e.usuario_id
        LEFT JOIN organizacion org ON org.id = u.organizacion_id
        LEFT JOIN direccion d ON d.id = org.direccion_id
        JOIN comuna c ON c.id = COALESCE(e.comuna_id, d.comuna_id)
        WHERE e.tipo_evento = 'busqueda' AND e.resultados = 0 AND e.termino IS NOT NULL
          AND e.creado_en >= ${utc(rango.desde)} AND e.creado_en < ${utc(rango.hasta)}
          AND EXISTS (SELECT 1 FROM proveedor_cobertura pc
                      WHERE pc.proveedor_id = ${proveedorId}
                        AND (pc.comuna_id = c.id OR (pc.comuna_id IS NULL AND pc.region_codigo = c.region_codigo)))
        GROUP BY LOWER(TRIM(e.termino)), c.nombre
        ORDER BY veces DESC
        LIMIT 5000`
    );
    const porTermino = new Map<string, { veces: number; comunas: Array<[string, number]> }>();
    for (const f of filas) {
      const t = porTermino.get(f.termino) ?? { veces: 0, comunas: [] };
      t.veces += n(f.veces);
      t.comunas.push([f.comuna, n(f.veces)]);
      porTermino.set(f.termino, t);
    }
    return [...porTermino.entries()]
      .map(([termino, t]) => ({
        termino,
        veces: t.veces,
        comunas: t.comunas.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es")).map(([c]) => c)
      }))
      .sort((a, b) => b.veces - a.veces || a.termino.localeCompare(b.termino, "es"))
      .slice(0, limite);
  }

  // KAN-241. Categorias que vende: las de sus ofertas no borrador y su padre.
  // Vocabulario: el nombre de cada una y el de los productos del catalogo en
  // ellas (no borradores), tengan o no oferta.
  async vocabularioDeMisCategorias(proveedorId: number): Promise<VocabularioCategoria[]> {
    const filas = await consultar<{ categoria: string; texto: string }>(
      this.db,
      sql`
        WITH mias AS (
          SELECT DISTINCT p.categoria_id AS id
          FROM oferta o JOIN producto p ON p.id = o.producto_id
          WHERE o.proveedor_id = ${proveedorId} AND o.estado <> 'borrador' AND p.categoria_id IS NOT NULL
        ), cats AS (
          SELECT id FROM mias
          UNION
          SELECT c.padre_id FROM categoria c JOIN mias m ON m.id = c.id WHERE c.padre_id IS NOT NULL
        )
        SELECT c.nombre AS categoria, c.nombre AS texto FROM categoria c JOIN cats ON cats.id = c.id
        UNION ALL
        SELECT c.nombre AS categoria, p.nombre AS texto
        FROM producto p JOIN categoria c ON c.id = p.categoria_id JOIN cats ON cats.id = p.categoria_id
        WHERE p.estado <> 'borrador'`
    );
    return filas.map((f) => ({ categoria: f.categoria, texto: f.texto }));
  }
}
