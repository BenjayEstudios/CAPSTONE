import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import type { ColaTrabajos, CorreoSaliente, ServicioCorreo, TrabajoFallido } from "@cotizapp/domain";

// Cola de trabajos (KAN-237): de punta a punta con la cola en memoria (5
// intentos, como BullMQ sin el backoff) y trabajo_fallido en memoria:
// correo que falla -> 5 intentos -> fallido -> el admin lo ve y lo reintenta.
// Ademas permisos, y que sin REDIS_URL el correo y el health-check quedan
// exactamente como antes.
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

let filas: TrabajoFallido[] = [];
const auditoria: unknown[] = [];

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      return usuarios[id] ?? null;
    }
  },
  DrizzleWebhookProveedorRepository: class {
    async contarPorEstado() {
      return { entregada: 7, fallida: 1 };
    }
  },
  DrizzleTrabajoFallidoRepository: class {
    async registrar(t: Omit<TrabajoFallido, "id">, ahora: Date) {
      const id = filas.length + 1;
      filas.push({ ...t, id, reintentosManuales: 0, estado: "pendiente", creadoEn: ahora, ultimoFalloEn: ahora, actualizadoEn: ahora, usuarioId: null, usuarioNombre: null } as TrabajoFallido);
      return id;
    }
    async buscarPorId(id: number) {
      const f = filas.find((x) => x.id === id);
      return f ? { ...f } : null;
    }
    async listar(f: { estado?: string; pagina: number; tamano: number }) {
      const items = filas.filter((x) => !f.estado || x.estado === f.estado).reverse();
      return { items, total: items.length };
    }
    async contarPorEstado() {
      return filas.reduce<Record<string, number>>((r, f) => ({ ...r, [f.estado]: (r[f.estado] ?? 0) + 1 }), {});
    }
    async cambiarEstado(id: number, desde: string[], c: { estado: TrabajoFallido["estado"]; usuarioId?: number; sumarReintento?: boolean; ahora: Date }, a?: unknown) {
      const f = filas.find((x) => x.id === id);
      if (!f || !desde.includes(f.estado)) return false;
      Object.assign(f, { estado: c.estado, actualizadoEn: c.ahora }, c.usuarioId !== undefined ? { usuarioId: c.usuarioId } : {});
      if (c.sumarReintento) f.reintentosManuales++;
      if (a) auditoria.push(a);
      return true;
    }
    async fallarOtraVez(id: number, error: string, intentos: number, ahora: Date) {
      Object.assign(filas.find((x) => x.id === id)!, { estado: "pendiente", error, intentos, ultimoFalloEn: ahora });
    }
  }
}));

const bearer = (sub: string) => ({ authorization: `Bearer ${jwt.sign({ sub, organizacionId: 1, rol: "x" }, SECRET)}` });

// SMTP falso: falla mientras `smtpCaido` sea true.
let smtpCaido = true;
const enviados: CorreoSaliente[] = [];
const smtp: ServicioCorreo = {
  enviar: vi.fn(async (c: CorreoSaliente) => {
    if (smtpCaido) throw new Error("535 Authentication failed");
    enviados.push(c);
  })
};
let cola: import("@cotizapp/infrastructure").ColaTrabajosEnMemoria;
let correoDiferido: ServicioCorreo;

beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { colaTrabajosRoutes } = await import("./index.js");
  const { healthCheckRoute } = await import("../health-check/index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  const { crearManejadoresTrabajos } = await import("../../lib/colas.js");
  const { crearProcesadorTrabajos, correoEnCola } = await import("@cotizapp/application");
  const { ColaTrabajosEnMemoria, DrizzleTrabajoFallidoRepository } = await import("@cotizapp/infrastructure");
  cola = new ColaTrabajosEnMemoria({ intentos: 5, procesarAlEncolar: false });
  cola.iniciar(crearProcesadorTrabajos({ manejadores: crearManejadoresTrabajos({ servicioCorreo: smtp }), trabajoFallidoRepository: new DrizzleTrabajoFallidoRepository({} as never) }));
  correoDiferido = correoEnCola({ colaTrabajos: cola, respaldo: smtp });
  app = Fastify();
  app.setErrorHandler(errorHandler);
  app.decorate("db", {} as never);
  app.decorate("colaTrabajos", cola as ColaTrabajos);
  [...colaTrabajosRoutes, healthCheckRoute].forEach((r) => app.route(r));
});

