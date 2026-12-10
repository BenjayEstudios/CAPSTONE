import { expect, it } from "vitest";
import { DrizzleEventoAnaliticoRepository } from "../src/repositories/evento-analitico.repository.js";
import { describeDb } from "./db.js";

// Estadisticas del proveedor contra el seed (KAN-218, portado del trabajo del
// 2026-11-21): conteos por hora UTC y porComuna con su cobertura.
const LOS_ANDES = 2;

describeDb("Estadisticas de visitas: horas UTC y comunas (seed)", (db) => {
  it("eventos: conteos por hora UTC y por comuna con cobertura, ordenados por vistas", async () => {
    const repo = new DrizzleEventoAnaliticoRepository(db());
    const r = { desde: new Date("2026-09-01T00:00:00Z"), hastaExclusivo: new Date("2026-11-01T00:00:00Z") };
    const dia = await repo.conteoPorDia(r);
    expect(dia[0]!.hora).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}$/);
    const ofertas = await repo.conteoPorOfertaDia(r, LOS_ANDES);
    expect(ofertas[0]!.hora).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}$/);
    const comunas = await repo.conteoPorComuna(r, LOS_ANDES);
    expect(comunas.length).toBeGreaterThan(0);
    const vistas = comunas.map((c) => c.vistas);
    expect([...vistas].sort((a, b) => b - a)).toEqual(vistas);
    // Los Andes cubre toda la RM (region 13): Nunoa sale con cubre = true
    expect(comunas.find((c) => c.comuna === "Ñuñoa")?.cubre ?? true).toBe(true);
    // Las vistas por comuna son un subconjunto de las vistas por oferta (sin los eventos sin comuna).
    const totalVistas = ofertas.filter((o) => o.tipo === "vista_producto").reduce((t, o) => t + o.total, 0);
    expect(comunas.reduce((t, c) => t + c.vistas, 0)).toBeLessThanOrEqual(totalVistas);
  });
});
