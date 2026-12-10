import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { DrizzleDocumentoTributarioRepository } from "../src/repositories/documento-tributario.repository.js";
import { consultar } from "../src/db/client.js";
import { auditoriaLog } from "../src/db/schema/auditoria-log.schema.js";
import { documentoTributario } from "../src/db/schema/documento-tributario.schema.js";
import { describeDb } from "./db.js";

// Resultado de la devolucion por pasarela de un reembolso (KAN-148), contra
// el seed. Cada test corre en una transaccion que db.ts revierte.
describeDb("Reembolsos: resultado de la devolucion por pasarela", (db) => {
  it("registrarDevolucion guarda el resultado y listarReembolsos trae el ultimo de cada nota", async () => {
    const repo = new DrizzleDocumentoTributarioRepository(db());
    const [{ ordenId }] = await consultar<{ ordenId: number }>(db(), sql`SELECT MIN(id) AS ordenId FROM orden WHERE estado_pago = 'pagado'`);
    const id = Number(ordenId);
    const [n1] = await db()
      .insert(documentoTributario)
      .values({ tipoDte: 61, folio: 4_000_001, ordenId: id, emisorRut: "76000000-0", total: 1000, estadoSii: "aceptado" })
      .$returningId();
    const [n2] = await db()
      .insert(documentoTributario)
      .values({ tipoDte: 61, folio: 4_000_002, ordenId: id, emisorRut: "76000000-0", total: 500, estadoSii: "aceptado" })
      .$returningId();
    await db()
      .insert(auditoriaLog)
      .values([n1!.id, n2!.id].map((notaCreditoId) => ({ usuarioId: null, entidad: "orden", entidadId: id, accion: "reembolsar" as const, datosDespues: { operacion: "reembolso", notaCreditoId, motivo: `m${notaCreditoId}` } })));

    const devolucion = (notaCreditoId: number, resultado: "ok" | "error", extra: Record<string, unknown>) =>
      repo.registrarDevolucion({
        usuarioId: null,
        entidad: "orden",
        entidadId: id,
        accion: "editar",
        datosAntes: null,
        datosDespues: { operacion: "devolucion_pasarela", notaCreditoId, resultado, pasarela: "webpay", referenciaPasarela: "tok", referenciaDevolucion: null, tipo: null, error: null, ...extra }
      });
    await devolucion(n1!.id, "error", { error: "Webpay 422: monto invalido" });
    await devolucion(n1!.id, "ok", { referenciaDevolucion: "123456", tipo: "NULLIFIED" });

    const items = await repo.listarReembolsos(id);
    const de = (notaId: number) => items.find((i) => i.nota.id === notaId)!;
    expect(de(n1!.id)).toMatchObject({
      motivo: `m${n1!.id}`,
      devolucion: { resultado: "ok", pasarela: "webpay", referencia: "123456", tipo: "NULLIFIED", error: null, creadoEn: expect.any(Date) }
    });
    // Una nota sin devolucion registrada (pasarela sin devolucion).
    expect(de(n2!.id)).toMatchObject({ motivo: `m${n2!.id}`, devolucion: null });
  });
});
