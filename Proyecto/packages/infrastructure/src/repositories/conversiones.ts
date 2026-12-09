import { sql } from "drizzle-orm";
import { consultar, type DbClient } from "../db/client.js";

// Conversion real (KAN-220): un click_oferta "convirtio" cuando la persona
// que hizo clic termino comprando esa oferta en una orden pagada. El
// ecommerce no puede saberlo al registrar el clic (y la ingesta es publica,
// asi que no se confia en lo que mande), por eso lo marca el backend cuando
// se aprueba el pago de la orden.
//
// Regla de atribucion, por cada oferta comprada en la orden:
// - clics de la misma persona: con su usuario_id, o anonimos de una sesion
//   (sesion_id) en la que esa persona tambien tiene eventos con sesion
//   iniciada (hizo clic sin sesion y despues entro a su cuenta);
// - dentro de la ventana: desde VENTANA_DIAS antes de crear la orden hasta el
//   pago. Acota tambien las particiones mensuales que se leen;
// - se marca solo el ULTIMO clic de esa oferta (ultimo toque): tres clics y
//   una compra son una conversion, no tres. Si ese ultimo clic ya estaba
//   marcado por una orden anterior (volvio a comprar sin hacer clic), no se
//   marca otro.
export const VENTANA_CONVERSION_DIAS = 7;

const DIA_MS = 24 * 60 * 60 * 1000;
// Igual que en analitica.repository.ts: los datetime se guardan en UTC y se
// pasan como texto UTC para que mysql2 no los formatee en hora local.
const utc = (d: Date): string => d.toISOString().slice(0, 19).replace("T", " ");

interface ClicCandidato {
  id: number;
  creadoEn: string;
  ofertaId: number;
  convirtio: number | null;
}

/** Marca convirtio = 1 en los clics que llevaron a la compra de la orden. Devuelve cuantos marco. */
export async function marcarConversionesDeOrden(db: DbClient, ordenId: number, ahora: Date = new Date()): Promise<number> {
  // creada_en como texto: un DATETIME crudo lo interpretaria mysql2 en hora local.
  const [o] = await consultar<{ usuarioId: number; creadaEn: string }>(
    db,
    sql`SELECT usuario_id AS usuarioId, DATE_FORMAT(creada_en, '%Y-%m-%d %H:%i:%s') AS creadaEn FROM orden WHERE id = ${ordenId}`
  );
  if (!o) return 0;
  const creada = new Date(`${o.creadaEn.replace(" ", "T")}Z`);
  const desde = utc(new Date(creada.getTime() - VENTANA_CONVERSION_DIAS * DIA_MS));
  const hasta = utc(ahora);

  // Plan: range scan en ix_evento_analitico_tipo_evento (tipo_evento,
  // creado_en) sobre las particiones de la ventana (migracion 0004);
  // las ofertas de la orden salen de orden_envio (FK orden_id) y orden_linea
  // (FK orden_envio_id); las sesiones de la persona, de la misma ventana.
  const clics = await consultar<ClicCandidato>(
    db,
    sql`
      SELECT e.id, DATE_FORMAT(e.creado_en, '%Y-%m-%d %H:%i:%s') AS creadoEn, e.oferta_id AS ofertaId, e.convirtio
      FROM evento_analitico e
      WHERE e.tipo_evento = 'click_oferta'
        AND e.creado_en >= ${desde} AND e.creado_en <= ${hasta}
        AND e.oferta_id IN (
          SELECT l.oferta_id FROM orden_linea l JOIN orden_envio oe ON oe.id = l.orden_envio_id
          WHERE oe.orden_id = ${ordenId} AND oe.estado <> 'cancelado')
        AND (e.usuario_id = ${o.usuarioId}
          OR (e.usuario_id IS NULL AND e.sesion_id IN (
            SELECT s.sesion_id FROM evento_analitico s
            WHERE s.usuario_id = ${o.usuarioId} AND s.creado_en >= ${desde} AND s.creado_en <= ${hasta})))
      ORDER BY e.creado_en DESC, e.id DESC`
  );

  // El primero de cada oferta es el ultimo clic (orden descendente).
  const ultimos = new Map<number, ClicCandidato>();
  for (const c of clics) if (!ultimos.has(c.ofertaId)) ultimos.set(c.ofertaId, c);
  const marcar = [...ultimos.values()].filter((c) => Number(c.convirtio) !== 1);
  if (marcar.length === 0) return 0;

  // La PK de la tabla particionada es (id, creado_en): con las dos columnas
  // cada fila se ubica en su particion.
  const claves = sql.join(
    marcar.map((c) => sql`(${c.id}, ${c.creadoEn})`),
    sql`, `
  );
  await db.execute(sql`UPDATE evento_analitico SET convirtio = 1 WHERE (id, creado_en) IN (${claves})`);
  return marcar.length;
}