beforeEach(() => {
  filas = [];
  auditoria.length = 0;
  enviados.length = 0;
  smtpCaido = true;
  vi.mocked(smtp.enviar).mockClear();
});

const correo: CorreoSaliente = { para: "compras@elfogon.test", asunto: "Confirmacion de compra CM-10042", texto: "Gracias" };

describe("de punta a punta: correo fallido -> trabajo_fallido -> reintento", () => {
  it("5 intentos, queda pendiente con el error; el admin lo lista, lo reintenta con el SMTP arreglado y queda resuelto", async () => {
    await correoDiferido.enviar(correo);
    expect(smtp.enviar).not.toHaveBeenCalled(); // encolado, no enviado en el momento
    await cola.drenar();
    expect(smtp.enviar).toHaveBeenCalledTimes(5);
    expect(filas).toHaveLength(1);

    const estado = await app.inject({ method: "GET", url: "/cola-trabajos", headers: bearer("2") });
    expect(estado.statusCode).toBe(200);
    expect(estado.json()).toMatchObject({
      modo: "memoria",
      conectada: true,
      fallidos: { pendiente: 1 },
      colas: [{ cola: "correos" }, { cola: "webhooks" }],
      // KAN-237: las entregas de webhooks se cuentan desde su tabla (la fuente de verdad).
      entregasWebhook: { entregada: 7, fallida: 1 }
    });

    const lista = await app.inject({ method: "GET", url: "/cola-trabajos/fallidos?estado=pendiente", headers: bearer("2") });
    expect(lista.json()).toMatchObject({ total: 1, items: [{ id: 1, cola: "correos", nombre: "enviar", intentos: 5, error: "535 Authentication failed", datos: { correo } }] });

    smtpCaido = false;
    const r = await app.inject({ method: "POST", url: "/cola-trabajos/fallidos/1/reintentar", headers: bearer("1") });
    await cola.drenar();
    // La cola de prueba no procesa al encolar: responde 202 (reencolado) y el worker lo resuelve.
    expect(r.statusCode).toBe(202);
    expect(r.json()).toMatchObject({ id: 1, estado: "reencolado", reintentosManuales: 1, usuarioId: 1 });
    expect(enviados).toEqual([correo]);
    expect(filas[0]!.estado).toBe("resuelto");
    expect(auditoria).toHaveLength(1);
  });

  it("si el reintento vuelve a fallar, la misma fila vuelve a pendiente (no se duplica); descartar la saca de la lista", async () => {
    await correoDiferido.enviar(correo);
    await cola.drenar();
    expect((await app.inject({ method: "POST", url: "/cola-trabajos/fallidos/1/reintentar", headers: bearer("1") })).statusCode).toBe(202);
    await cola.drenar();
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ estado: "pendiente", reintentosManuales: 1 });

    const d = await app.inject({ method: "POST", url: "/cola-trabajos/fallidos/1/descartar", headers: bearer("1") });
    expect(d.statusCode).toBe(200);
    expect(d.json().estado).toBe("descartado");
    expect((await app.inject({ method: "POST", url: "/cola-trabajos/fallidos/1/descartar", headers: bearer("1") })).json().error.code).toBe("TRABAJO_NO_DESCARTABLE");
  });
});

