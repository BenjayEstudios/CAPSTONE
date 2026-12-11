import { afterAll, describe, expect, it } from "vitest";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { sql } from "drizzle-orm";
import * as schema from "../src/db/schema/index.js";
import { consultar, type DbClient } from "../src/db/client.js";
import { DrizzleTareaProgramadaRepository } from "../src/repositories/tarea-programada.repository.js";
import { describeDb } from "./db.js";

// Tareas programadas (KAN-235) contra el MySQL local con el seed.
const ADMIN = 1;
const AHORA = new Date("2026-12-14T10:00:00.123Z");
const VENCE = new Date(AHORA.getTime() - 30 * 60_000);
const audit = (entidadId: number) => ({ usuarioId: ADMIN, entidad: "tarea_programada", entidadId, accion: "editar" as const, datosAntes: { a: 1 }, datosDespues: { a: 2 } });

describeDb("DrizzleTareaProgramadaRepository (KAN-235)", (db) => {
  const repo = () => new DrizzleTareaProgramadaRepository(db());

  it("el seed trae las 4 tareas activas con los horarios del cron", async () => {
    const t = await repo().listar();
    expect(t.map((x) => [x.clave, x.expresionCron, x.zonaHoraria, x.activa, x.enEjecucion])).toEqual([
      ["webhooks", "* * * * *", "America/Santiago", true, false],
      ["liquidaciones", "0 6 * * 2", "America/Santiago", true, false],
      ["vigencia-documentos", "0 5 * * *", "America/Santiago", true, false],
      ["particiones", "0 1 1 * *", "America/Santiago", true, false]
    ]);
    const [g] = await consultar<{ g: string }>(db(), sql`SELECT JSON_UNQUOTE(JSON_EXTRACT(permisos, '$.gestionar_tareas')) AS g FROM rol WHERE codigo = 'admin_general'`);
    expect(g!.g).toBe("total");
  });

  it("actualizar guarda la configuracion y la auditoria en la misma transaccion", async () => {
    const proxima = new Date("2026-12-21T06:00:00Z");
    const t = await repo().actualizar("liquidaciones", { expresionCron: "0 3 * * 1", activa: false, proximaEjecucion: proxima }, audit(2));
    expect(t).toMatchObject({ clave: "liquidaciones", expresionCron: "0 3 * * 1", activa: false, proximaEjecucion: proxima });
    const [a] = await consultar<{ entidad: string; entidad_id: number }>(db(), sql`SELECT entidad, entidad_id FROM auditoria_log ORDER BY id DESC LIMIT 1`);
    expect(a).toMatchObject({ entidad: "tarea_programada" });
    expect(Number(a!.entidad_id)).toBe(2);
    await repo().fijarProxima("liquidaciones", null);
    expect((await repo().buscarPorClave("liquidaciones"))!.proximaEjecucion).toBeNull();
  });

  it("candado: tomar, rechazar mientras esta tomado, terminar (libera y guarda el resultado) e historial", async () => {
    const id = await repo().tomarCandado("vigencia-documentos", AHORA, VENCE, "manual", ADMIN, (eid) => ({ ...audit(eid), entidad: "tarea_ejecucion", accion: "crear" }));
    expect(id).toEqual(expect.any(Number));
    expect(await repo().buscarPorClave("vigencia-documentos")).toMatchObject({ enEjecucion: true, bloqueadaDesde: AHORA });
    expect(await repo().tomarCandado("vigencia-documentos", new Date(AHORA.getTime() + 1000), VENCE, "planificador", null)).toBeNull();
    expect(await repo().buscarEjecucion(id!)).toMatchObject({ clave: "vigencia-documentos", estado: "en_curso", origen: "manual", usuarioId: ADMIN, usuarioNombre: expect.any(String), inicio: AHORA, fin: null });

    const fin = new Date(AHORA.getTime() + 1500);
    const proxima = new Date("2026-12-15T08:00:00Z");
    await repo().terminar("vigencia-documentos", { ejecucionId: id!, bloqueadaDesde: AHORA, fin, estado: "ok", resumen: "12 revisados", error: null, proximaEjecucion: proxima });
    expect(await repo().buscarEjecucion(id!)).toMatchObject({ estado: "ok", fin, duracionMs: 1500, resumen: "12 revisados" });
    expect(await repo().buscarPorClave("vigencia-documentos")).toMatchObject({
      enEjecucion: false, bloqueadaDesde: null, ultimoResultado: "ok", ultimaDuracionMs: 1500, ultimoResumen: "12 revisados", proximaEjecucion: proxima
    });
    const [a] = await consultar<{ entidad: string; entidad_id: number }>(db(), sql`SELECT entidad, entidad_id FROM auditoria_log ORDER BY id DESC LIMIT 1`);
    expect(a!.entidad).toBe("tarea_ejecucion");
    expect(Number(a!.entidad_id)).toBe(id);

    // Libre: se vuelve a tomar.
    expect(await repo().tomarCandado("vigencia-documentos", fin, VENCE, "cron", null)).toEqual(expect.any(Number));
  });

  it("un candado vencido se retoma y el dueno anterior ya no lo libera", async () => {
    const viejo = new Date(VENCE.getTime() - 1000);
    const e1 = await repo().tomarCandado("particiones", viejo, new Date(viejo.getTime() - 60_000), "planificador", null);
    const e2 = await repo().tomarCandado("particiones", AHORA, VENCE, "planificador", null);
    expect(e1).not.toBeNull();
    expect(e2).not.toBeNull();
    await repo().terminar("particiones", { ejecucionId: e1!, bloqueadaDesde: viejo, fin: AHORA, estado: "error", resumen: null, error: "tarde", proximaEjecucion: null });
    expect(await repo().buscarPorClave("particiones")).toMatchObject({ enEjecucion: true, bloqueadaDesde: AHORA });
    expect((await repo().buscarEjecucion(e1!))!.estado).toBe("error");
  });

  it("historial paginado (mas reciente primero), filtrado por tarea, y poda", async () => {
    const ids: number[] = [];
    for (let i = 0; i < 4; i++) {
      const t = new Date(AHORA.getTime() + i * 60_000);
      const id = (await repo().tomarCandado("webhooks", t, VENCE, "planificador", null))!;
      await repo().terminar("webhooks", { ejecucionId: id, bloqueadaDesde: t, fin: t, estado: i === 2 ? "error" : "ok", resumen: `vuelta ${i}`, error: i === 2 ? "fallo" : null, proximaEjecucion: null });
      ids.push(id);
    }
    const p1 = await repo().ejecuciones({ clave: "webhooks", pagina: 1, tamano: 3 });
    expect(p1.total).toBe(4);
    expect(p1.items.map((e) => e.id)).toEqual([ids[3], ids[2], ids[1]]);
    expect(p1.items[1]).toMatchObject({ estado: "error", error: "fallo", nombreTarea: "Webhooks de aviso de venta", usuarioNombre: null });
    expect((await repo().ejecuciones({ clave: "webhooks", pagina: 2, tamano: 3 })).items.map((e) => e.id)).toEqual([ids[0]]);
    expect((await repo().ejecuciones({ pagina: 1, tamano: 50 })).total).toBeGreaterThanOrEqual(4);
    expect(await repo().podarHistorial("webhooks", 2)).toBe(2);
    expect((await repo().ejecuciones({ clave: "webhooks", pagina: 1, tamano: 10 })).items.map((e) => e.id)).toEqual([ids[3], ids[2]]);
    expect(await repo().podarHistorial("webhooks", 10)).toBe(0);
  });
});

