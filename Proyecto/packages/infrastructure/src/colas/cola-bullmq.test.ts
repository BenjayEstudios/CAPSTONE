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
