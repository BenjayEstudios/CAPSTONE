import { describe, expect, it, vi } from "vitest";
import type { ProcesadorTrabajos, TrabajoEnCola } from "@cotizapp/domain";
import { ColaTrabajosEnMemoria } from "./cola-memoria.js";
import { memoriaDeInfo } from "./cola-bullmq.js";

// Cola en memoria (KAN-237): la que usa el backend sin REDIS_URL (sincrona,
// un intento) y la que simula los reintentos de BullMQ en los tests.

const trabajo: TrabajoEnCola = { cola: "correos", nombre: "enviar", datos: { correo: { para: "a@b.test", asunto: "x", texto: "y" } } };

function procesador(fallarHasta: number): ProcesadorTrabajos & { ejecutar: ReturnType<typeof vi.fn> } {
  let n = 0;
  return {
    ejecutar: vi.fn(async () => {
      if (++n <= fallarHasta) throw new Error(`fallo ${n}`);
    }),
    alAgotar: vi.fn(async () => {}),
    alCompletar: vi.fn(async () => {})
  };
}

describe("ColaTrabajosEnMemoria", () => {
  it("por defecto (sin Redis): procesa al encolar, un solo intento; si falla avisa alAgotar y encolar no lanza", async () => {
    const cola = new ColaTrabajosEnMemoria();
    const p = procesador(99);
    cola.iniciar(p);
    await expect(cola.encolar(trabajo)).resolves.toBeUndefined();
    expect(p.ejecutar).toHaveBeenCalledTimes(1);
    expect(p.alAgotar).toHaveBeenCalledWith(trabajo, "fallo 1", 1);
    expect(p.alCompletar).not.toHaveBeenCalled();
    expect(await cola.estado()).toMatchObject({ modo: "memoria", conectada: true, colas: [{ cola: "correos", esperando: 0, fallidos: 1 }] });
    expect(await cola.disponible()).toBe(true);
  });

  it("con 5 intentos reintenta hasta agotar y recien ahi avisa alAgotar con el ultimo error", async () => {
    const cola = new ColaTrabajosEnMemoria({ intentos: 5, procesarAlEncolar: false });
    const p = procesador(99);
    cola.iniciar(p);
    await cola.encolar(trabajo);
    expect(p.ejecutar).not.toHaveBeenCalled();
    expect((await cola.estado()).colas[0]!.esperando).toBe(1);
    expect(await cola.drenar()).toBe(1);
    expect(p.ejecutar).toHaveBeenCalledTimes(5);
    expect(p.alAgotar).toHaveBeenCalledTimes(1);
    expect(p.alAgotar).toHaveBeenCalledWith(trabajo, "fallo 5", 5);
    expect(cola.historial.map((h) => h.intento)).toEqual([1, 2, 3, 4, 5]);
  });

  it("si un reintento funciona: alCompletar y no alAgotar", async () => {
    const cola = new ColaTrabajosEnMemoria({ intentos: 5, procesarAlEncolar: false });
    const p = procesador(2);
    cola.iniciar(p);
    await cola.encolar(trabajo);
    await cola.drenar();
    expect(p.ejecutar).toHaveBeenCalledTimes(3);
    expect(p.alCompletar).toHaveBeenCalledWith(trabajo);
    expect(p.alAgotar).not.toHaveBeenCalled();
  });

  it("sin iniciar no procesa nada; despues de cerrar tampoco", async () => {
    const cola = new ColaTrabajosEnMemoria({ procesarAlEncolar: false });
    await cola.encolar(trabajo);
    expect(await cola.drenar()).toBe(0);
    const p = procesador(0);
    cola.iniciar(p);
    await cola.cerrar();
    expect(await cola.drenar()).toBe(0);
    expect(p.ejecutar).not.toHaveBeenCalled();
  });
});

describe("memoriaDeInfo", () => {
  it("lee used_memory y maxmemory de INFO memory (0 = sin tope)", () => {
    expect(memoriaDeInfo("# Memory\r\nused_memory:1048576\r\nused_memory_human:1.00M\r\nmaxmemory:67108864\r\n")).toEqual({ usadaBytes: 1048576, maximaBytes: 67108864 });
    expect(memoriaDeInfo("used_memory:10\r\nmaxmemory:0\r\n")).toEqual({ usadaBytes: 10, maximaBytes: null });
    expect(memoriaDeInfo("nada")).toBeNull();
  });
});
