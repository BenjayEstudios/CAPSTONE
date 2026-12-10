import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { DrizzleOrdenRepository } from "../src/repositories/orden.repository.js";
import { consultar } from "../src/db/client.js";
import { auditoriaLog } from "../src/db/schema/auditoria-log.schema.js";
import { describeDb } from "./db.js";

// Listado de ordenes (GET /ordenes) contra el seed. Cada test corre en una
// transaccion que db.ts revierte.
describeDb("Ordenes: orden del listado y nombre del proveedor", (db) => {
  it("ordena por creada_en desc y desempata por id desc", async () => {
    const repo = new DrizzleOrdenRepository(db());
    const [{ menor, mayor }] = await consultar<{ menor: number; mayor: number }>(db(), sql`SELECT MIN(id) AS menor, MAX(id) AS mayor FROM orden`);
    // La orden de menor id pasa a ser la mas reciente; otra queda empatada con ella.
    await db().execute(sql`UPDATE orden SET creada_en = '2030-01-01 10:00:00' WHERE id IN (${menor}, ${mayor})`);
    const { items, total } = await repo.listar({ alcance: { tipo: "todas" }, pagina: 1, tamano: 100 });
    expect(items).toHaveLength(Number(total));
    expect(items.slice(0, 2).map((o) => o.orden.id)).toEqual([Number(mayor), Number(menor)]);
    const fechas = items.map((o) => o.orden.creadaEn.getTime());
    expect(fechas).toEqual([...fechas].sort((a, b) => b - a));
  });

  it("el listado del proveedor usa el mismo orden", async () => {
    const repo = new DrizzleOrdenRepository(db());
    const [{ proveedorId, menor }] = await consultar<{ proveedorId: number; menor: number }>(
      db(),
      sql`SELECT proveedor_id AS proveedorId, MIN(orden_id) AS menor FROM orden_envio GROUP BY proveedor_id ORDER BY COUNT(*) DESC LIMIT 1`
    );
    await db().execute(sql`UPDATE orden SET creada_en = '2030-01-01 10:00:00' WHERE id = ${menor}`);
    const { items } = await repo.listar({ alcance: { tipo: "proveedor", proveedorId: Number(proveedorId) }, pagina: 1, tamano: 100 });
    expect(items.length).toBeGreaterThan(1);
    expect(items[0]!.orden.id).toBe(Number(menor));
    const fechas = items.map((o) => o.orden.creadaEn.getTime());
    expect(fechas).toEqual([...fechas].sort((a, b) => b - a));
  });

  it("proveedorNombre es el nombre de fantasia, o la razon social si es NULL", async () => {
    const repo = new DrizzleOrdenRepository(db());
    const [{ ordenId, proveedorId }] = await consultar<{ ordenId: number; proveedorId: number }>(
      db(),
      sql`SELECT e.orden_id AS ordenId, e.proveedor_id AS proveedorId FROM orden_envio e
          JOIN organizacion o ON o.id = e.proveedor_id WHERE o.nombre_fantasia IS NOT NULL ORDER BY e.id LIMIT 1`
    );
    const [org] = await consultar<{ fantasia: string; razon: string }>(
      db(),
      sql`SELECT nombre_fantasia AS fantasia, razon_social AS razon FROM organizacion WHERE id = ${proveedorId}`
    );
    const envioDe = async () => {
      const oc = await repo.buscarPorId(Number(ordenId), { tipo: "todas" });
      return oc!.envios.find((e) => e.proveedorId === Number(proveedorId))!;
    };
    expect((await envioDe()).proveedorNombre).toBe(org!.fantasia);
    const { items } = await repo.listar({ alcance: { tipo: "todas" }, pagina: 1, tamano: 100 });
    expect(items.find((o) => o.orden.id === Number(ordenId))!.envios.find((e) => e.proveedorId === Number(proveedorId))!.proveedorNombre).toBe(org!.fantasia);
    await db().execute(sql`UPDATE organizacion SET nombre_fantasia = NULL WHERE id = ${proveedorId}`);
    expect((await envioDe()).proveedorNombre).toBe(org!.razon);
  });
  it("detalle (KAN-215): el envio creado en el courier sale en envios[].courier; sin courier, null; el listado no lo trae", async () => {
    const repo = new DrizzleOrdenRepository(db());
    const [{ ordenId, envioId }] = await consultar<{ ordenId: number; envioId: number }>(
      db(),
      sql`SELECT orden_id AS ordenId, MIN(id) AS envioId FROM orden_envio WHERE modalidad = 'despacho' GROUP BY orden_id ORDER BY orden_id LIMIT 1`
    );
    const antes = await repo.buscarPorId(Number(ordenId), { tipo: "todas" });
    expect(antes!.envios.every((e) => e.courier === null)).toBe(true);
    await db().insert(auditoriaLog).values({
      usuarioId: null, entidad: "orden_envio", entidadId: Number(envioId), accion: "editar", datosAntes: null,
      datosDespues: { operacion: "crear_envio_courier", courier: "SIMULADO", codigoSeguimiento: "SIM-X-ABCDEF", idExterno: "SIM-X-ABCDEF", etiquetaUrl: null }
    });
    const oc = await repo.buscarPorId(Number(ordenId), { tipo: "todas" });
    expect(oc!.envios.find((e) => e.id === Number(envioId))!.courier).toEqual({ courier: "SIMULADO", codigoSeguimiento: "SIM-X-ABCDEF" });
    const { items } = await repo.listar({ alcance: { tipo: "todas" }, pagina: 1, tamano: 100 });
    expect(items.find((o) => o.orden.id === Number(ordenId))!.envios.every((e) => e.courier === undefined)).toBe(true);
  });
  it("pasarela de la orden: webpay en el seed con tarjeta (token de 64 hex), null con transferencia, y la registrada al pagar gana", async () => {
    const repo = new DrizzleOrdenRepository(db());
    const { items } = await repo.listar({ alcance: { tipo: "todas" }, pagina: 1, tamano: 100 });
    const tarjeta = items.find((o) => o.orden.medioPago === "tarjeta")!;
    const transferencia = items.find((o) => o.orden.medioPago === "transferencia")!;
    expect(tarjeta.pasarela).toBe("webpay");
    expect(tarjeta.orden.referenciaPasarela).toMatch(/^[0-9a-f]{64}$/);
    expect(transferencia.pasarela).toBeNull();
    await db().insert(auditoriaLog).values({
      usuarioId: null, entidad: "orden", entidadId: tarjeta.orden.id, accion: "editar", datosAntes: null,
      datosDespues: { operacion: "pago_aprobado", pasarela: "paypal" }
    });
    expect((await repo.buscarPorId(tarjeta.orden.id, { tipo: "todas" }))!.pasarela).toBe("paypal");
    // Una referencia que no se reconoce no cae en ninguna pasarela (nunca la configurada hoy).
    const otra = items.find((o) => o.orden.medioPago === "tarjeta" && o.orden.id !== tarjeta.orden.id)!;
    await db().execute(sql`UPDATE orden SET referencia_pasarela = 'SIM-CM-10009' WHERE id = ${otra.orden.id}`);
    expect((await repo.buscarPorId(otra.orden.id, { tipo: "todas" }))!.pasarela).toBeNull();
  });
});
