import { expect, it } from "vitest";
import { DrizzleModeracionRepository } from "../src/repositories/moderacion.repository.js";
import { DrizzleAuditoriaRepository } from "../src/repositories/auditoria.repository.js";
import { DrizzleTareaProgramadaRepository } from "../src/repositories/tarea-programada.repository.js";
import { sql } from "drizzle-orm";
import { describeDb } from "./db.js";

// Filtros nuevos del admin (2026-12-12): busqueda en la cola de moderacion e
// historial de un registro puntual en la auditoria.
describeDb("filtros del admin", (db) => {
  it("moderacion: q busca en el detalle y, si es numero, por id del caso o de la entidad", async () => {
    const repo = new DrizzleModeracionRepository(db());
    const todos = await repo.listar({ pagina: 1, tamano: 100 });
    const caso = todos.items.find((c) => (c.detalle ?? "").length > 8)!;
    const palabra = caso.detalle!.split(/\s+/).find((w) => w.length >= 6)!;
    const porTexto = await repo.listar({ q: palabra, pagina: 1, tamano: 100 });
    expect(porTexto.items.map((c) => c.id)).toContain(caso.id);
    expect(porTexto.items.every((c) => (c.detalle ?? "").toLowerCase().includes(palabra.toLowerCase()))).toBe(true);
    const porId = await repo.listar({ q: `#${caso.id}`, pagina: 1, tamano: 100 });
    expect(porId.items.map((c) => c.id)).toContain(caso.id);
    expect((await repo.listar({ q: "zzz-no-existe", pagina: 1, tamano: 10 })).total).toBe(0);
  });

  it("auditoria: entidadId acota al historial de un registro", async () => {
    const repo = new DrizzleAuditoriaRepository(db());
    const r = await repo.listar({ entidad: "producto", entidadId: 14, pagina: 1, tamano: 50 });
    expect(r.total).toBeGreaterThan(0);
    expect(r.items.every((i) => i.entidad === "producto" && i.entidadId === 14)).toBe(true);
  });

  it("tareas: el historial se filtra por resultado", async () => {
    await db().execute(sql`INSERT INTO tarea_ejecucion (tarea_id, inicio, fin, estado, origen, resumen, error)
      SELECT id, NOW(3), NOW(3), 'error', 'manual', NULL, 'falla de prueba' FROM tarea_programada WHERE clave = 'webhooks'`);
    await db().execute(sql`INSERT INTO tarea_ejecucion (tarea_id, inicio, fin, estado, origen, resumen, error)
      SELECT id, NOW(3), NOW(3), 'ok', 'manual', 'ok de prueba', NULL FROM tarea_programada WHERE clave = 'webhooks'`);
    const repo = new DrizzleTareaProgramadaRepository(db());
    const errores = await repo.ejecuciones({ estado: "error", pagina: 1, tamano: 50 });
    expect(errores.total).toBeGreaterThanOrEqual(1);
    expect(errores.items.every((e) => e.estado === "error")).toBe(true);
    const ok = await repo.ejecuciones({ clave: "webhooks", estado: "ok", pagina: 1, tamano: 50 });
    expect(ok.items.every((e) => e.estado === "ok")).toBe(true);
    expect(ok.total).toBeGreaterThanOrEqual(1);
  });
});
