import { ejecutarTarea, ErrorAplicacion, type EjecutoresTareas } from "@cotizapp/application";
import type { ClaveTarea } from "@cotizapp/domain";
import { createDbClient, DrizzleTareaProgramadaRepository, EvaluadorCronCroner } from "@cotizapp/infrastructure";
import { loadEnv } from "../config/env.js";
import { crearColaParaScript } from "../lib/colas.js";
import { crearEmisorWebhook } from "../lib/integracion.js";
import { crearEjecutoresTareas } from "../lib/tareas-programadas.js";

// Comun a los scripts job:* (KAN-235). Corre el job con el mismo candado que
// el planificador del backend: si el planificador (u otro cron) ya lo esta
// corriendo, no hace nada y sale con 0. La ejecucion queda en el historial
// del admin con origen "cron". Imprime el mismo JSON que antes y sale con 1
// si el job termino con errores.
//
// Si la base aun no tiene tarea_programada (migracion 0008 sin aplicar) o le
// falta la fila, corre el job directo, sin candado ni historial, como antes.

const log = (m: string, e?: unknown) => console.error(m, e instanceof Error ? e.message : (e ?? ""));

function sinTablaDeTareas(e: unknown): boolean {
  if (e instanceof ErrorAplicacion && e.code === "TAREA_NO_ENCONTRADA") return true;
  const codigo = (e as { code?: string; cause?: { code?: string } })?.cause?.code ?? (e as { code?: string })?.code;
  return codigo === "ER_NO_SUCH_TABLE";
}

export async function correrTareaDesdeScript(clave: ClaveTarea, args: string[] = []): Promise<never> {
  const env = loadEnv();
  const { db, pool } = createDbClient(env.DATABASE_URL);
  let codigo = 0;
  // KAN-237: con REDIS_URL, job:webhooks barre solo las huerfanas y agenda en
  // la cola los siguientes intentos (sin workers: los corre el backend).
  const colaTrabajos = clave === "webhooks" && env.REDIS_URL ? await crearColaParaScript(env, log) : undefined;
  try {
    const base = crearEjecutoresTareas({ db, pool, emisorWebhook: crearEmisorWebhook(env), colaTrabajos, log });
    let detalle: unknown;
    const ejecutores: EjecutoresTareas = {
      ...base,
      [clave]: async (a?: string[]) => {
        const r = await base[clave](a);
        detalle = r.detalle;
        return r;
      }
    };
    let inicio;
    try {
      inicio = await ejecutarTarea({ tareaRepository: new DrizzleTareaProgramadaRepository(db), evaluadorCron: new EvaluadorCronCroner(), ejecutores, log })(
        clave,
        { origen: "cron", args }
      );
    } catch (e) {
      if (!sinTablaDeTareas(e)) throw e;
      console.error(`Sin tarea_programada para ${clave}: se corre sin candado ni historial.`);
      const r = await ejecutores[clave](args);
      if (detalle !== undefined) console.log(JSON.stringify(detalle));
      if (!r.ok) {
        console.error(r.error ?? "Terminó con errores");
        codigo = 1;
      }
      return process.exit(codigo);
    }
    if (inicio.estado === "ocupada") {
      console.log(JSON.stringify({ omitida: true, motivo: `La tarea ${clave} ya se está ejecutando en otro proceso` }));
    } else {
      const e = await inicio.termino;
      if (detalle !== undefined) console.log(JSON.stringify(detalle));
      if (e.estado === "error") {
        console.error(e.error ?? "Terminó con errores");
        codigo = 1;
      }
    }
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    codigo = 1;
  } finally {
    await colaTrabajos?.cerrar();
    await pool.end();
  }
  process.exit(codigo);
}
