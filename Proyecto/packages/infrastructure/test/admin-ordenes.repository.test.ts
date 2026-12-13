import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { DrizzleAdminOrdenesRepository } from "../src/repositories/admin-ordenes.repository.js";
import { consultar } from "../src/db/client.js";
import { auditoriaLog } from "../src/db/schema/auditoria-log.schema.js";
import { documentoTributario } from "../src/db/schema/documento-tributario.schema.js";
import { describeDb } from "./db.js";

// Listados del panel de administracion (2026-12-12) contra el seed: 11
// ordenes CM-10001..CM-10011 entre septiembre y octubre de 2026, de Compras
// El Fogon (Nunoa, RUT 76111222-8) y Compras Dulce Hogar (Las Condes).
// Cada test corre en una transaccion que db.ts revierte.
const base = { pagina: 1, tamano: 50 };

describeDb("Admin: listado de ordenes con filtros", (db) => {
  it("sin filtros trae todas, de la mas reciente a la mas antigua, con cliente y comuna", async () => {
    const repo = new DrizzleAdminOrdenesRepository(db());
    const [{ n }] = await consultar<{ n: number }>(db(), sql`SELECT COUNT(*) AS n FROM orden`);
    const r = await repo.listarOrdenes(base);
    expect(r.total).toBe(Number(n));
    const fechas = r.items.map((o) => o.creadaEn.getTime());
    expect([...fechas].sort((a, b) => b - a)).toEqual(fechas);
    const fogon = r.items.find((o) => o.codigo === "CM-10011")!;
    expect(fogon).toMatchObject({ estado: "pagada", medioPago: "tarjeta", comuna: "Ñuñoa" });
    expect(fogon.cliente.rut).toBe("76111222-8");
    expect(fogon.envios).toBeGreaterThan(0);
    expect(fogon.creadaEn.toISOString()).toBe("2026-10-21T21:05:00.000Z");
  });

  it("combina estado, medio de pago, comuna y rango de fechas", async () => {
    const repo = new DrizzleAdminOrdenesRepository(db());
    const comunas = await repo.comunasConOrdenes();
    const nunoa = comunas.find((c) => c.nombre === "Ñuñoa")!;
    expect(nunoa.ordenes).toBeGreaterThan(0);
    const r = await repo.listarOrdenes({
      ...base,
      estado: "entregada",
      medioPago: "tarjeta",
      comunaId: nunoa.id,
      desde: new Date("2026-09-01T00:00:00Z"),
      hastaExclusivo: new Date("2026-10-01T00:00:00Z")
    });
    expect(r.items.map((o) => o.codigo).sort()).toEqual(["CM-10003", "CM-10007"]);
    expect(r.total).toBe(2);
  });

  it("busca por folio, por cliente y por RUT con o sin puntos", async () => {
    const repo = new DrizzleAdminOrdenesRepository(db());
    expect((await repo.listarOrdenes({ ...base, q: "CM-10011" })).items.map((o) => o.codigo)).toEqual(["CM-10011"]);
    const porRut = await repo.listarOrdenes({ ...base, q: "76.111.222-8" });
    expect(porRut.total).toBeGreaterThan(0);
    expect(porRut.items.every((o) => o.cliente.rut === "76111222-8")).toBe(true);
    const porNombre = await repo.listarOrdenes({ ...base, q: "dulce hogar" });
    expect(porNombre.items.every((o) => o.comuna === "Las Condes")).toBe(true);
    expect((await repo.listarOrdenes({ ...base, q: "100%_" })).total).toBe(0);
  });

  it("pagina sin repetir filas", async () => {
    const repo = new DrizzleAdminOrdenesRepository(db());
    const p1 = await repo.listarOrdenes({ pagina: 1, tamano: 4 });
    const p2 = await repo.listarOrdenes({ pagina: 2, tamano: 4 });
    expect(p1.items).toHaveLength(4);
    expect(p2.items.some((o) => p1.items.some((x) => x.id === o.id))).toBe(false);
  });
});

describeDb("Admin: listado de reembolsos", (db) => {
  it("una nota de credito por fila, con motivo, tipo, devolucion y resumen; filtra por devolucion, tipo y busqueda", async () => {
    const repo = new DrizzleAdminOrdenesRepository(db());
    const [o] = await consultar<{ id: number; total: number; codigo: string }>(
      db(),
      sql`SELECT id, total, codigo FROM orden WHERE codigo = 'CM-10011'`
    );
    const ordenId = Number(o!.id);
    const total = Number(o!.total);
    const nota = async (folio: number, monto: number) =>
      (await db().insert(documentoTributario).values({ tipoDte: 61, folio, ordenId, emisorRut: "76000000-0", total: monto, estadoSii: "aceptado" }).$returningId())[0]!.id;
    const parcial = await nota(4_100_001, 1000);
    const resto = await nota(4_100_002, total - 1000);
    await db()
      .insert(auditoriaLog)
      .values([
        { usuarioId: null, entidad: "orden", entidadId: ordenId, accion: "reembolsar" as const, datosDespues: { operacion: "reembolso", notaCreditoId: parcial, motivo: "Llegó dañado", esTotal: false } },
        { usuarioId: null, entidad: "orden", entidadId: ordenId, accion: "reembolsar" as const, datosDespues: { operacion: "reembolso", notaCreditoId: resto, motivo: "Se anuló el resto", esTotal: true } },
        { usuarioId: null, entidad: "orden", entidadId: ordenId, accion: "editar" as const, datosDespues: { operacion: "devolucion_pasarela", notaCreditoId: parcial, resultado: "error", pasarela: "webpay", error: "Webpay 422" } },
        { usuarioId: null, entidad: "orden", entidadId: ordenId, accion: "editar" as const, datosDespues: { operacion: "devolucion_pasarela", notaCreditoId: parcial, resultado: "ok", pasarela: "webpay", referenciaDevolucion: "123456" } }
      ]);

    const todas = await repo.listarReembolsos({ pagina: 1, tamano: 50, q: "CM-10011" });
    const p = todas.items.find((i) => i.notaCreditoId === parcial)!;
    const r = todas.items.find((i) => i.notaCreditoId === resto)!;
    expect(p).toMatchObject({ folio: 4_100_001, monto: 1000, motivo: "Llegó dañado", tipo: "parcial", devolucion: "devuelto", devolucionReferencia: "123456", devolucionPasarela: "webpay" });
    expect(p.orden).toMatchObject({ codigo: "CM-10011", rut: "76111222-8" });
    expect(r).toMatchObject({ tipo: "total", devolucion: "manual", motivo: "Se anuló el resto" });
    expect(todas.resumen).toMatchObject({ cantidad: todas.total, monto: total });
    expect(todas.resumen.porDevolverAMano).toBe(todas.items.filter((i) => i.devolucion !== "devuelto").length);

    const manuales = await repo.listarReembolsos({ pagina: 1, tamano: 50, devolucion: "manual", tipo: "total", q: "CM-10011" });
    expect(manuales.items.map((i) => i.notaCreditoId)).toEqual([resto]);
    const porFolio = await repo.listarReembolsos({ pagina: 1, tamano: 50, q: "4100001" });
    expect(porFolio.items.map((i) => i.notaCreditoId)).toEqual([parcial]);
    const futuro = await repo.listarReembolsos({ pagina: 1, tamano: 50, desde: new Date("2099-01-01T00:00:00Z") });
    expect(futuro).toMatchObject({ total: 0, items: [], resumen: { cantidad: 0, monto: 0, porDevolverAMano: 0 } });
  });
});
