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

/** Hasta cuantos destinatarios acepta el correo de prueba (el backend aplica el mismo limite). */
export const MAXIMO_DESTINATARIOS_PRUEBA = 5;
const FORMA_CORREO = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

/**
 * Lee los destinatarios del correo de prueba: separados por coma (o punto y
 * coma), sin espacios ni repetidos (sin distinguir mayusculas). Devuelve el
 * primer problema en `error` para mostrarlo antes de llamar al backend, que
 * valida lo mismo.
 */
export function leerDestinatarios(texto: string): { correos: string[]; error: string | null } {
  const vistos = new Set<string>();
  const correos = texto
    .split(/[,;]/)
    .map((c) => c.trim())
    .filter((c) => {
      const k = c.toLowerCase();
      if (!c || vistos.has(k)) return false;
      vistos.add(k);
      return true;
    });
  if (correos.length === 0) return { correos, error: "Escribe al menos un correo." };
  const invalidos = correos.filter((c) => !FORMA_CORREO.test(c));
  if (invalidos.length > 0) {
    return { correos, error: `${invalidos.length > 1 ? "Correos inválidos" : "Correo inválido"}: ${invalidos.join(", ")}` };
  }
  if (correos.length > MAXIMO_DESTINATARIOS_PRUEBA) {
    return { correos, error: `Máximo ${MAXIMO_DESTINATARIOS_PRUEBA} correos distintos (escribiste ${correos.length}).` };
  }
  return { correos, error: null };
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

// Filtro de la lista de correos (2026-12-12).
export type FiltroEstadoPlantilla = "" | "activa" | "inactiva" | "editada";

const sinTildes = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function filtrarPlantillas<T extends { nombre: string; descripcion: string; clave: string; activa: boolean; modificada: boolean }>(
  lista: readonly T[],
  texto: string,
  estado: FiltroEstadoPlantilla
): T[] {
  const q = sinTildes(texto.trim());
  return lista.filter((p) => {
    if (q && !sinTildes(`${p.nombre} ${p.descripcion} ${p.clave}`).includes(q)) return false;
    if (estado === "activa") return p.activa;
    if (estado === "inactiva") return !p.activa;
    if (estado === "editada") return p.modificada;
    return true;
  });
}
