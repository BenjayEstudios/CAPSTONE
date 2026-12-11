import {
  EstadoEjecucion, OrigenEjecucion, ResultadoEjecutar, ResultadoTarea, TareaProgramada
} from "../../core/models/tareas-programadas.models";

export const ETIQUETA_ORIGEN: Record<OrigenEjecucion, string> = {
  planificador: "Planificador",
  manual: "Manual",
  cron: "Cron del sistema"
};

export const ETIQUETA_ESTADO_EJECUCION: Record<EstadoEjecucion, string> = {
  en_curso: "En curso",
  ok: "OK",
  error: "Error"
};

/** Zonas que ofrece el formulario; si la tarea usa otra, el componente la agrega. */
export const ZONAS_HORARIAS: ReadonlyArray<{ valor: string; etiqueta: string }> = [
  { valor: "America/Santiago", etiqueta: "America/Santiago (hora de Chile)" },
  { valor: "UTC", etiqueta: "UTC" }
];

export const EJEMPLOS_CRON: ReadonlyArray<{ etiqueta: string; expresion: string }> = [
  { etiqueta: "Cada minuto", expresion: "* * * * *" },
  { etiqueta: "Cada día a las 05:00", expresion: "0 5 * * *" },
  { etiqueta: "Cada lunes a las 03:00", expresion: "0 3 * * 1" },
  { etiqueta: "El día 1 de cada mes a la 01:00", expresion: "0 1 1 * *" }
];

/** Estado visible de la tarea: "En ejecución" manda sobre activa/pausada. */
export function estadoTarea(t: Pick<TareaProgramada, "activa" | "enEjecucion">): { clase: string; etiqueta: string } {
  if (t.enEjecucion) return { clase: "en-curso", etiqueta: "En ejecución" };
  return t.activa ? { clase: "activa", etiqueta: "Activa" } : { clase: "pausada", etiqueta: "Pausada" };
}

export function etiquetaResultado(r: ResultadoTarea | null): string {
  if (r === "ok") return "OK";
  if (r === "error") return "Error";
  return "—";
}

const fmtSegundos = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 1 });

/** 850 -> "850 ms"; 1200 -> "1,2 s"; 125000 -> "2 min 5 s"; 3780000 -> "1 h 3 min"; null -> "—". */
export function duracionLegible(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || Number.isNaN(ms) || ms < 0) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${fmtSegundos.format(Math.round(ms / 100) / 10)} s`;
  const totalSeg = Math.round(ms / 1000);
  if (totalSeg < 3600) {
    const min = Math.floor(totalSeg / 60);
    const seg = totalSeg % 60;
    return seg ? `${min} min ${seg} s` : `${min} min`;
  }
  const totalMin = Math.round(totalSeg / 60);
  const h = Math.floor(totalMin / 60);
  const min = totalMin % 60;
  return min ? `${h} h ${min} min` : `${h} h`;
}

const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/** ISO -> "lun 14-12-2026 03:00" en hora local del navegador; "—" si no es fecha. */
export function fechaHoraConDia(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${DIAS[d.getDay()]} ${dos(d.getDate())}-${dos(d.getMonth() + 1)}-${d.getFullYear()} ${dos(d.getHours())}:${dos(d.getMinutes())}`;
}

/** Aviso tras "Ejecutar ahora", segun lo que devolvio el backend (200 ok/error o 202 en_curso). */
export function mensajeEjecucion(r: ResultadoEjecutar): { tipo: "aviso" | "mensaje"; texto: string } {
  if (r.estado === "en_curso") {
    return { tipo: "aviso", texto: "Sigue en ejecución; el resultado aparecerá en el historial." };
  }
  if (r.estado === "ok") {
    const resumen = r.ejecucion?.resumen;
    return { tipo: "aviso", texto: resumen ? `Terminó OK: ${resumen}` : "Terminó OK." };
  }
  const error = r.ejecucion?.error;
  return { tipo: "mensaje", texto: error ? `Terminó con error: ${error}` : "Terminó con error." };
}

/** Antes de pedir la vista previa solo se descarta el campo vacio; el resto lo valida el backend. */
export function validarCronNoVacio(expresion: string): string | null {
  return expresion.trim() ? null : "Escribe la expresión cron.";
}

interface ErrorHttp {
  status?: number;
  error?: { error?: { code?: string; message?: string } } | null;
}

export function mensajeErrorTareas(e: ErrorHttp): string {
  const code = e?.error?.error?.code;
  const message = e?.error?.error?.message;
  if (code === "TAREA_EN_EJECUCION") return "La tarea ya se está ejecutando. Intenta en un momento.";
  if (code === "EXPRESION_CRON_INVALIDA") return message || "La expresión cron no es válida.";
  if (code === "ZONA_HORARIA_INVALIDA") return message || "La zona horaria no es válida.";
  if (e?.status === 0) return "No se pudo conectar con el servidor. Revisa tu conexión e intenta de nuevo.";
  if (e?.status === 401) return "Tu sesión expiró. Vuelve a ingresar.";
  if (e?.status === 403) return "No tienes permiso para esta acción.";
  if (e?.status === 404) return "La tarea no existe.";
  if (e?.status === 409) return message || "La tarea ya se está ejecutando. Intenta en un momento.";
  if (e?.status === 400) return message || "Revisa los datos e intenta de nuevo.";
  return message || "No se pudo completar la operación. Intenta de nuevo.";
}
