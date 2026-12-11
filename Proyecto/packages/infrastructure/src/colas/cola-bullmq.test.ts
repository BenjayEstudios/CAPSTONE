import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProcesadorTrabajos, TrabajoEnCola } from "@cotizapp/domain";
import { ColaTrabajosBullMQ } from "./cola-bullmq.js";

// Adaptador BullMQ (KAN-237).
// - Sin Redis (siempre corre, tambien en CI): encolar falla al instante, el
//   estado lo refleja y el proceso no se cae por el error de conexion.
// - Con Redis real: solo si REDIS_URL_PRUEBA esta definida (no en CI), p. ej.
//   docker run -d --name cotizapp-redis-prueba -p 6391:6379 redis:7-alpine
//   REDIS_URL_PRUEBA=redis://localhost:6391 pnpm vitest run src/colas
//   Usa un prefijo propio y lo borra al terminar.

const abiertas: ColaTrabajosBullMQ[] = [];
afterEach(async () => {
  await Promise.all(abiertas.splice(0).map((c) => c.cerrar()));
});

const trabajo = (n: number): TrabajoEnCola => ({ cola: "correos", nombre: "enviar", datos: { correo: { para: `c${n}@b.test`, asunto: "x", texto: "y" } } });

describe("ColaTrabajosBullMQ sin Redis", () => {
  it("encolar lanza al instante, disponible es false y el estado dice por que; nada tumba el proceso", async () => {
    const log = vi.fn();
    const cola = new ColaTrabajosBullMQ({ url: "redis://127.0.0.1:1", log });
    abiertas.push(cola);
    cola.iniciar({ ejecutar: async () => {}, alAgotar: async () => {}, alCompletar: async () => {} });
    const inicio = Date.now();
    await expect(cola.encolar(trabajo(1))).rejects.toThrow(/Redis no disponible/);
    expect(Date.now() - inicio).toBeLessThan(500);
    expect(await cola.disponible()).toBe(false);
    expect(await cola.estado()).toMatchObject({ modo: "redis", conectada: false, colas: [], error: expect.stringContaining("Redis no responde") });
    await new Promise((r) => setTimeout(r, 300));
    // El error de conexion se registra una vez (no en cada reintento de ioredis).
    expect(log.mock.calls.filter(([m]) => String(m).startsWith("Redis no disponible")).length).toBeLessThanOrEqual(1);
  });
});

// TLS (rediss://, como Redis Cloud de pago): solo con REDIS_TLS_URL_PRUEBA y
// la CA del servidor en NODE_EXTRA_CA_CERTS (ver docs/desarrollo/COLAS-Y-REINTENTOS.md).
const urlTls = process.env.REDIS_TLS_URL_PRUEBA;

describe.skipIf(!urlTls)("ColaTrabajosBullMQ con TLS (rediss://)", () => {
  it("conecta por TLS, encola y procesa", async () => {
    const cola = new ColaTrabajosBullMQ({ url: urlTls as string, prefijo: `cotizapp-tls-${process.pid}` });
    abiertas.push(cola);
    expect(await cola.esperarConexion(5000)).toBe(true);
    const hechos: TrabajoEnCola[] = [];
    cola.iniciar({ ejecutar: async (t) => void hechos.push(t), alAgotar: async () => {}, alCompletar: async () => {} });
    await cola.encolar(trabajo(9));
    const fin = Date.now() + 5000;
    while (!hechos.length && Date.now() < fin) await new Promise((r) => setTimeout(r, 50));
    expect(hechos).toEqual([trabajo(9)]);
    expect(await cola.disponible()).toBe(true);
  });
});

const url = process.env.REDIS_URL_PRUEBA;

