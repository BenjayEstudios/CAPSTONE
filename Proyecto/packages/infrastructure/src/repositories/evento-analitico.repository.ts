import { and, count, desc, eq, gte, lt, sql } from "drizzle-orm";
import type {
  ConteoComuna,
  ConteoDia,
  ConteoOfertaDia,
  EventoAnaliticoRepository,
  NuevoEventoAnalitico,
  RangoFechas
} from "@cotizapp/domain";
import { consultar, type DbClient } from "../db/client.js";
import { eventoAnalitico as e } from "../db/schema/evento-analitico.schema.js";
import { oferta } from "../db/schema/oferta.schema.js";
import { producto } from "../db/schema/producto.schema.js";

const aFila = (n: NuevoEventoAnalitico) => ({
  tipoEvento: n.tipoEvento,
  sesionId: n.sesionId,
  usuarioId: n.usuarioId,
  productoId: n.productoId,
  ofertaId: n.ofertaId,
  comunaId: n.comunaId,
  origen: n.origen,
  convirtio: n.convirtio === null ? null : n.convirtio ? 1 : 0,
  termino: n.termino,
  resultados: n.resultados
});

// Las agregaciones filtran siempre por creado_en (indice) y luego por tipo_evento / producto_id / oferta_id.
// Agrupan por hora UTC ('AAAA-MM-DDTHH'); la aplicacion las pasa a dias de Chile.
const dia = sql<string>`DATE_FORMAT(${e.creadoEn}, '%Y-%m-%dT%H')`;
// Un Date en sql`` lo formatea mysql2 en hora local: se pasa ya como texto UTC.
const utc = (d: Date): string => d.toISOString().slice(0, 19).replace("T", " ");
const enRango = (r: RangoFechas) => and(gte(e.creadoEn, r.desde), lt(e.creadoEn, r.hastaExclusivo));

export class DrizzleEventoAnaliticoRepository implements EventoAnaliticoRepository {
  constructor(private readonly db: DbClient) {}

  async registrar(eventos: NuevoEventoAnalitico[]) {
    if (eventos.length === 0) return;
    try {
      await this.db.insert(e).values(eventos.map(aFila));
    } catch (err) {
      // Un evento con FK invalida no debe arrastrar al resto del lote: se reintenta de a uno.
      if (eventos.length === 1) throw err;
      let ultimo: unknown;
      for (const ev of eventos) {
        try {
          await this.db.insert(e).values(aFila(ev));
        } catch (errFila) {
          ultimo = errFila;
        }
      }
      if (ultimo) throw ultimo;
    }
  }

  async conteoPorDia(r: RangoFechas): Promise<ConteoDia[]> {
    const rows = await this.db
      .select({ hora: dia, tipo: e.tipoEvento, total: count() })
      .from(e)
      .where(enRango(r))
      .groupBy(dia, e.tipoEvento);
    return rows.map((x) => ({ hora: x.hora, tipo: x.tipo, total: Number(x.total) }));
  }

  async topProductosVistos(r: RangoFechas, limite: number) {
    const rows = await this.db
      .select({ productoId: e.productoId, nombre: producto.nombre, vistas: count() })
      .from(e)
      .innerJoin(producto, eq(producto.id, e.productoId))
      .where(and(enRango(r), eq(e.tipoEvento, "vista_producto")))
      .groupBy(e.productoId, producto.nombre)
      .orderBy(desc(count()))
      .limit(limite);
    return rows.map((x) => ({ productoId: Number(x.productoId), nombre: x.nombre, vistas: Number(x.vistas) }));
  }

  async topTerminos(r: RangoFechas, limite: number) {
    const rows = await this.db
      .select({ termino: e.termino, busquedas: count() })
      .from(e)
      .where(and(enRango(r), eq(e.tipoEvento, "busqueda")))
      .groupBy(e.termino)
      .orderBy(desc(count()))
      .limit(limite);
    return rows.flatMap((x) => (x.termino ? [{ termino: x.termino, busquedas: Number(x.busquedas) }] : []));
  }