describe("permisos y errores", () => {
  it("401 sin token; 403 sin gestionar_tareas; parcial lee pero no reintenta ni descarta", async () => {
    expect((await app.inject({ method: "GET", url: "/cola-trabajos" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/cola-trabajos", headers: bearer("3") })).statusCode).toBe(403);
    expect((await app.inject({ method: "GET", url: "/cola-trabajos/fallidos", headers: bearer("3") })).statusCode).toBe(403);
    expect((await app.inject({ method: "GET", url: "/cola-trabajos/fallidos", headers: bearer("2") })).statusCode).toBe(200);
    expect((await app.inject({ method: "POST", url: "/cola-trabajos/fallidos/1/reintentar", headers: bearer("2") })).statusCode).toBe(403);
    expect((await app.inject({ method: "POST", url: "/cola-trabajos/fallidos/1/descartar", headers: bearer("2") })).statusCode).toBe(403);
  });

  it("404 si no existe; 400 con un filtro o id invalido", async () => {
    const r = await app.inject({ method: "POST", url: "/cola-trabajos/fallidos/99/reintentar", headers: bearer("1") });
    expect(r.statusCode).toBe(404);
    expect(r.json().error.code).toBe("TRABAJO_FALLIDO_NO_ENCONTRADO");
    expect((await app.inject({ method: "GET", url: "/cola-trabajos/fallidos?estado=raro", headers: bearer("1") })).statusCode).toBe(400);
    expect((await app.inject({ method: "POST", url: "/cola-trabajos/fallidos/abc/reintentar", headers: bearer("1") })).statusCode).toBe(400);
  });
});

describe("sin REDIS_URL todo queda como antes", () => {
  it("crearColaTrabajos da la cola en memoria y el correo diferido ES el servicio directo (mismo objeto)", async () => {
    const { crearColaTrabajos, crearCorreoDiferido } = await import("../../lib/colas.js");
    const c = crearColaTrabajos({ COLA_INTENTOS: 5, COLA_BACKOFF_MS: 10_000, COLA_CONCURRENCIA: 2, COLA_PREFIJO: "cotizapp" }, () => {});
    expect(c.modo).toBe("memoria");
    expect(crearCorreoDiferido(c, smtp, () => {})).toBe(smtp);
  });

  it("el health-check responde lo mismo de siempre (sin campo redis)", async () => {
    const r = await app.inject({ method: "GET", url: "/health-check" });
    expect(r.statusCode).toBe(200);
    expect(Object.keys(r.json()).sort()).toEqual(["status", "timestamp"]);
  });

  it("sin REDIS_URL un reintento manual se envia en el momento: 200 con el resultado", async () => {
    const { ColaTrabajosEnMemoria } = await import("@cotizapp/infrastructure");
    const { crearProcesadorTrabajos } = await import("@cotizapp/application");
    const { crearManejadoresTrabajos } = await import("../../lib/colas.js");
    const { DrizzleTrabajoFallidoRepository } = await import("@cotizapp/infrastructure");
    const sincrona = new ColaTrabajosEnMemoria();
    sincrona.iniciar(crearProcesadorTrabajos({ manejadores: crearManejadoresTrabajos({ servicioCorreo: smtp }), trabajoFallidoRepository: new DrizzleTrabajoFallidoRepository({} as never) }));
    const otra = Fastify();
    otra.setErrorHandler((await import("../../lib/error-handler.js")).errorHandler);
    otra.decorate("db", {} as never);
    otra.decorate("colaTrabajos", sincrona as ColaTrabajos);
    (await import("./index.js")).colaTrabajosRoutes.forEach((r) => otra.route(r));
    filas.push({ id: 1, cola: "correos", nombre: "enviar", datos: { correo }, error: "x", intentos: 5, reintentosManuales: 0, estado: "pendiente", creadoEn: new Date(), ultimoFalloEn: new Date(), actualizadoEn: new Date(), usuarioId: null, usuarioNombre: null });
    smtpCaido = false;
    const r = await otra.inject({ method: "POST", url: "/cola-trabajos/fallidos/1/reintentar", headers: bearer("1") });
    expect(r.statusCode).toBe(200);
    expect(r.json().estado).toBe("resuelto");
    expect(enviados).toEqual([correo]);
  });
});

describe("health-check con Redis", () => {
  it("informa redis ok/caido y status sigue ok (Docker no reinicia el backend si Redis cae)", async () => {
    const { healthCheckRoute } = await import("../health-check/index.js");
    for (const [disponible, esperado] of [[true, "ok"], [false, "caido"]] as const) {
      const a = Fastify();
      a.decorate("colaTrabajos", { modo: "redis", disponible: async () => disponible } as unknown as ColaTrabajos);
      a.route(healthCheckRoute);
      const r = await a.inject({ method: "GET", url: "/health-check" });
      expect(r.statusCode).toBe(200);
      expect(r.json()).toMatchObject({ status: "ok", redis: esperado });
    }
  });
});
