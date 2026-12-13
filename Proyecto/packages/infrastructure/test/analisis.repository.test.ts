import { expect, it } from "vitest";
import { DrizzleAnalisisRepository, DrizzleUsoListaIARepository } from "../src/repositories/analisis.repository.js";
import { DrizzleDashboardRepository } from "../src/repositories/dashboard.repository.js";
import { describeDb } from "./db.js";

// BI descriptivo del admin (2026-12-12) contra el seed: las agregaciones
// cuadran entre si y con el dashboard, y el uso de la IA se registra y se
// resume desde auditoria_log. Cada test se revierte.
const TODO = { desde: new Date("2020-01-01T00:00:00Z"), hastaExclusivo: new Date("2031-01-01T00:00:00Z") };

describeDb("DrizzleAnalisisRepository", (db) => {
  it("totales, dias, categorias y proveedores cuadran entre si y con el dashboard", async () => {
    const repo = new DrizzleAnalisisRepository(db());
    const t = await repo.totales(TODO);
    expect(t.ordenes).toBeGreaterThan(0);
    const dash = await new DrizzleDashboardRepository(db()).totalesMes(TODO);
    expect(t.ordenes).toBe(dash.ordenes);
    expect(t.gmv).toBe(dash.monto);
    expect(t.comision).toBeGreaterThan(0);

    const dias = await repo.montoPorDia(TODO);
    expect(dias.reduce((s, d) => s + d.monto, 0)).toBe(t.gmv);

    const cats = await repo.ventasPorCategoria(TODO);
    const lineas = cats.reduce((s, c) => s + c.monto, 0);
    expect(cats.map((c) => c.monto)).toEqual([...cats.map((c) => c.monto)].sort((a, b) => b - a));
    const provs = await repo.topProveedores(TODO, 1000);
    expect(provs.reduce((s, p) => s + p.monto, 0)).toBe(lineas);
    expect(provs[0]!.skus).toBeGreaterThan(0);

    const prods = await repo.topProductos(TODO, 3);
    expect(prods).toHaveLength(3);
    expect(prods[0]!.monto).toBeGreaterThanOrEqual(prods[1]!.monto);
    expect(prods[0]!.cajas).toBeGreaterThan(0);
  });

  it("compradores: desde el inicio todos son nuevos; en un tramo reciente hay recurrentes posibles", async () => {
    const repo = new DrizzleAnalisisRepository(db());
    const todo = await repo.compradores(TODO);
    expect(todo.total).toBeGreaterThan(0);
    expect(todo.nuevos).toBe(todo.total);
    const reciente = await repo.compradores({ desde: new Date("2026-11-01T03:00:00Z"), hastaExclusivo: TODO.hastaExclusivo });
    expect(reciente.nuevos).toBeLessThanOrEqual(reciente.total);
  });

  it("comunas con mas ordenes y eventos del periodo", async () => {
    const repo = new DrizzleAnalisisRepository(db());
    const comunas = await repo.comunas(TODO, 5);
    expect(comunas.length).toBeGreaterThan(0);
    expect(comunas[0]!.ordenes).toBeGreaterThanOrEqual(comunas.at(-1)!.ordenes);
    const ev = await repo.eventos(TODO);
    expect(ev.vistas).toBeGreaterThan(0);
    expect(ev.sinResultados).toBeLessThanOrEqual(ev.busquedas);
    const terminos = await repo.terminosSinResultados(TODO, 3);
    expect(terminos.length).toBeLessThanOrEqual(3);
  });

  it("uso de la lista con IA: registrar y resumir (lecturas, filas, ofertas aplicadas y proveedores)", async () => {
    const uso = new DrizzleUsoListaIARepository(db());
    const ahora = Date.now();
    const rango = { desde: new Date(ahora - 3600_000), hastaExclusivo: new Date(ahora + 3600_000) };
    const antes = await uso.resumen(rango);
    const base = { usuarioId: 4, proveedorId: 2, noEncontradas: 1, sinCambios: 0, errores: 0, modelo: "falso", tipoArchivo: "text/plain" };
    await uso.registrar({ ...base, leyoIA: true, simulacion: true, filas: 6, reconocidas: 5, creadas: 2, actualizadas: 3 });
    await uso.registrar({ ...base, leyoIA: false, simulacion: false, filas: 5, reconocidas: 5, creadas: 2, actualizadas: 3, tipoArchivo: null, modelo: null });
    const r = await uso.resumen(rango);
    expect(r.lecturas - antes.lecturas).toBe(1);
    expect(r.filasLeidas - antes.filasLeidas).toBe(6);
    expect(r.filasReconocidas - antes.filasReconocidas).toBe(5);
    expect(r.aplicaciones - antes.aplicaciones).toBe(1);
    expect(r.ofertasCreadas - antes.ofertasCreadas).toBe(2);
    expect(r.ofertasActualizadas - antes.ofertasActualizadas).toBe(3);
    expect(r.proveedores).toBeGreaterThanOrEqual(1);
  });
});
