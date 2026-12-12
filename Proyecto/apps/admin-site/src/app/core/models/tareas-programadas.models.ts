// Contrato de /tareas-programadas (KAN-235). Las fechas vienen en ISO (UTC) y
// se muestran en la hora local del navegador.

export type ClaveTarea = "liquidaciones" | "vigencia-documentos" | "webhooks" | "particiones";
export type ResultadoTarea = "ok" | "error";
export type EstadoEjecucion = "en_curso" | "ok" | "error";
export type OrigenEjecucion = "planificador" | "manual" | "cron";

export interface TareaProgramada {
  clave: ClaveTarea;
  nombre: string;
  descripcion: string;
  expresionCron: string;
  zonaHoraria: string;
  activa: boolean;
  enEjecucion: boolean;
  bloqueadaDesde: string | null;
  ultimaEjecucion: string | null;
  ultimoResultado: ResultadoTarea | null;
  ultimaDuracionMs: number | null;
  ultimoResumen: string | null;
  /** null si la tarea esta pausada. */
  proximaEjecucion: string | null;
  /** Horario en lenguaje natural, ej. "Cada lunes a las 03:00". */
  descripcionHorario: string;
  /** Hasta 3 proximas ejecuciones; vacio si esta pausada. */
  proximas: string[];
  actualizadoEn: string;
}

export interface TareasProgramadasRespuesta {
  /** false si el servidor corre con SCHEDULER_ENABLED=false. */
  planificadorActivo: boolean;
  items: TareaProgramada[];
}

export type Previsualizacion =
  | { valida: true; descripcion: string; proximas: string[] }
  | { valida: false; error: string };

export interface CambiosTarea {
  expresionCron?: string;
  zonaHoraria?: string;
  activa?: boolean;
}

export interface Ejecucion {
  id: number;
  clave: string;
  nombreTarea: string;
  inicio: string;
  fin: string | null;
  duracionMs: number | null;
  estado: EstadoEjecucion;
  origen: OrigenEjecucion;
  resumen: string | null;
  error: string | null;
  usuarioId: number | null;
  usuarioNombre: string | null;
}

/** 200 si termino dentro del plazo del backend (estado ok/error); 202 si sigue (en_curso). */
export interface ResultadoEjecutar {
  estado: EstadoEjecucion;
  ejecucion: Ejecucion;
}

export interface EjecucionesRespuesta {
  items: Ejecucion[];
  pagina: number;
  tamano: number;
  total: number;
  totalPaginas: number;
}

export interface FiltrosEjecuciones {
  clave?: string;
  /** Resultado de la ejecucion (2026-12-12). */
  estado?: string;
  pagina?: number;
  tamano?: number;
}
