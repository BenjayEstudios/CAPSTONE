import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";

// Rutas de tareas programadas (KAN-235): permisos, contrato y candado, con
// el repositorio en memoria y el evaluador real (croner).
const SECRET = "secreto-solo-para-test";
let app: FastifyInstance;

const ctx = (id: number, permisos: Record<string, string>) => ({
  usuario: { id, estado: "activo", organizacionId: 1 },
  rol: { permisos },
  organizacion: { id: 1, tipo: "interna", estado: "activa" }
});
const usuarios: Record<number, unknown> = {
  1: ctx(1, { gestionar_tareas: "total" }),
  2: ctx(2, { gestionar_tareas: "parcial" }),
  3: ctx(3, { ver_auditoria: "total", gestionar_tareas: "ninguno" })
};

type Fila = { id: number; clave: string; nombre: string; descripcion: string; expresionCron: string; zonaHoraria: string; activa: boolean; enEjecucion: boolean; bloqueadaDesde: Date | null; proximaEjecucion: Date | null; [k: string]: unknown };
let tareas: Fila[] = [];
let ejecuciones: Array<Record<string, unknown>> = [];
const auditoria: unknown[] = [];
const fila = (id: number, clave: string, expresionCron: string): Fila => ({
  id, clave, nombre: clave, descripcion: "", expresionCron, zonaHoraria: "America/Santiago", activa: true, enEjecucion: false,
  bloqueadaDesde: null, ultimaEjecucion: null, ultimoResultado: null, ultimaDuracionMs: null, ultimoResumen: null, proximaEjecucion: null, actualizadoEn: new Date()
});

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      return usuarios[id] ?? null;
    }
  },
  DrizzleTareaProgramadaRepository: class {
    async listar() {
      return tareas.map((t) => ({ ...t }));
    }
    async buscarPorClave(clave: string) {
      const t = tareas.find((x) => x.clave === clave);
      return t ? { ...t } : null;
    }
    async actualizar(clave: string, cambios: Record<string, unknown>, a: unknown) {
      const t = tareas.find((x) => x.clave === clave)!;
      Object.assign(t, cambios);
      auditoria.push(a);
      return { ...t };
    }
    async fijarProxima() {}
    async tomarCandado(clave: string, ahora: Date, _v: Date, origen: string, usuarioId: number | null, aud?: (id: number) => unknown) {
      const t = tareas.find((x) => x.clave === clave)!;
      if (t.enEjecucion) return null;
      t.enEjecucion = true;
      t.bloqueadaDesde = ahora;
      const id = ejecuciones.length + 1;
      ejecuciones.push({ id, clave, nombreTarea: t.nombre, inicio: ahora, fin: null, duracionMs: null, estado: "en_curso", origen, resumen: null, error: null, usuarioId, usuarioNombre: "Admin" });
      if (aud) auditoria.push(aud(id));
      return id;
    }
    async terminar(clave: string, f: { ejecucionId: number; fin: Date; estado: string; resumen: string | null; error: string | null }) {
      Object.assign(ejecuciones.find((e) => e.id === f.ejecucionId)!, { fin: f.fin, estado: f.estado, resumen: f.resumen, error: f.error, duracionMs: 5 });
      Object.assign(tareas.find((x) => x.clave === clave)!, { enEjecucion: false, bloqueadaDesde: null, ultimoResultado: f.estado });
    }
    async ejecuciones(f: { clave?: string; pagina: number; tamano: number }) {
      const items = ejecuciones.filter((e) => !f.clave || e.clave === f.clave).reverse();
      return { items: items.slice((f.pagina - 1) * f.tamano, f.pagina * f.tamano), total: items.length };
    }
    async buscarEjecucion(id: number) {
      return ejecuciones.find((e) => e.id === id) ?? null;
    }
    async podarHistorial() {
      return 0;
    }
  }
}));

