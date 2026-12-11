import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ResultadoTarea } from "@cotizapp/domain";
import { crearPlanificador } from "./planificador.js";
import type { EjecutoresTareas } from "./tareas-programadas.use-cases.js";
import { evaluadorFalso, repoTareasMem } from "./tareas-programadas.fakes.test-utils.js";

// Planificador con reloj falso (KAN-235): vi.useFakeTimers mueve Date y los
// temporizadores; el planificador usa ambos (ahora() por defecto y globalThis).

const INICIO = new Date("2026-12-14T10:00:10Z");

function jobs() {
  const llamadas: string[] = [];
  const job = (clave: string) => async (): Promise<ResultadoTarea> => {
    llamadas.push(clave);
    return { ok: true, resumen: `${clave} listo` };
  };
  const ejecutores: EjecutoresTareas = {
    liquidaciones: job("liquidaciones"),
    "vigencia-documentos": job("vigencia-documentos"),
    webhooks: job("webhooks"),
    particiones: job("particiones")
  };
  return { llamadas, ejecutores };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(INICIO);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("planificador de tareas (KAN-235)", () => {
  it("primera vuelta calcula las proximas sin ejecutar; luego corre webhooks cada minuto y registra el historial", async () => {
    const m = repoTareasMem({ liquidaciones: { activa: false }, "vigencia-documentos": { expresionCron: "0 11 * * *" }, particiones: { expresionCron: "0 1 * * 1" } });
    const { llamadas, ejecutores } = jobs();
    const p = crearPlanificador({ tareaRepository: m.repo, evaluadorCron: evaluadorFalso, ejecutores, intervaloMs: 30_000 });
    p.iniciar();
    await vi.advanceTimersByTimeAsync(0);
    expect(llamadas).toEqual([]);
    expect(m.buscar("webhooks")!.proximaEjecucion).toEqual(new Date("2026-12-14T10:01:00Z"));
    expect(m.buscar("vigencia-documentos")!.proximaEjecucion).toEqual(new Date("2026-12-14T11:00:00Z"));
    expect(m.buscar("liquidaciones")!.proximaEjecucion).toBeNull(); // pausada

    // 10:00:40: aun no toca. 10:01:10: corre webhooks una vez.
    await vi.advanceTimersByTimeAsync(30_000);
    expect(llamadas).toEqual([]);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(llamadas).toEqual(["webhooks"]);
    expect(m.buscar("webhooks")).toMatchObject({ ultimoResultado: "ok", enEjecucion: false, proximaEjecucion: new Date("2026-12-14T10:02:00Z") });

    // Hasta las 11:00:10: webhooks cada minuto y vigencia una vez.
    await vi.advanceTimersByTimeAsync(59 * 60_000);
    expect(llamadas.filter((c) => c === "webhooks")).toHaveLength(60);
    expect(llamadas.filter((c) => c === "vigencia-documentos")).toHaveLength(1);
    expect(llamadas).not.toContain("liquidaciones");
    expect(m.ejecuciones.every((e) => e.origen === "planificador" && e.estado === "ok")).toBe(true);
    await p.detener();
  });

  it("toma los cambios de la base en la vuelta siguiente: pausar detiene la tarea", async () => {
    const m = repoTareasMem({ liquidaciones: { activa: false }, "vigencia-documentos": { activa: false }, particiones: { activa: false } });
    const { llamadas, ejecutores } = jobs();
    const p = crearPlanificador({ tareaRepository: m.repo, evaluadorCron: evaluadorFalso, ejecutores, intervaloMs: 30_000 });
    p.iniciar();
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    const antes = llamadas.length;
    expect(antes).toBeGreaterThan(0);
    m.buscar("webhooks")!.activa = false; // lo que hace PATCH { activa: false }
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(llamadas.length).toBe(antes);
    await p.detener();
  });

  it("si otro proceso tiene el candado (cron del sistema u otra instancia) no corre", async () => {
    const m = repoTareasMem({
      webhooks: { proximaEjecucion: new Date("2026-12-14T10:00:00Z"), enEjecucion: true, bloqueadaDesde: new Date("2026-12-14T10:00:05Z") },
      liquidaciones: { activa: false }, "vigencia-documentos": { activa: false }, particiones: { activa: false }
    });
    const { llamadas, ejecutores } = jobs();
    const p = crearPlanificador({ tareaRepository: m.repo, evaluadorCron: evaluadorFalso, ejecutores });
    await p.revisar();
    expect(llamadas).toEqual([]);
    expect(m.ejecuciones).toHaveLength(0);
  });

  it("una ejecucion muy atrasada (backend apagado mas de 24 h) se salta y se reprograma", async () => {
    const m = repoTareasMem({
      liquidaciones: { expresionCron: "0 6 * * 2", proximaEjecucion: new Date("2026-12-08T06:00:00Z") },
      webhooks: { activa: false }, "vigencia-documentos": { activa: false }, particiones: { activa: false }
    });
    const { llamadas, ejecutores } = jobs();
    const log = vi.fn();
    const p = crearPlanificador({ tareaRepository: m.repo, evaluadorCron: evaluadorFalso, ejecutores, log });
    await p.revisar();
    expect(llamadas).toEqual([]);
    expect(m.buscar("liquidaciones")!.proximaEjecucion).toEqual(new Date("2026-12-15T06:00:00Z"));
    expect(log).toHaveBeenCalledWith(expect.stringContaining("se omitio"), undefined);
  });

  it("detener() deja de programar y espera la ejecucion en curso", async () => {
    const m = repoTareasMem({
      webhooks: { proximaEjecucion: new Date("2026-12-14T10:00:00Z") },
      liquidaciones: { activa: false }, "vigencia-documentos": { activa: false }, particiones: { activa: false }
    });
    let soltar!: () => void;
    const { ejecutores } = jobs();
    let veces = 0;
    ejecutores.webhooks = () => {
      veces++;
      return new Promise<ResultadoTarea>((r) => (soltar = () => r({ ok: true, resumen: "fin" })));
    };
    const p = crearPlanificador({ tareaRepository: m.repo, evaluadorCron: evaluadorFalso, ejecutores });
    p.iniciar();
    await vi.advanceTimersByTimeAsync(0);
    expect(p.enCurso()).toEqual(["webhooks"]);
    const parada = p.detener(60_000);
    expect(p.activo()).toBe(false);
    soltar();
    await parada;
    expect(m.buscar("webhooks")).toMatchObject({ enEjecucion: false, ultimoResultado: "ok" });
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(veces).toBe(1);
  });
});