// Dos conexiones de verdad, en paralelo: el UPDATE condicional deja pasar a
// una sola. Fuera de la transaccion de describeDb (necesita commits), asi que
// restaura la fila y borra lo que creo.
const url = process.env.DATABASE_URL ?? "mysql://cotizapp:cotizapp@localhost:3306/cotizapp";
const pools: mysql.Pool[] = [];
async function clienteReal(): Promise<DbClient | null> {
  try {
    const pool = mysql.createPool({ uri: url, connectTimeout: 2000 });
    await pool.query("SELECT 1");
    pools.push(pool);
    return drizzle(pool, { schema, mode: "default" });
  } catch {
    return null;
  }
}
const a = await clienteReal();
const b = await clienteReal();
afterAll(async () => {
  await Promise.all(pools.map((p) => p.end()));
});

describe.skipIf(!a || !b)("candado con dos conexiones simultaneas (KAN-235)", () => {
  it("de dos intentos a la vez, solo uno toma el candado", async () => {
    const ra = new DrizzleTareaProgramadaRepository(a!);
    const rb = new DrizzleTareaProgramadaRepository(b!);
    const antes = (await ra.buscarPorClave("particiones"))!;
    const creadas: number[] = [];
    try {
      for (let i = 0; i < 5; i++) {
        const t = new Date(AHORA.getTime() + i * 1000);
        const r = await Promise.all([ra.tomarCandado("particiones", t, VENCE, "planificador", null), rb.tomarCandado("particiones", t, VENCE, "cron", null)]);
        const ganadores = r.filter((x) => x !== null) as number[];
        expect(ganadores).toHaveLength(1);
        creadas.push(...ganadores);
        await ra.terminar("particiones", { ejecucionId: ganadores[0]!, bloqueadaDesde: t, fin: t, estado: "ok", resumen: null, error: null, proximaEjecucion: antes.proximaEjecucion });
      }
    } finally {
      if (creadas.length) await a!.execute(sql`DELETE FROM tarea_ejecucion WHERE id IN (${sql.join(creadas.map((id) => sql`${id}`), sql`, `)})`);
      await a!.execute(
        sql`UPDATE tarea_programada SET en_ejecucion = ${antes.enEjecucion ? 1 : 0}, bloqueada_desde = ${antes.bloqueadaDesde}, ultima_ejecucion = ${antes.ultimaEjecucion},
            ultimo_resultado = ${antes.ultimoResultado}, ultima_duracion_ms = ${antes.ultimaDuracionMs}, ultimo_resumen = ${antes.ultimoResumen}, proxima_ejecucion = ${antes.proximaEjecucion}
            WHERE clave = 'particiones'`
      );
    }
  });
});