const bearer = (sub: string) => ({ authorization: `Bearer ${jwt.sign({ sub, organizacionId: 1, rol: "x" }, SECRET)}` });
const vigencia = vi.fn(async () => ({ ok: true, resumen: "4 documentos revisados" }));
const lento = { soltar: () => {} };

beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { tareaProgramadaRoutes } = await import("./index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.setErrorHandler(errorHandler);
  app.decorate("db", {} as never);
  app.decorate("planificador", { activo: () => true, refrescar: vi.fn() } as never);
  app.decorate("ejecutoresTareas", {
    "vigencia-documentos": vigencia,
    webhooks: async () => ({ ok: false, resumen: "", error: "2 entregas no se pudieron procesar" }),
    liquidaciones: () => new Promise((r) => (lento.soltar = () => r({ ok: true, resumen: "fin" }))),
    particiones: async () => ({ ok: true, resumen: "ok" })
  } as never);
  tareaProgramadaRoutes.forEach((r) => app.route(r));
});

beforeEach(() => {
  tareas = [fila(1, "webhooks", "* * * * *"), fila(2, "liquidaciones", "0 6 * * 2"), fila(3, "vigencia-documentos", "0 5 * * *"), fila(4, "particiones", "0 1 1 * *")];
  ejecuciones = [];
  auditoria.length = 0;
});

describe("permisos de /tareas-programadas", () => {
  it("401 sin token; 403 sin el permiso; parcial solo lee", async () => {
    expect((await app.inject({ method: "GET", url: "/tareas-programadas" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/tareas-programadas", headers: bearer("3") })).statusCode).toBe(403);
    expect((await app.inject({ method: "GET", url: "/tareas-programadas", headers: bearer("2") })).statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: "/tareas-programadas/ejecuciones", headers: bearer("2") })).statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: "/tareas-programadas/previsualizar?expresion=*%20*%20*%20*%20*", headers: bearer("2") })).statusCode).toBe(200);
    expect((await app.inject({ method: "PATCH", url: "/tareas-programadas/webhooks", headers: bearer("2"), payload: { activa: false } })).statusCode).toBe(403);
    expect((await app.inject({ method: "POST", url: "/tareas-programadas/webhooks/ejecutar", headers: bearer("2"), payload: {} })).statusCode).toBe(403);
    expect((await app.inject({ method: "PATCH", url: "/tareas-programadas/webhooks", headers: bearer("3"), payload: { activa: false } })).statusCode).toBe(403);
  });
});

