import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { DrizzleAnaliticaRepository } from "../src/repositories/analitica.repository.js";
import { DrizzleDashboardRepository } from "../src/repositories/dashboard.repository.js";
import { consultar } from "../src/db/client.js";
import { documentoTributario } from "../src/db/schema/documento-tributario.schema.js";
import { describeDb } from "./db.js";

// Dashboard del admin contra el seed (2026-12-09): monto transado neto de
// reembolsos parciales y monto por dia de Chile. Cada test se revierte.
describeDb("DrizzleDashboardRepository", (db) => {
  it("el monto transado y el GMV descuentan los reembolsos parciales (notas de credito)", async () => {
    // creada_en se guarda en UTC: se lee como texto para no pasar por la hora local de mysql2.
    const [{ id, creada }] = await consultar<{ id: number; creada: string }>(
      db(),
      sql`SELECT id, DATE_FORMAT(creada_en, '%Y-%m-%dT%H:%i:%sZ') AS creada FROM orden WHERE estado_pago = 'pagado' AND estado <> 'reembolsada' ORDER BY id LIMIT 1`
    );
    const c = new Date(creada);
    const rango = { desde: new Date(c.getTime() - 3600_000), hastaExclusivo: new Date(c.getTime() + 3600_000) };
    const repo = new DrizzleDashboardRepository(db());
    const antes = await repo.totalesMes(rango);
    const gmvAntes = (await new DrizzleAnaliticaRepository(db()).kpisPlataforma({ desde: rango.desde, hasta: rango.hastaExclusivo })).gmv;
    await db().insert(documentoTributario).values({ tipoDte: 61, folio: 4_100_001, ordenId: Number(id), emisorRut: "76000000-0", total: 12490, estadoSii: "aceptado" });
    const despues = await repo.totalesMes(rango);
    expect(despues.ordenes).toBe(antes.ordenes);
    expect(despues.monto).toBe(antes.monto - 12490);
    expect((await new DrizzleAnaliticaRepository(db()).kpisPlataforma({ desde: rango.desde, hasta: rango.hastaExclusivo })).gmv).toBe(gmvAntes - 12490);
    const dias = await repo.montoPorDia(rango);
    expect(dias.reduce((t, d) => t + d.monto, 0)).toBe(despues.monto);
  });
});
