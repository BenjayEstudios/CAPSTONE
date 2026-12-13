import { HttpErrorResponse } from "@angular/common/http";

/** Texto fijo tras pedir el enlace: no revela si la cuenta existe. */
export const MENSAJE_ENLACE_ENVIADO =
  "Si hay una cuenta con ese correo, te enviamos un enlace para crear una contraseña nueva. Vence en 30 minutos. Revisa también la carpeta de spam.";

export const MENSAJE_ENLACE_INVALIDO = "El enlace no es válido o ya expiró. Solicita uno nuevo.";

export type CodigoErrorRecuperacion = "ENLACE_INVALIDO" | "RATE_LIMIT" | "VALIDACION" | "RED" | "SERVIDOR" | "DESCONOCIDO";

export interface ErrorRecuperacion {
  codigo: CodigoErrorRecuperacion;
  mensaje: string;
}

/**
 * "clave: La contraseña debe ...; clave: La contraseña debe ..." (formato de
 * VALIDACION del backend) -> "La contraseña debe .... La contraseña debe ...."
 */
export function mensajesValidacion(message: string): string {
  return message
    .split(";")
    .map((m) => m.trim().replace(/^[\w.]+:\s*/, ""))
    .filter(Boolean)
    .map((m) => (/[.!?]$/.test(m) ? m : `${m}.`))
    .join(" ");
}

/** Minutos a esperar segun Retry-After (segundos), si el backend lo expone. */
function minutosDeEspera(err: HttpErrorResponse): number | null {
  const s = Number(err.headers?.get("Retry-After"));
  return Number.isFinite(s) && s > 0 ? Math.ceil(s / 60) : null;
}

export function interpretarErrorRecuperacion(err: unknown): ErrorRecuperacion {
  if (!(err instanceof HttpErrorResponse)) return { codigo: "DESCONOCIDO", mensaje: "Ocurrió un error inesperado. Inténtalo nuevamente." };
  const cuerpo = err.error as { error?: { code?: string; message?: string } } | null;
  const code = cuerpo?.error?.code ?? "";
  if (err.status === 0) return { codigo: "RED", mensaje: "No se pudo conectar con el servidor. Revisa tu conexión e inténtalo nuevamente." };
  if (err.status === 429) {
    const min = minutosDeEspera(err);
    const espera = min ? (min === 1 ? "1 minuto" : `${min} minutos`) : "unos minutos";
    return { codigo: "RATE_LIMIT", mensaje: `Hiciste demasiados intentos seguidos. Espera ${espera} y vuelve a intentarlo.` };
  }
  if (code === "ENLACE_INVALIDO") return { codigo: "ENLACE_INVALIDO", mensaje: MENSAJE_ENLACE_INVALIDO };
  if (err.status === 400) {
    const detalle = cuerpo?.error?.message ? mensajesValidacion(cuerpo.error.message) : "";
    return { codigo: "VALIDACION", mensaje: detalle || "Revisa los datos ingresados." };
  }
  if (err.status >= 500) return { codigo: "SERVIDOR", mensaje: "El servidor tuvo un problema. Inténtalo más tarde." };
  return { codigo: "DESCONOCIDO", mensaje: "No se pudo completar la solicitud. Inténtalo nuevamente." };
}