describe("contrato", () => {
  it("GET lista con planificadorActivo, descripcion del horario y proximas", async () => {
    const r = await app.inject({ method: "GET", url: "/tareas-programadas", headers: bearer("1") });
    expect(r.statusCode).toBe(200);
    const b = r.json();
    expect(b.planificadorActivo).toBe(true);
    expect(b.items).toHaveLength(4);
    expect(b.items[1]).toMatchObject({ clave: "liquidaciones", descripcionHorario: "Cada martes a las 06:00" });
    expect(b.items[1].proximas).toHaveLength(3);
  });

  it("previsualizar: valida o explica el error", async () => {
    const ok = await app.inject({ method: "GET", url: "/tareas-programadas/previsualizar?expresion=0%203%20*%20*%201&zona=America/Santiago", headers: bearer("1") });
    expect(ok.json()).toMatchObject({ valida: true, descripcion: "Cada lunes a las 03:00" });
    expect(ok.json().proximas).toHaveLength(3);
    const mal = await app.inject({ method: "GET", url: "/tareas-programadas/previsualizar?expresion=0%203%20*", headers: bearer("1") });
    expect(mal.statusCode).toBe(200);
    expect(mal.json()).toMatchObject({ valida: false, error: expect.stringContaining("5 campos") });
  });

  it("PATCH valida la expresion y la zona, devuelve las proximas 3, audita y refresca el planificador", async () => {
    const r = await app.inject({ method: "PATCH", url: "/tareas-programadas/vigencia-documentos", headers: bearer("1"), payload: { expresionCron: "0 3 * * 1" } });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ clave: "vigencia-documentos", expresionCron: "0 3 * * 1", descripcionHorario: "Cada lunes a las 03:00" });
    expect(r.json().proximas).toHaveLength(3);
    expect(auditoria[0]).toMatchObject({ usuarioId: 1, entidad: "tarea_programada", accion: "editar" });
    expect(app.planificador!.refrescar).toHaveBeenCalled();

    const pausa = await app.inject({ method: "PATCH", url: "/tareas-programadas/webhooks", headers: bearer("1"), payload: { activa: false } });
    expect(pausa.json()).toMatchObject({ activa: false, proximaEjecucion: null, proximas: [] });

    const mala = await app.inject({ method: "PATCH", url: "/tareas-programadas/webhooks", headers: bearer("1"), payload: { expresionCron: "99 * * * *" } });
    expect(mala.statusCode).toBe(400);
    expect(mala.json().error.code).toBe("EXPRESION_CRON_INVALIDA");
    const zona = await app.inject({ method: "PATCH", url: "/tareas-programadas/webhooks", headers: bearer("1"), payload: { zonaHoraria: "Marte/Base" } });
    expect(zona.json().error.code).toBe("ZONA_HORARIA_INVALIDA");
    expect((await app.inject({ method: "PATCH", url: "/tareas-programadas/respaldo", headers: bearer("1"), payload: { activa: true } })).statusCode).toBe(400);
  });

  it("Ejecutar ahora: 200 ok, 200 error, 409 si ya corre, 202 si tarda; el historial lo registra", async () => {
    const ok = await app.inject({ method: "POST", url: "/tareas-programadas/vigencia-documentos/ejecutar", headers: bearer("1"), payload: {} });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ estado: "ok", ejecucion: { clave: "vigencia-documentos", origen: "manual", usuarioId: 1, resumen: "4 documentos revisados" } });
    expect(vigencia).toHaveBeenCalledTimes(1);
    expect(auditoria[0]).toMatchObject({ entidad: "tarea_ejecucion", accion: "crear", usuarioId: 1 });

    const err = await app.inject({ method: "POST", url: "/tareas-programadas/webhooks/ejecutar", headers: bearer("1"), payload: {} });
    expect(err.statusCode).toBe(200);
    expect(err.json()).toMatchObject({ estado: "error", ejecucion: { error: "2 entregas no se pudieron procesar" } });

    tareas[3]!.enEjecucion = true;
    const ocupada = await app.inject({ method: "POST", url: "/tareas-programadas/particiones/ejecutar", headers: bearer("1"), payload: {} });
    expect(ocupada.statusCode).toBe(409);
    expect(ocupada.json().error.code).toBe("TAREA_EN_EJECUCION");

    const h = await app.inject({ method: "GET", url: "/tareas-programadas/ejecuciones?clave=vigencia-documentos", headers: bearer("1") });
    expect(h.json()).toMatchObject({ total: 1, pagina: 1, totalPaginas: 1, items: [{ clave: "vigencia-documentos", estado: "ok" }] });
    expect((await app.inject({ method: "GET", url: "/tareas-programadas/ejecuciones?tamano=500", headers: bearer("1") })).statusCode).toBe(400);
  });

  it("Ejecutar ahora de una tarea lenta responde 202 en_curso", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const p = app.inject({ method: "POST", url: "/tareas-programadas/liquidaciones/ejecutar", headers: bearer("1"), payload: {} });
      // El handler arma su espera despues de los preHandler: se avanza de a poco.
      for (let i = 0; i < 30; i++) await vi.advanceTimersByTimeAsync(1000);
      const r = await p;
      expect(r.statusCode).toBe(202);
      expect(r.json()).toMatchObject({ estado: "en_curso", ejecucion: { clave: "liquidaciones", estado: "en_curso" } });
    } finally {
      vi.useRealTimers();
      lento.soltar();
    }
  });
});
