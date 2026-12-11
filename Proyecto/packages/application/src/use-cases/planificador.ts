import type { ClaveTarea } from "@cotizapp/domain";
import {
  ejecutarTarea,
  siguienteEjecucion,
  temporizadoresDelSistema,
  type DepsTareas,
  type EjecutoresTareas
} from "./tareas-programadas.use-cases.js";

// Planificador de tareas dentro del backend (KAN-235). Cada `intervaloMs`
// (30 s) lee la configuracion de la base (asi toma los cambios del admin y
// de otras instancias sin reiniciar) y corre las tareas activas cuya
// proxima_ejecucion ya paso. Cada ejecucion pasa por ejecutarTarea, que toma
// el candado en la base: aunque haya dos backends o siga el cron del sistema,
// una tarea nunca corre dos veces a la vez.
//
// - Tarea activa sin proxima_ejecucion: se calcula y se guarda (no corre).
// - Atrasada mas de `atrasoMaximoMs` (el backend estuvo apagado mucho rato):
//   no se recupera, se salta a la siguiente.
// - detener(): deja de programar, espera el tick en curso y, hasta
//   `esperaMs`, las ejecuciones en curso. Lo llama el preClose de Fastify.

export interface OpcionesPlanificador extends DepsTareas {
  ejecutores: EjecutoresTareas;
  intervaloMs?: number;
  atrasoMaximoMs?: number;
}

export interface Planificador {
  iniciar(): void;
  /** Revisa ya (ej. despues de editar una tarea), sin esperar el intervalo. */
  refrescar(): void;
  detener(esperaMs?: number): Promise<void>;
  /** Una vuelta completa; para tests. */
  revisar(): Promise<void>;
  enCurso(): ClaveTarea[];
  activo(): boolean;
}

export const INTERVALO_PLANIFICADOR_MS = 30_000;
export const ATRASO_MAXIMO_MS = 24 * 60 * 60_000;

export function crearPlanificador(opciones: OpcionesPlanificador): Planificador {
  const intervaloMs = opciones.intervaloMs ?? INTERVALO_PLANIFICADOR_MS;
  const atrasoMaximoMs = opciones.atrasoMaximoMs ?? ATRASO_MAXIMO_MS;
  const ahora = () => opciones.ahora?.() ?? new Date();
  const log = (m: string, e?: unknown) => opciones.log?.(m, e);
  const repo = opciones.tareaRepository;
  const timers = opciones.temporizadores ?? temporizadoresDelSistema();
  const ejecutar = ejecutarTarea(opciones);

  const enCurso = new Map<ClaveTarea, Promise<unknown>>();
  let temporizador: unknown = null;
  let revisionEnCurso: Promise<void> | null = null;
  let detenido = true;
  let parar = false;

  async function revisar(): Promise<void> {
    const t0 = ahora();
    const tareas = await repo.listar();
    for (const t of tareas) {
      if (parar) break; // detener() a mitad de la vuelta: no se lanza nada nuevo
      if (!t.activa || enCurso.has(t.clave)) continue;
      try {
        if (!t.proximaEjecucion) {
          await repo.fijarProxima(t.clave, siguienteEjecucion(opciones.evaluadorCron, t, t0));
          continue;
        }
        if (t.proximaEjecucion.getTime() > t0.getTime()) continue;
        if (t0.getTime() - t.proximaEjecucion.getTime() > atrasoMaximoMs) {
          log(`Tarea ${t.clave}: se omitio la ejecucion de ${t.proximaEjecucion.toISOString()} (demasiado atrasada)`);
          await repo.fijarProxima(t.clave, siguienteEjecucion(opciones.evaluadorCron, t, t0));
          continue;
        }
        const r = await ejecutar(t.clave, { origen: "planificador" });
        if (r.estado === "ocupada") continue; // la corre otra instancia o el cron; ella fija la proxima
        const fin = r.termino
          .then((e) => {
            if (e.estado === "error") log(`Tarea ${t.clave} termino con error: ${e.error ?? ""}`);
          })
          .catch((e) => log(`Tarea ${t.clave}: no se pudo cerrar la ejecucion ${r.ejecucionId}`, e))
          .finally(() => enCurso.delete(t.clave));
        enCurso.set(t.clave, fin);
      } catch (e) {
        log(`Tarea ${t.clave}: no se pudo programar`, e);
      }
    }
  }

  function vuelta(): void {
    if (detenido || revisionEnCurso) return;
    revisionEnCurso = revisar()
      .catch((e) => log("Planificador: no se pudieron leer las tareas", e))
      .finally(() => {
        revisionEnCurso = null;
      });
  }

  return {
    iniciar() {
      if (!detenido) return;
      detenido = false;
      parar = false;
      temporizador = timers.setInterval(vuelta, intervaloMs);
      // En Node, que el intervalo no mantenga vivo el proceso.
      (temporizador as { unref?: () => void } | null)?.unref?.();
      vuelta();
    },
    refrescar() {
      vuelta();
    },
    async detener(esperaMs = 10_000) {
      detenido = true;
      parar = true;
      if (temporizador !== null) timers.clearInterval(temporizador);
      temporizador = null;
      await revisionEnCurso;
      if (enCurso.size === 0) return;
      let espera: unknown;
      await Promise.race([
        Promise.allSettled([...enCurso.values()]),
        new Promise<void>((listo) => {
          espera = timers.setTimeout(listo, esperaMs);
        })
      ]);
      timers.clearTimeout(espera);
      if (enCurso.size > 0) log(`Planificador detenido con tareas aun en curso: ${[...enCurso.keys()].join(", ")}`);
    },
    revisar,
    enCurso: () => [...enCurso.keys()],
    activo: () => !detenido
  };
}
