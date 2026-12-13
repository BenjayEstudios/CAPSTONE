import { z } from "zod";

// Lista de correos (2026-12-11): la usan MAIL_REDIRIGIR_A (env del backend) y
// el destinatario del correo de prueba del admin (POST
// /plantillas-correo/:clave/prueba). Acepta un string con los correos
// separados por coma (o punto y coma), por ejemplo "a@x.cl, b@y.cl", o una
// lista de strings (cada uno puede traer comas tambien). Quita espacios y
// entradas vacias, descarta los duplicados (sin distinguir mayusculas; queda
// la primera forma escrita), valida cada correo y limita la cantidad.
// Un solo correo da una lista de uno: el caso de siempre.

export const MAXIMO_DESTINATARIOS_CORREO = 5;
export const LARGO_MAXIMO_CORREO = 160;

const correoSchema = z.string().email().max(LARGO_MAXIMO_CORREO);

/** Separa los correos de un string o de una lista; sin espacios ni vacios. */
export function separarCorreos(valor: string | readonly string[]): string[] {
  const partes = typeof valor === "string" ? [valor] : [...valor];
  return partes
    .flatMap((p) => p.split(/[,;]/))
    .map((c) => c.trim())
    .filter((c) => c !== "");
}

/** Quita los repetidos sin distinguir mayusculas; conserva el orden y la primera forma. */
export function sinCorreosDuplicados(correos: readonly string[]): string[] {
  const vistos = new Set<string>();
  return correos.filter((c) => {
    const k = c.toLowerCase();
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}

export interface OpcionesListaCorreos {
  /** Maximo de correos distintos (por defecto MAXIMO_DESTINATARIOS_CORREO). */
  maximo?: number;
  /** Prefijo de los mensajes de error, ej. "MAIL_REDIRIGIR_A". */
  nombre?: string;
}

/**
 * Schema Zod de una lista de correos: entra string o string[], sale string[]
 * normalizada (1 a `maximo` correos validos y distintos).
 */
export function listaCorreosSchema(opciones: OpcionesListaCorreos = {}) {
  const maximo = opciones.maximo ?? MAXIMO_DESTINATARIOS_CORREO;
  const prefijo = opciones.nombre ? `${opciones.nombre}: ` : "";
  return z.union([z.string().max(2000), z.array(z.string().max(2000)).max(50)]).transform((valor, ctx): string[] => {
    const correos = sinCorreosDuplicados(separarCorreos(valor));
    if (correos.length === 0) {
      ctx.addIssue({ code: "custom", message: `${prefijo}Indica al menos un correo` });
      return z.NEVER;
    }
    const invalidos = correos.filter((c) => !correoSchema.safeParse(c).success);
    if (invalidos.length > 0) {
      const plural = invalidos.length > 1 ? "Correos invalidos" : "Correo invalido";
      ctx.addIssue({ code: "custom", message: `${prefijo}${plural}: ${invalidos.join(", ")}` });
      return z.NEVER;
    }
    if (correos.length > maximo) {
      ctx.addIssue({ code: "custom", message: `${prefijo}Maximo ${maximo} correos distintos (vienen ${correos.length})` });
      return z.NEVER;
    }
    return correos;
  });
}
