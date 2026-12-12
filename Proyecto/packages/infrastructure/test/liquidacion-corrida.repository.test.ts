import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { consultar } from "../src/db/client.js";
import { DrizzleLiquidacionRepository } from "../src/repositories/liquidacion.repository.js";
import { DrizzleProveedorRepository } from "../src/repositories/proveedor.repository.js";
import { describeDb } from "./db.js";

// Corridas, nomina y deposito anticipado (2026-12-12) contra el MySQL local
// con el seed (migracion 0009). Cada test se revierte.

describeDb("DrizzleLiquidacionRepository: corridas y anticipo (2026-12-12)", (db) => {
  const repo = () => new DrizzleLiquidacionRepository(db());

  it("anticipada: liquida lo pendiente con su comision, una abierta a la vez, corrida y filas de nomina con datos bancarios", async () => {
    // El seed liquida todas sus entregas: se "desliquidan" dos de Los Andes (se revierte al final).
    const proveedorId = 2;
    const sueltos = await consultar<{ id: number }>(
      db(),
      sql`SELECT id FROM orden_envio WHERE proveedor_id = ${proveedorId} AND estado = 'entregado' ORDER BY id LIMIT 2`
    );
    expect(sueltos).toHaveLength(2);
    for (const e of sueltos) await db().execute(sql`UPDATE orden_envio SET liquidacion_id = NULL WHERE id = ${e.id}`);
    const pendientes = await repo().enviosPendientes(proveedorId);
    expect(pendientes.map((e) => e.id)).toEqual(sueltos.map((e) => Number(e.id)));
    expect(await repo().anticipoAbierto(proveedorId)).toBeNull();

    const rango = { desde: new Date("2000-01-01T00:00:00Z"), hasta: new Date("2100-01-01T00:00:00Z"), periodoDesde: "2026-09-01", periodoHasta: "2026-12-12" };
    const l = await repo().liquidarProveedor(
      proveedorId,
      rango,
      (envios) => {
        const montoBruto = envios.reduce((a, e) => a + e.subtotal + (e.costoDespacho ?? 0), 0);
        return { montoBruto, comision: 0, comisionAnticipo: 3000, montoNeto: montoBruto - 3000, envios: envios.map((e) => ({ envioId: e.id, montoBruto: e.subtotal, comision: 0, montoNeto: e.subtotal })) };
      },
      null,
      { tipo: "anticipada" }
    );
    expect(l).toMatchObject({ proveedorId, tipo: "anticipada", comisionAnticipo: 3000, estado: "pendiente", corridaId: null });
    expect(await repo().enviosPendientes(proveedorId)).toHaveLength(0);
    expect((await repo().anticipoAbierto(proveedorId))?.id).toBe(l!.id);

    const c = await repo().crearCorrida({ tipo: "anticipada", origen: "proveedor", periodoDesde: "2026-09-01", periodoHasta: "2026-12-12", creadaPor: null, liquidacionIds: [l!.id] });
    expect(c).toMatchObject({ tipo: "anticipada", origen: "proveedor", cantidad: 1, montoNeto: l!.montoNeto, correoEnviadoA: null });
    const filas = await repo().filasNomina(c.id);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ liquidacionId: l!.id, proveedorId, tipo: "anticipada", comisionAnticipo: 3000, tipoCuenta: "corriente" });
    expect(filas[0]!.banco).toBeTruthy();
    expect(filas[0]!.numeroCuenta).toBeTruthy();

    const ahora = new Date("2026-12-12T12:00:00Z");
    await repo().registrarCorreoCorrida(c.id, { enviadoA: "pagos@banco.test", enviadoEn: ahora, error: null });
    expect(await repo().buscarCorrida(c.id)).toMatchObject({ correoEnviadoA: "pagos@banco.test", correoEnviadoEn: ahora });
    const lista = await repo().listarCorridas({ pagina: 1, tamano: 5 });
    expect(lista.items[0]!.id).toBe(c.id);
    const { items } = await repo().listar({ tipo: "anticipada", pagina: 1, tamano: 10 });
    expect(items.map((x) => x.id)).toContain(l!.id);
  });

  it("el seed ya no tiene carpeta tributaria: inicio de actividades y tipo de cuenta en el perfil", async () => {
    const docs = await new DrizzleProveedorRepository(db()).listarDocumentos(2);
    expect(docs.map((d) => d.tipo).sort()).toEqual(["inicio_actividades", "resolucion_sanitaria", "vigencia"]);
    expect((await new DrizzleProveedorRepository(db()).perfil(2))?.tipoCuentaBancaria).toBe("corriente");
    expect((await new DrizzleProveedorRepository(db()).buscarPorId(2))?.tipoCuentaBancaria).toBe("corriente");
  });
});