describe.skipIf(!url)("ColaTrabajosBullMQ con Redis real", () => {
  const prefijo = `cotizapp-test-${process.pid}-${Date.now()}`;

  async function esperar(cond: () => boolean, ms = 10_000) {
    const fin = Date.now() + ms;
    while (!cond()) {
      if (Date.now() > fin) throw new Error("Tiempo agotado esperando la condicion");
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  async function nuevaCola() {
    const cola = new ColaTrabajosBullMQ({ url: url as string, prefijo, intentos: 3, backoffMs: 100, concurrencia: 1 });
    abiertas.push(cola);
    await esperar(() => (cola as unknown as { conexion: { status: string } }).conexion.status === "ready");
    return cola;
  }

  it("reintenta con backoff y, al agotar los intentos, avisa alAgotar una sola vez con el ultimo error", async () => {
    const cola = await nuevaCola();
    const intentos: number[] = [];
    const agotados: Array<[TrabajoEnCola, string, number]> = [];
    const p: ProcesadorTrabajos = {
      ejecutar: async () => {
        intentos.push(Date.now());
        throw new Error(`smtp caido ${intentos.length}`);
      },
      alAgotar: async (t, e, n) => void agotados.push([t, e, n]),
      alCompletar: async () => {}
    };
    cola.iniciar(p);
    await cola.encolar(trabajo(1));
    await esperar(() => agotados.length === 1);
    expect(intentos).toHaveLength(3);
    // Backoff exponencial: ~100 ms y ~200 ms entre intentos.
    expect(intentos[1]! - intentos[0]!).toBeGreaterThanOrEqual(90);
    expect(intentos[2]! - intentos[1]!).toBeGreaterThanOrEqual(180);
    expect(agotados[0]).toEqual([trabajo(1), "smtp caido 3", 3]);
    const e = await cola.estado();
    expect(e).toMatchObject({ modo: "redis", conectada: true, error: null });
    expect(e.colas[0]).toMatchObject({ cola: "correos", fallidos: 1 });
    expect(e.memoria?.usadaBytes).toBeGreaterThan(0);
    expect(await cola.disponible()).toBe(true);
  });

  it("webhooks: un job con retraso corre despues de ese tiempo y el mismo idUnico no se agrega dos veces", async () => {
    const cola = await nuevaCola();
    const corridas: Array<{ t: TrabajoEnCola; en: number }> = [];
    cola.iniciar({ ejecutar: async (t) => void corridas.push({ t, en: Date.now() }), alAgotar: async () => {}, alCompletar: async () => {} });
    const inicio = Date.now();
    const t: TrabajoEnCola = { cola: "webhooks", nombre: "entregar", datos: { entregaId: 7 }, retrasoMs: 400, idUnico: "webhook-7-1" };
    await cola.encolar(t);
    await cola.encolar({ ...t });
    await esperar(() => corridas.length === 1);
    await new Promise((r) => setTimeout(r, 300));
    expect(corridas).toHaveLength(1);
    expect(corridas[0]!.t).toEqual({ cola: "webhooks", nombre: "entregar", datos: { entregaId: 7 } });
    expect(corridas[0]!.en - inicio).toBeGreaterThanOrEqual(380);
    expect((await cola.estado()).colas.map((c) => c.cola)).toEqual(["correos", "webhooks"]);
  });

  it("al conectar avisa si maxmemory-policy no es noeviction", async () => {
    const admin = new (await import("ioredis")).Redis(url as string);
    const antes = (await admin.config("GET", "maxmemory-policy")) as string[];
    await admin.config("SET", "maxmemory-policy", "volatile-lru");
    try {
      const log = vi.fn();
      const cola = new ColaTrabajosBullMQ({ url: url as string, prefijo, log });
      abiertas.push(cola);
      await esperar(() => log.mock.calls.some(([m]) => String(m).includes("maxmemory-policy=volatile-lru")));
      expect((await cola.estado()).memoria?.politica).toBe("volatile-lru");
    } finally {
      await admin.config("SET", "maxmemory-policy", antes[1] ?? "noeviction");
      await admin.quit();
    }
  });

  it("un reintento manual lleva su trabajoFallidoId; si funciona al segundo intento, alCompletar y no alAgotar", async () => {
    const cola = await nuevaCola();
    let n = 0;
    const completados: TrabajoEnCola[] = [];
    const alAgotar = vi.fn(async () => {});
    cola.iniciar({
      ejecutar: async () => {
        if (++n === 1) throw new Error("timeout");
      },
      alAgotar,
      alCompletar: async (t) => void completados.push(t)
    });
    await cola.encolar({ ...trabajo(2), trabajoFallidoId: 41 });
    await esperar(() => completados.length === 1);
    expect(n).toBe(2);
    expect(completados[0]).toEqual({ ...trabajo(2), trabajoFallidoId: 41 });
    expect(alAgotar).not.toHaveBeenCalled();

    // Limpieza: las claves del prefijo de prueba.
    const r = (cola as unknown as { conexion: { keys(p: string): Promise<string[]>; del(...k: string[]): Promise<number> } }).conexion;
    const claves = await r.keys(`${prefijo}:*`);
    if (claves.length) await r.del(...claves);
  });
});
