import {
  actualizarTareaSchema,
  claveTareaParamSchema,
  listarEjecucionesQuerySchema,
  previsualizarCronQuerySchema,
  ZONA_HORARIA_POR_DEFECTO,
  type ClaveTarea,
  type EjecucionTarea,
  type EvaluadorCron,
  type OrigenEjecucion,
  type ResultadoTarea,
  type TareaProgramada,
  type TareaProgramadaRepository
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { validar } from "../validacion.js";
import { describirCron } from "./describir-cron.js";

// Tareas programadas (KAN-235): configuracion, ejecucion con candado e
// historial. Las reglas viven aca; el planificador (planificador.ts), los
// scripts job:* y la ruta "Ejecutar ahora" son composiciones de ejecutarTarea.

/** Un job invocable. `args` solo lo usan los scripts (ej. el periodo de liquidaciones). */
export type EjecutorTarea = (args?: string[]) => Promise<ResultadoTarea>;
export type EjecutoresTareas = Record<ClaveTarea, EjecutorTarea>;

/** Temporizadores (setTimeout/setInterval): inyectables para probar con reloj falso. */
export interface Temporizadores {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
  setInterval(fn: () => void, ms: number): unknown;
  clearInterval(id: unknown): void;
}
// application no depende de los tipos de Node ni del DOM: se toman de globalThis.
export const temporizadoresDelSistema = (): Temporizadores => globalThis as unknown as Temporizadores;

export interface DepsTareas {
  tareaRepository: TareaProgramadaRepository;
  evaluadorCron: EvaluadorCron;
  ahora?: () => Date;
  log?: (mensaje: string, error?: unknown) => void;
  temporizadores?: Temporizadores;
}

/** Un candado mas viejo que esto se considera abandonado (proceso caido a mitad de una ejecucion). */
export const CANDADO_VENCE_MS = 30 * 60_000;
/** Ejecuciones que se conservan por tarea (webhooks corre cada minuto). */
export const HISTORIAL_POR_TAREA = 500;
export const MAX_RESUMEN = 500;
export const MAX_ERROR = 1000;
/** "Ejecutar ahora" espera a lo mas esto; despues responde 202 y la tarea sigue. */
export const ESPERA_EJECUCION_MANUAL_MS = 20_000;

export const truncar = (s: string | null | undefined, max: number): string | null => {
  if (s === null || s === undefined || s === "") return null;
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
};

const reloj = (deps: DepsTareas) => deps.ahora?.() ?? new Date();

/** Proxima ejecucion de una tarea activa despues de `desde`; null si esta pausada. */
export function siguienteEjecucion(evaluador: EvaluadorCron, t: Pick<TareaProgramada, "activa" | "expresionCron" | "zonaHoraria">, desde: Date): Date | null {
  if (!t.activa) return null;
  return evaluador.proximas(t.expresionCron, t.zonaHoraria, desde, 1)[0] ?? null;
}

export interface TareaProgramadaVista extends TareaProgramada {
  descripcionHorario: string;
  proximas: Date[];
}

function vista(deps: DepsTareas, t: TareaProgramada): TareaProgramadaVista {
  const ahora = reloj(deps);
  let proximas: Date[] = [];
  if (t.activa) {
    try {
      proximas = deps.evaluadorCron.proximas(t.expresionCron, t.zonaHoraria, ahora, 3);
    } catch {
      proximas = [];
    }
  }
  return {
    ...t,
    // Sin planificador activo nadie la ha calculado todavia: se muestra la teorica.
    proximaEjecucion: t.activa ? (t.proximaEjecucion ?? proximas[0] ?? null) : null,
    descripcionHorario: describirCron(t.expresionCron),
    proximas
  };
}

async function tareaOError(deps: DepsTareas, clave: ClaveTarea): Promise<TareaProgramada> {
  const t = await deps.tareaRepository.buscarPorClave(clave);
  if (!t) throw new ErrorAplicacion(404, "TAREA_NO_ENCONTRADA", `No existe la tarea ${clave}`);
  return t;
}

export function listarTareas(deps: DepsTareas) {
  return async () => (await deps.tareaRepository.listar()).map((t) => vista(deps, t));
}

/** Vista previa para el editor del admin: nunca lanza por una expresion invalida. */
export function previsualizarCron(deps: DepsTareas) {
  return (query: unknown) => {
    const q = validar(previsualizarCronQuerySchema, query);
    const zona = q.zona?.trim() || ZONA_HORARIA_POR_DEFECTO;
    const expresion = q.expresion.trim();
    if (!deps.evaluadorCron.zonaValida(zona)) return { valida: false as const, error: `Zona horaria desconocida: ${zona}` };
    const error = expresion ? deps.evaluadorCron.validar(expresion, zona) : "Escribe una expresión cron";
    if (error) return { valida: false as const, error };
    return {
      valida: true as const,
      descripcion: describirCron(expresion),
      proximas: deps.evaluadorCron.proximas(expresion, zona, reloj(deps), 3)
    };
  };
}

export function actualizarTarea(deps: DepsTareas) {
  return async (clave: unknown, body: unknown, usuarioId: number | null): Promise<TareaProgramadaVista> => {
    const { clave: c } = validar(claveTareaParamSchema, { clave });
    const dto = validar(actualizarTareaSchema, body);
    const antes = await tareaOError(deps, c);
    const expresionCron = dto.expresionCron ?? antes.expresionCron;
    const zonaHoraria = dto.zonaHoraria ?? antes.zonaHoraria;
    const activa = dto.activa ?? antes.activa;
    if (!deps.evaluadorCron.zonaValida(zonaHoraria)) {
      throw new ErrorAplicacion(400, "ZONA_HORARIA_INVALIDA", `Zona horaria desconocida: ${zonaHoraria}`);
    }
    const error = deps.evaluadorCron.validar(expresionCron, zonaHoraria);
    if (error) throw new ErrorAplicacion(400, "EXPRESION_CRON_INVALIDA", error);

    const proximaEjecucion = siguienteEjecucion(deps.evaluadorCron, { activa, expresionCron, zonaHoraria }, reloj(deps));
    const elegir = (t: { expresionCron: string; zonaHoraria: string; activa: boolean }) => ({
      expresionCron: t.expresionCron,
      zonaHoraria: t.zonaHoraria,
      activa: t.activa
    });
    const despues = await deps.tareaRepository.actualizar(
      c,
      { expresionCron, zonaHoraria, activa, proximaEjecucion },
      {
        usuarioId,
        entidad: "tarea_programada",
        entidadId: antes.id,
        accion: dto.activa === false && antes.activa ? "suspender" : "editar",
        datosAntes: { clave: c, ...elegir(antes) },
        datosDespues: { clave: c, ...elegir({ expresionCron, zonaHoraria, activa }) }
      }
    );
    return vista(deps, despues);
  };
}

export type InicioEjecucion =
  | { estado: "ocupada" }
  | { estado: "iniciada"; ejecucionId: number; termino: Promise<EjecucionTarea> };

/**
 * Corre una tarea con candado en la base: si otra instancia (o el cron del
 * sistema) ya la esta corriendo, devuelve "ocupada" sin ejecutar nada. Si
 * toma el candado, la ejecucion queda en tarea_ejecucion; `termino` resuelve
 * con la ejecucion cerrada y nunca rechaza por un fallo del job (queda como
 * estado "error"). Solo rechaza si la base falla al cerrar.
 */
export function ejecutarTarea(deps: DepsTareas & { ejecutores: EjecutoresTareas }) {
  return async (
    clave: ClaveTarea,
    opciones: { origen: OrigenEjecucion; usuarioId?: number | null; args?: string[] }
  ): Promise<InicioEjecucion> => {
    const ejecutor = deps.ejecutores[clave];
    const inicio = reloj(deps);
    const usuarioId = opciones.usuarioId ?? null;
    const tarea = await tareaOError(deps, clave);
    const ejecucionId = await deps.tareaRepository.tomarCandado(
      clave,
      inicio,
      new Date(inicio.getTime() - CANDADO_VENCE_MS),
      opciones.origen,
      usuarioId,
      opciones.origen === "manual"
        ? (id) => ({
            usuarioId,
            entidad: "tarea_ejecucion",
            entidadId: id,
            accion: "crear",
            datosAntes: null,
            datosDespues: { tarea: clave, tareaId: tarea.id, origen: "manual" }
          })
        : undefined
    );
    if (ejecucionId === null) return { estado: "ocupada" };

    const termino = (async () => {
      let r: ResultadoTarea;
      try {
        r = await ejecutor(opciones.args);
      } catch (e) {
        r = { ok: false, resumen: "", error: e instanceof Error ? e.message : String(e) };
      }
      const fin = reloj(deps);
      // Config vigente al terminar: el horario pudo cambiar mientras corria.
      const actual = (await deps.tareaRepository.buscarPorClave(clave)) ?? tarea;
      let proximaEjecucion: Date | null = null;
      try {
        proximaEjecucion = siguienteEjecucion(deps.evaluadorCron, actual, fin);
      } catch (e) {
        deps.log?.(`Tarea ${clave}: no se pudo calcular la proxima ejecucion`, e);
      }
      await deps.tareaRepository.terminar(clave, {
        ejecucionId,
        bloqueadaDesde: inicio,
        fin,
        estado: r.ok ? "ok" : "error",
        resumen: truncar(r.resumen, MAX_RESUMEN),
        error: r.ok ? null : (truncar(r.error ?? "Terminó con errores", MAX_ERROR) as string),
        proximaEjecucion
      });
      try {
        await deps.tareaRepository.podarHistorial(clave, HISTORIAL_POR_TAREA);
      } catch (e) {
        deps.log?.(`Tarea ${clave}: no se pudo podar el historial`, e);
      }
      const ejecucion = await deps.tareaRepository.buscarEjecucion(ejecucionId);
      if (!ejecucion) throw new Error(`No se encontro la ejecucion ${ejecucionId}`);
      return ejecucion;
    })();
    return { estado: "iniciada", ejecucionId, termino };
  };
}

/**
 * "Ejecutar ahora" del admin: respeta el candado (409 si ya corre) y espera
 * el resultado hasta `esperaMs`; si la tarea sigue, responde "en_curso" y
 * termina sola (el resultado queda en el historial).
 */
export function ejecutarTareaAhora(deps: DepsTareas & { ejecutores: EjecutoresTareas; esperaMs?: number }) {
  return async (
    clave: unknown,
    usuarioId: number | null
  ): Promise<{ estado: "ok" | "error" | "en_curso"; ejecucion: EjecucionTarea }> => {
    const { clave: c } = validar(claveTareaParamSchema, { clave });
    const r = await ejecutarTarea(deps)(c, { origen: "manual", usuarioId });
    if (r.estado === "ocupada") {
      throw new ErrorAplicacion(409, "TAREA_EN_EJECUCION", "La tarea ya se está ejecutando. Intenta en un momento.");
    }
    r.termino.catch((e) => deps.log?.(`Tarea ${c}: no se pudo cerrar la ejecucion ${r.ejecucionId}`, e));
    const timers = deps.temporizadores ?? temporizadoresDelSistema();
    let espera: unknown;
    const tiempo = new Promise<null>((listo) => {
      espera = timers.setTimeout(() => listo(null), deps.esperaMs ?? ESPERA_EJECUCION_MANUAL_MS);
    });
    try {
      const ejecucion = await Promise.race([r.termino, tiempo]);
      if (ejecucion) return { estado: ejecucion.estado === "ok" ? "ok" : "error", ejecucion };
    } finally {
      timers.clearTimeout(espera);
    }
    const enCurso = await deps.tareaRepository.buscarEjecucion(r.ejecucionId);
    return { estado: "en_curso", ejecucion: enCurso! };
  };
}

export function listarEjecuciones(deps: DepsTareas) {
  return async (query: unknown) => {
    const q = validar(listarEjecucionesQuerySchema, query);
    const { items, total } = await deps.tareaRepository.ejecuciones(q);
    return { items, pagina: q.pagina, tamano: q.tamano, total, totalPaginas: Math.max(1, Math.ceil(total / q.tamano)) };
  };
}

/**
 * El candado de una tarea para una operacion que no es la tarea misma pero no
 * debe correr a la vez que ella (2026-12-12: el deposito anticipado toma el
 * candado de "liquidaciones"). Corre `fn` como una ejecucion manual de la
 * tarea (queda en su historial, con `resumen`); si la tarea ya esta corriendo,
 * devuelve { ocupada: true } sin ejecutar nada. Un error de `fn` queda en el
 * historial y se relanza tal cual. Sin la fila de la tarea (base sin la
 * migracion 0008) corre `fn` directo, como los scripts job:*.
 */
export function candadoDeTarea(deps: DepsTareas, clave: ClaveTarea, usuarioId: number | null) {
  return async <T>(fn: () => Promise<T>, resumen: (valor: T) => string): Promise<{ ocupada: true } | { ocupada: false; valor: T }> => {
    let valor: T | undefined;
    let fallo: { error: unknown } | null = null;
    const ejecutor: EjecutorTarea = async () => {
      try {
        valor = await fn();
        return { ok: true, resumen: resumen(valor) };
      } catch (e) {
        fallo = { error: e };
        return { ok: false, resumen: "", error: e instanceof Error ? e.message : String(e) };
      }
    };
    let inicio: InicioEjecucion;
    try {
      inicio = await ejecutarTarea({ ...deps, ejecutores: { [clave]: ejecutor } as EjecutoresTareas })(clave, { origen: "manual", usuarioId });
    } catch (e) {
      if (e instanceof ErrorAplicacion && e.code === "TAREA_NO_ENCONTRADA") return { ocupada: false, valor: await fn() };
      throw e;
    }
    if (inicio.estado === "ocupada") return { ocupada: true };
    await inicio.termino;
    if (fallo) throw (fallo as { error: unknown }).error;
    return { ocupada: false, valor: valor as T };
  };
}
