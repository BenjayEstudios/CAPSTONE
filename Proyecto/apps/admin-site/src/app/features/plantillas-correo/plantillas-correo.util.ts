import { BorradorPlantilla, PlantillaCorreo } from "../../core/models/plantillas-correo.models";

export type CampoPlantilla = "asunto" | "cuerpoHtml" | "cuerpoTexto";

/** Anchos de la vista previa: escritorio (tarjeta de 600 px con margen) y movil. */
export type AnchoVista = "escritorio" | "movil";
export const ANCHOS_VISTA: Record<AnchoVista, { px: number; etiqueta: string }> = {
  escritorio: { px: 680, etiqueta: "Escritorio" },
  movil: { px: 375, etiqueta: "Móvil" }
};

export const marcaVariable = (nombre: string) => `{{${nombre}}}`;

/** Inserta `insercion` reemplazando [inicio, fin) y devuelve el texto y la posicion del cursor. */
export function insertarEnTexto(texto: string, inicio: number | null, fin: number | null, insercion: string): { texto: string; cursor: number } {
  const i = inicio ?? texto.length;
  const f = fin ?? i;
  return { texto: texto.slice(0, i) + insercion + texto.slice(f), cursor: i + insercion.length };
}

export function borradorDe(p: PlantillaCorreo): BorradorPlantilla {
  return { asunto: p.asunto, cuerpoHtml: p.cuerpoHtml, cuerpoTexto: p.cuerpoTexto ?? "", activa: p.activa };
}

/** Hay cambios sin guardar respecto de la plantilla cargada. */
export function hayCambios(p: PlantillaCorreo | null, b: BorradorPlantilla | null): boolean {
  if (!p || !b) return false;
  const o = borradorDe(p);
  return o.asunto !== b.asunto || o.cuerpoHtml !== b.cuerpoHtml || (o.cuerpoTexto ?? "") !== (b.cuerpoTexto ?? "") || o.activa !== b.activa;
}

/** Lo que se envia al backend: texto alternativo vacio = null (se deriva del HTML). */
export function paraEnviar(b: BorradorPlantilla): BorradorPlantilla {
  return { ...b, cuerpoTexto: b.cuerpoTexto?.trim() ? b.cuerpoTexto : null };
}

/** Asunto y cuerpos (sin activa): lo que usan la vista previa y la prueba. */
export function contenidoDe(b: BorradorPlantilla): Omit<BorradorPlantilla, "activa"> {
  const e = paraEnviar(b);
  return { asunto: e.asunto, cuerpoHtml: e.cuerpoHtml, cuerpoTexto: e.cuerpoTexto };
}

const MENSAJES: Record<string, string> = {
  PLANTILLA_NO_ENCONTRADA: "Ese correo no existe en el sistema.",
  FORBIDDEN: "No tienes permiso para administrar las plantillas de correo."
};

interface ErrorHttp {
  status?: number;
  error?: { error?: { code?: string; message?: string } };
}

export function mensajeErrorPlantillas(err: unknown): string {
  const e = err as ErrorHttp | null;
  const code = e?.error?.error?.code;
  const msg = e?.error?.error?.message;
  if (e?.status === 0) return "No hay conexión con el servidor.";
  if (code && MENSAJES[code]) return MENSAJES[code];
  return msg ?? "Ocurrió un error inesperado. Inténtalo nuevamente.";
}
