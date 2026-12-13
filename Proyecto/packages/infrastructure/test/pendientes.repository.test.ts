import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { DrizzlePendientesRepository } from "../src/repositories/pendientes.repository.js";
import { DrizzleAdminOrdenesRepository } from "../src/repositories/admin-ordenes.repository.js";
import { consultar } from "../src/db/client.js";
import { describeDb } from "./db.js";

// Contadores del menu del admin (2026-12-12) contra el seed.
const n = async (db: Parameters<typeof consultar>[0], q: ReturnType<typeof sql>) => Number((await consultar<{ n: number }>(db, q))[0]!.n);

describeDb("DrizzlePendientesRepository", (db) => {
  const repo = () => new DrizzlePendientesRepository(db());
  const opciones = { horasAtraso: 48, ahora: new Date() };

  it("cuenta lo mismo que las tablas y solo los modulos pedidos", async () => {
    const r = await repo().contar(["moderacion", "proveedores", "ordenes", "reembolsos", "liquidaciones", "anticipos"], opciones);
    expect(r.anticipos).toBe(await n(db(), sql`SELECT COUNT(*) AS n FROM liquidacion_solicitud WHERE estado = 'pendiente'`));
    expect(r.moderacion).toBe(await n(db(), sql`SELECT COUNT(*) AS n FROM moderacion_caso WHERE estado = 'abierto'`));
    expect(r.liquidaciones).toBe(await n(db(), sql`SELECT COUNT(*) AS n FROM liquidacion WHERE estado = 'pendiente'`));
    // Las Palmas (seed) esta en revision.
    expect(r.proveedores).toBeGreaterThanOrEqual(1);
    expect(typeof r.ordenes).toBe("number");
    expect(typeof r.reembolsos).toBe("number");
    expect(Object.keys(await repo().contar(["liquidaciones"], opciones))).toEqual(["liquidaciones"]);
  });

  it("los contadores se mueven con los datos", async () => {
    const antes = await repo().contar(["moderacion", "liquidaciones", "ordenes", "reembolsos"], opciones);
    await db().execute(sql`UPDATE moderacion_caso SET estado = 'resuelto' WHERE estado = 'abierto'`);
    await db().execute(sql`UPDATE liquidacion SET estado = 'pendiente'`);
    const [orden] = await consultar<{ id: number }>(db(), sql`SELECT id FROM orden WHERE estado = 'entregada' LIMIT 1`);
    await db().execute(sql`UPDATE orden SET estado = 'pagada', pagado_en = '2020-01-01 00:00:00' WHERE id = ${orden!.id}`);
    const despues = await repo().contar(["moderacion", "liquidaciones", "ordenes", "reembolsos"], opciones);
    expect(despues.moderacion).toBe(0);
    expect(despues.liquidaciones).toBe(await n(db(), sql`SELECT COUNT(*) AS n FROM liquidacion`));
    expect(despues.ordenes).toBe(antes.ordenes! + 1);
    expect(despues.reembolsos).toBeLessThanOrEqual(antes.reembolsos!);
  });

  it("el filtro 'con problema' de Ordenes trae las mismas que cuenta el menu", async () => {
    const { ordenes } = await repo().contar(["ordenes"], opciones);
    const lista = await new DrizzleAdminOrdenesRepository(db()).listarOrdenes({ conProblema: opciones, pagina: 1, tamano: 100 });
    expect(lista.total).toBe(ordenes);
    expect(lista.items.every((o) => ["pendiente_pago", "pagada", "en_preparacion"].includes(o.estado))).toBe(true);
  });
});
