import { describe, expect, it, vi } from "vitest";
import type { ProcesadorTrabajos, TrabajoEnCola } from "@cotizapp/domain";
import { ColaTrabajosEnMemoria } from "./cola-memoria.js";
import { avisoPolitica, memoriaDeInfo, politicaDeInfo } from "./cola-bullmq.js";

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
    expect(await cola.estado()).toMatchObject({ modo: "memoria", conectada: true, colas: [{ cola: "correos", esperando: 0, fallidos: 1 }, { cola: "webhooks", fallidos: 0 }] });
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

describe("ColaTrabajosEnMemoria: id unico (KAN-237)", () => {
  it("el mismo idUnico no se agrega dos veces (como el jobId de BullMQ); el retraso queda guardado", async () => {
    const cola = new ColaTrabajosEnMemoria({ procesarAlEncolar: false });
    const t = { cola: "webhooks" as const, nombre: "entregar", datos: { entregaId: 7 }, retrasoMs: 61_500, idUnico: "webhook-7-1" };
    await cola.encolar(t);
    await cola.encolar({ ...t });
    expect(cola.enEspera()).toEqual([t]);
    const p = procesador(0);
    cola.iniciar(p);
    await cola.drenar();
    expect(p.ejecutar).toHaveBeenCalledTimes(1);
    expect((await cola.estado()).colas.find((c) => c.cola === "webhooks")).toMatchObject({ completados: 1, fallidos: 0 });
    expect((await cola.estado()).colas.find((c) => c.cola === "correos")).toMatchObject({ completados: 0 });
  });
});

describe("memoriaDeInfo, politica de expulsion", () => {
  it("lee used_memory, maxmemory (0 = sin tope) y maxmemory_policy de INFO memory", () => {
    expect(memoriaDeInfo("# Memory\r\nused_memory:1048576\r\nused_memory_human:1.00M\r\nmaxmemory:67108864\r\nmaxmemory_policy:noeviction\r\n")).toEqual({
      usadaBytes: 1048576, maximaBytes: 67108864, politica: "noeviction"
    });
    expect(memoriaDeInfo("used_memory:10\r\nmaxmemory:0\r\n")).toEqual({ usadaBytes: 10, maximaBytes: null, politica: null });
    expect(memoriaDeInfo("nada")).toBeNull();
  });

  it("avisa si la politica no es noeviction (Redis Cloud trae volatile-lru) o si no se puede leer", () => {
    expect(avisoPolitica("noeviction")).toBeNull();
    expect(avisoPolitica("volatile-lru")).toContain("maxmemory-policy=volatile-lru");
    expect(avisoPolitica(null)).toContain("No se pudo leer maxmemory-policy");
    expect(politicaDeInfo("maxmemory_policy:allkeys-lru\r\n")).toBe("allkeys-lru");
  });
});