  async conteoPorOfertaDia(r: RangoFechas, proveedorId: number): Promise<ConteoOfertaDia[]> {
    const campos = { ofertaId: oferta.id, productoId: oferta.productoId, producto: producto.nombre, hora: dia, total: count() };
    const [vistas, clicks] = await Promise.all([
      this.db
        .select(campos)
        .from(e)
        .innerJoin(oferta, eq(oferta.productoId, e.productoId))
        .innerJoin(producto, eq(producto.id, oferta.productoId))
        .where(and(enRango(r), eq(e.tipoEvento, "vista_producto"), eq(oferta.proveedorId, proveedorId)))
        .groupBy(oferta.id, oferta.productoId, producto.nombre, dia),
      this.db
        .select(campos)
        .from(e)
        .innerJoin(oferta, eq(oferta.id, e.ofertaId))
        .innerJoin(producto, eq(producto.id, oferta.productoId))
        .where(and(enRango(r), eq(e.tipoEvento, "click_oferta"), eq(oferta.proveedorId, proveedorId)))
        .groupBy(oferta.id, oferta.productoId, producto.nombre, dia)
    ]);
    const mapa = (rows: typeof vistas, tipo: ConteoOfertaDia["tipo"]): ConteoOfertaDia[] =>
      rows.map((x) => ({ ofertaId: Number(x.ofertaId), productoId: Number(x.productoId), producto: x.producto, hora: x.hora, tipo, total: Number(x.total) }));
    return [...mapa(vistas, "vista_producto"), ...mapa(clicks, "click_oferta")];
  }

  // Mismas vistas (del producto de cada oferta del proveedor) y clicks (en sus ofertas) que
  // conteoPorOfertaDia, por comuna del evento. cubre = cobertura en la comuna o en toda su region.
  async conteoPorComuna(r: RangoFechas, proveedorId: number): Promise<ConteoComuna[]> {
    const desde = utc(r.desde);
    const hasta = utc(r.hastaExclusivo);
    const filas = await consultar<{ comunaId: number; comuna: string; vistas: string; clicks: string; cubre: number }>(
      this.db,
      sql`
        SELECT t.comuna_id AS comunaId, c.nombre AS comuna, SUM(t.vistas) AS vistas, SUM(t.clicks) AS clicks,
               EXISTS (SELECT 1 FROM proveedor_cobertura pc
                        WHERE pc.proveedor_id = ${proveedorId}
                          AND (pc.comuna_id = t.comuna_id OR (pc.comuna_id IS NULL AND pc.region_codigo = c.region_codigo))) AS cubre
        FROM (
          SELECT e.comuna_id, COUNT(*) AS vistas, 0 AS clicks
          FROM evento_analitico e
          JOIN oferta f ON f.producto_id = e.producto_id AND f.proveedor_id = ${proveedorId}
          WHERE e.creado_en >= ${desde} AND e.creado_en < ${hasta}
            AND e.tipo_evento = 'vista_producto' AND e.comuna_id IS NOT NULL
          GROUP BY e.comuna_id
          UNION ALL
          SELECT e.comuna_id, 0 AS vistas, COUNT(*) AS clicks
          FROM evento_analitico e
          JOIN oferta f ON f.id = e.oferta_id AND f.proveedor_id = ${proveedorId}
          WHERE e.creado_en >= ${desde} AND e.creado_en < ${hasta}
            AND e.tipo_evento = 'click_oferta' AND e.comuna_id IS NOT NULL
          GROUP BY e.comuna_id
        ) t
        JOIN comuna c ON c.id = t.comuna_id
        GROUP BY t.comuna_id, c.nombre, c.region_codigo
        ORDER BY vistas DESC, t.comuna_id ASC`
    );
    return filas.map((f) => ({ comunaId: Number(f.comunaId), comuna: f.comuna, vistas: Number(f.vistas), clicks: Number(f.clicks), cubre: Number(f.cubre) === 1 }));
  }
}
