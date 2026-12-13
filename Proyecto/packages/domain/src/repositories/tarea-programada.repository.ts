import type { ClaveTarea, EjecucionTarea, OrigenEjecucion, ResultadoTareaEstado, TareaProgramada } from "../entities/tarea-programada.entity.js";
import type { RegistroAuditoria } from "./proveedor.repository.js";

export interface CambiosTarea {
  expresionCron?: string;
  zonaHoraria?: string;
  activa?: boolean;
  proximaEjecucion: Date | null;
}

export interface FinEjecucion {
  ejecucionId: number;
  /** El bloqueada_desde con que se tomo el candado: solo se libera el propio. */
  bloqueadaDesde: Date;
  fin: Date;
  estado: ResultadoTareaEstado;
  resumen: string | null;
  error: string | null;
  proximaEjecucion: Date | null;
}

// Puerto de persistencia de tarea_programada y tarea_ejecucion (KAN-235).
export interface TareaProgramadaRepository {
  listar(): Promise<TareaProgramada[]>;
  buscarPorClave(clave: ClaveTarea): Promise<TareaProgramada | null>;
  /** Actualiza la configuracion y deja la fila de auditoria en la misma transaccion. */
  actualizar(clave: ClaveTarea, cambios: CambiosTarea, auditoria: RegistroAuditoria): Promise<TareaProgramada>;
  /** Fija la proxima ejecucion calculada (sin auditoria: es del planificador). */
  fijarProxima(clave: ClaveTarea, proxima: Date | null): Promise<void>;
  /**
   * Toma el candado con un UPDATE condicional: solo si no esta en ejecucion o
   * si el candado vencio (bloqueada_desde < venceAntesDe). Si lo toma, crea la
   * fila de tarea_ejecucion "en_curso" (y la auditoria, si viene) y devuelve
   * su id; si no, null. Atomico: dos intentos simultaneos, uno solo gana.
   */
  tomarCandado(
    clave: ClaveTarea,
    ahora: Date,
    venceAntesDe: Date,
    origen: OrigenEjecucion,
    usuarioId: number | null,
    auditoria?: (ejecucionId: number) => RegistroAuditoria
  ): Promise<number | null>;
  /** Cierra la ejecucion, libera el candado (si sigue siendo el propio) y guarda el ultimo resultado. */
  terminar(clave: ClaveTarea, fin: FinEjecucion): Promise<void>;
  /** Historial, mas reciente primero. */
  ejecuciones(f: { clave?: ClaveTarea; estado?: "en_curso" | "ok" | "error"; pagina: number; tamano: number }): Promise<{ items: EjecucionTarea[]; total: number }>;
  buscarEjecucion(id: number): Promise<EjecucionTarea | null>;
  /** Deja solo las `conservar` ejecuciones mas recientes de la tarea. */
  podarHistorial(clave: ClaveTarea, conservar: number): Promise<number>;
}
