import { expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { consultar, type DbClient } from "../src/db/client.js";
import { orden } from "../src/db/schema/orden.schema.js";
import { marcarConversionesDeOrden } from "../src/repositories/conversiones.js";
import { DrizzleOrdenRepository } from "../src/repositories/orden.repository.js";
import { describeDb } from "./db.js";

// Conversion real (KAN-220) contra el seed: la orden 1 es de El Fogon
// (usuario 8) y compra las ofertas 1, 5, 22, 24 y 26. Cada test corre en una
// transaccion que db.ts revierte.
const ORDEN = 1;
const COMPRADOR = 8;
const OTRO_USUARIO = 9;
const OFERTA_A = 1;
const OFERTA_B = 5;
const OFERTA_FUERA = 2; // no esta en la orden 1

const utc = (d: Date) => d.toISOString().slice(0, 19).replace("T", " ");

async function clic(db: DbClient, ofertaId: number, creadoEn: string, usuarioId: number | null, sesion: string) {
  await db.execute(sql`
    INSERT INTO evento_analitico (tipo_evento, producto_id, oferta_id, usuario_id, sesion_id, convirtio, creado_en)
    VALUES ('click_oferta', (SELECT producto_id FROM oferta WHERE id = ${ofertaId}), ${ofertaId}, ${usuarioId}, ${sesion}, 0, ${creadoEn})`);
}
async function vista(db: DbClient, creadoEn: string, usuarioId: number, sesion: string) {
  await db.execute(sql`
    INSERT INTO evento_analitico (tipo_evento, producto_id, usuario_id, sesion_id, creado_en)
    VALUES ('vista_producto', 1, ${usuarioId}, ${sesion}, ${creadoEn})`);
}
const marcados = (db: DbClient, desde: string) =>
  consultar<{ ofertaId: number; usuarioId: number | null; sesionId: string; creadoEn: string }>(
    db,
    sql`SELECT oferta_id AS ofertaId, usuario_id AS usuarioId, sesion_id AS sesionId, DATE_FORMAT(creado_en, '%Y-%m-%d %H:%i:%s') AS creadoEn
        FROM evento_analitico WHERE tipo_evento = 'click_oferta' AND convirtio = 1 AND creado_en >= ${desde} ORDER BY oferta_id, creado_en`
  );

describeDb("Conversion real: clics que terminan en una orden pagada (KAN-220)", (db) => {
  it("marca el ultimo clic de cada oferta comprada, de la persona o de su sesion, y solo una vez", async () => {
    // La orden se crea el 20-ene-2027 y se paga al dia siguiente: la ventana
    // (7 dias antes de crearla hasta el pago) cae en una particion sin datos del seed.
    await db().update(orden).set({ creadaEn: new Date("2027-01-20T12:00:00Z") }).where(eq(orden.id, ORDEN));
    const ahora = new Date("2027-01-21T00:00:00Z");

    await clic(db(), OFERTA_A, "2027-01-20 09:00:00", COMPRADOR, "sesion-comprador-1"); // clic anterior: no cuenta
    await clic(db(), OFERTA_A, "2027-01-20 11:00:00", COMPRADOR, "sesion-comprador-1"); // ultimo clic de A: convierte
    await clic(db(), OFERTA_B, "2027-01-20 10:00:00", null, "sesion-anonima-luego-entra"); // anonimo...
    await vista(db(), "2027-01-20 10:30:00", COMPRADOR, "sesion-anonima-luego-entra"); // ...y en esa sesion entro a su cuenta
    await clic(db(), OFERTA_B, "2027-01-20 10:45:00", null, "sesion-de-otra-persona"); // otra sesion anonima: no es suya
    await clic(db(), OFERTA_A, "2027-01-20 11:30:00", OTRO_USUARIO, "sesion-otro-usuario"); // otra persona
    await clic(db(), OFERTA_FUERA, "2027-01-20 11:40:00", COMPRADOR, "sesion-comprador-1"); // no la compro
    await clic(db(), OFERTA_A, "2027-01-05 11:00:00", COMPRADOR, "sesion-vieja"); // fuera de la ventana

    expect(await marcarConversionesDeOrden(db(), ORDEN, ahora)).toBe(2);
    expect(await marcados(db(), "2027-01-01")).toEqual([
      { ofertaId: OFERTA_A, usuarioId: COMPRADOR, sesionId: "sesion-comprador-1", creadoEn: "2027-01-20 11:00:00" },
      { ofertaId: OFERTA_B, usuarioId: null, sesionId: "sesion-anonima-luego-entra", creadoEn: "2027-01-20 10:00:00" }
    ]);

    // Idempotente: otra pasada (retorno repetido) no marca nada mas.
    expect(await marcarConversionesDeOrden(db(), ORDEN, ahora)).toBe(0);
  });

  it("una orden sin clics de esa persona no marca nada", async () => {
    await db().update(orden).set({ creadaEn: new Date("2027-01-20T12:00:00Z") }).where(eq(orden.id, ORDEN));
    await clic(db(), OFERTA_A, "2027-01-20 11:00:00", OTRO_USUARIO, "sesion-otro-usuario");
    expect(await marcarConversionesDeOrden(db(), ORDEN, new Date("2027-01-21T00:00:00Z"))).toBe(0);
    expect(await marcarConversionesDeOrden(db(), 999_999)).toBe(0);
  });

  it("registrarResultadoPago marca la conversion al aprobar el pago, y no al rechazarlo", async () => {
    const repo = new DrizzleOrdenRepository(db());
    const ahora = Date.now();
    const auditoria = { usuarioId: null, entidad: "orden", entidadId: ORDEN, accion: "editar" as const, datosAntes: null, datosDespues: { operacion: "prueba_conversion" } };
    const pendiente = { estado: "pendiente_pago" as const, estadoPago: "autorizado" as const, medioPago: null, pagadoEn: null, creadaEn: new Date(ahora - 60 * 60 * 1000) };
    const desde = utc(new Date(ahora - 2 * 60 * 60 * 1000));

    // Rechazado: no hay compra, no hay conversion.
    await db().update(orden).set(pendiente).where(eq(orden.id, ORDEN));
    await clic(db(), OFERTA_A, utc(new Date(ahora - 30 * 60 * 1000)), COMPRADOR, "sesion-pago-1");
    expect(await repo.registrarResultadoPago(ORDEN, { aprobado: false, medioPago: "tarjeta", referencia: "tok-1" }, auditoria)).toBe(true);
    expect(await marcados(db(), desde)).toEqual([]);

    // Aprobado: el clic de la persona sobre una oferta de la orden convierte.
    await db().update(orden).set(pendiente).where(eq(orden.id, ORDEN));
    expect(await repo.registrarResultadoPago(ORDEN, { aprobado: true, medioPago: "tarjeta", referencia: "tok-2" }, auditoria)).toBe(true);
    expect((await marcados(db(), desde)).map((m) => [m.ofertaId, m.usuarioId])).toEqual([[OFERTA_A, COMPRADOR]]);
  });

  it("la busqueda de clics lee solo las particiones de la ventana", async () => {
    type Plan = { table: string; partitions: string | null };
    const ventana = sql`creado_en >= '2026-10-01 00:00:00' AND creado_en <= '2026-10-08 00:00:00'`;
    const plan = await consultar<Plan>(
      db(),
      sql`EXPLAIN SELECT e.id FROM evento_analitico e
          WHERE e.tipo_evento = 'click_oferta' AND e.${ventana}
            AND (e.usuario_id = ${COMPRADOR} OR e.sesion_id IN (SELECT s.sesion_id FROM evento_analitico s WHERE s.usuario_id = ${COMPRADOR} AND s.${ventana}))`
    );
    for (const fila of plan.filter((f) => f.table === "e" || f.table === "s")) expect(fila.partitions, fila.table).toBe("p202610");
  });
});
