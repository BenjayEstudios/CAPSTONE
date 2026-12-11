import {
  actualizarPlantillaCorreoSchema,
  borradorPlantillaCorreoSchema,
  CATALOGO_PLANTILLAS_CORREO,
  plantillaCorreoPorDefecto,
  pruebaPlantillaCorreoSchema,
  type CorreoSaliente,
  type DatosPlantillaCorreo,
  type PlantillaCorreo,
  type PlantillaCorreoPorDefecto,
  type PlantillaCorreoRepository,
  type ServicioCorreo,
  type VariablePlantillaCorreo
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { validar } from "../validacion.js";

// Plantillas de correo administrables (KAN-234).
//
// - Render: {{variable}} se reemplaza por su valor; en el HTML el valor va
//   escapado (un nombre con "<" no inyecta marcado). Una variable sin valor
//   queda vacia.
// - conPlantillasCorreo envuelve el ServicioCorreo real: si el correo trae
//   `plantilla` y hay una fila ACTIVA con esa clave, usa su asunto y cuerpos;
//   si no existe, esta inactiva o la base falla, envia el texto del codigo
//   (correos.ts). Un correo nunca deja de salir por la plantilla.
// - Casos de uso del admin: listar, ver, guardar, restaurar, vista previa y
//   correo de prueba. Guardar y restaurar escriben auditoria_log en la misma
//   transaccion; la prueba deja su propia fila (entidad correo_prueba).

const VARIABLE = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

export function escaparHtml(valor: string): string {
  return valor
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function rellenar(plantilla: string, variables: Record<string, string>, escapar: boolean): string {
  return plantilla.replace(VARIABLE, (_m, nombre: string) => {
    const v = Object.prototype.hasOwnProperty.call(variables, nombre) ? (variables[nombre] ?? "") : "";
    return escapar ? escaparHtml(v) : v;
  });
}

/** Nombres de variable usados en un texto, sin repetir y en orden de aparicion. */
export function variablesUsadas(texto: string): string[] {
  return [...new Set([...texto.matchAll(VARIABLE)].map((m) => m[1] as string))];
}

const ENTIDADES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };

/** Texto plano a partir del HTML (para el texto alternativo cuando no se define uno). */
export function htmlATexto(html: string): string {
  return html
    .replace(/<a\s[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, href: string, texto: string) => {
      const t = texto.replace(/<[^>]+>/g, "").trim();
      return !t || t === href ? href : `${t} (${href})`;
    })
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<\/(p|div|h[1-6]|li|tr|table)>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (e) => ENTIDADES[e] ?? e)
    .split("\n")
    .map((l) => l.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export interface ContenidoPlantilla {
  asunto: string;
  cuerpoHtml: string;
  cuerpoTexto: string | null;
}

export interface CorreoRenderizado {
  asunto: string;
  html: string;
  texto: string;
}

/** Arma asunto, HTML y texto de una plantilla con sus variables. */
export function renderizarPlantillaCorreo(p: ContenidoPlantilla, variables: Record<string, string>): CorreoRenderizado {
  const html = rellenar(p.cuerpoHtml, variables, true);
  return {
    // Una sola linea: un salto en el asunto seria una cabecera nueva.
    asunto: rellenar(p.asunto, variables, false).replace(/[\r\n]+/g, " ").trim(),
    html,
    texto: p.cuerpoTexto ? rellenar(p.cuerpoTexto, variables, false) : htmlATexto(html)
  };
}

const ejemplos = (variables: VariablePlantillaCorreo[]) => Object.fromEntries(variables.map((v) => [v.nombre, v.ejemplo]));

function desconocidas(p: ContenidoPlantilla, variables: VariablePlantillaCorreo[]): string[] {
  const validas = new Set(variables.map((v) => v.nombre));
  return variablesUsadas(`${p.asunto}\n${p.cuerpoHtml}\n${p.cuerpoTexto ?? ""}`).filter((n) => !validas.has(n));
}

// ---------------------------------------------------------------------------
// Envio con plantillas

export function conPlantillasCorreo(deps: {
  servicioCorreo: ServicioCorreo;
  plantillaCorreoRepository: Pick<PlantillaCorreoRepository, "buscarPorClave">;
  log?: (mensaje: string, error?: unknown) => void;
}): ServicioCorreo {
  return {
    async enviar(correo: CorreoSaliente): Promise<void> {
      const { plantilla, ...respaldo } = correo;
      let final: CorreoSaliente = respaldo;
      if (plantilla) {
        try {
          const p = await deps.plantillaCorreoRepository.buscarPorClave(plantilla.clave);
          if (p?.activa) {
            const r = renderizarPlantillaCorreo(p, plantilla.variables);
            final = { para: correo.para, asunto: r.asunto || respaldo.asunto, texto: r.texto, html: r.html };
          }
        } catch (err) {
          deps.log?.(`No se pudo leer la plantilla de correo "${plantilla.clave}"; se usa el texto del codigo`, err);
        }
      }
      await deps.servicioCorreo.enviar(final);
    }
  };
}

// ---------------------------------------------------------------------------
// Casos de uso del admin

interface DepsPlantillas {
  plantillaCorreoRepository: PlantillaCorreoRepository;
}

export interface PlantillaCorreoVista {
  id: number | null;
  clave: string;
  nombre: string;
  descripcion: string;
  asunto: string;
  cuerpoHtml: string;
  cuerpoTexto: string | null;
  activa: boolean;
  variables: VariablePlantillaCorreo[];
  /** false = la fila aun no existe y se muestra el contenido por defecto. */
  guardada: boolean;
  /** El contenido difiere del original (el que restaura "Restaurar"). */
  modificada: boolean;
  actualizadoPor: { id: number; nombre: string | null } | null;
  actualizadoEn: Date | null;
}

function porDefecto(clave: string): PlantillaCorreoPorDefecto {
  const d = plantillaCorreoPorDefecto(clave);
  if (!d) throw new ErrorAplicacion(404, "PLANTILLA_NO_ENCONTRADA", `No existe un correo del sistema con clave ${clave}`);
  return d;
}

function vista(d: PlantillaCorreoPorDefecto, fila: PlantillaCorreo | null): PlantillaCorreoVista {
  const asunto = fila?.asunto ?? d.asunto;
  const cuerpoHtml = fila?.cuerpoHtml ?? d.cuerpoHtml;
  const cuerpoTexto = fila ? fila.cuerpoTexto : d.cuerpoTexto;
  return {
    id: fila?.id ?? null,
    clave: d.clave,
    // Nombre, descripcion y variables salen del codigo: son las que el evento entrega.
    nombre: d.nombre,
    descripcion: d.descripcion,
    asunto,
    cuerpoHtml,
    cuerpoTexto,
    activa: fila?.activa ?? true,
    variables: d.variables,
    guardada: fila !== null,
    modificada: asunto !== d.asunto || cuerpoHtml !== d.cuerpoHtml || (cuerpoTexto ?? "") !== d.cuerpoTexto,
    actualizadoPor: fila?.actualizadoPor ? { id: fila.actualizadoPor, nombre: fila.actualizadoPorNombre } : null,
    actualizadoEn: fila?.actualizadoEn ?? null
  };
}

export function listarPlantillasCorreo(deps: DepsPlantillas) {
  return async (): Promise<{ plantillas: PlantillaCorreoVista[] }> => {
    const filas = new Map((await deps.plantillaCorreoRepository.listar()).map((f) => [f.clave, f]));
    return { plantillas: CATALOGO_PLANTILLAS_CORREO.map((d) => vista(d, filas.get(d.clave) ?? null)) };
  };
}

export function obtenerPlantillaCorreo(deps: DepsPlantillas) {
  return async (clave: string): Promise<PlantillaCorreoVista> => {
    const d = porDefecto(clave);
    return vista(d, await deps.plantillaCorreoRepository.buscarPorClave(clave));
  };
}

async function guardarConAuditoria(
  deps: DepsPlantillas,
  d: PlantillaCorreoPorDefecto,
  actual: PlantillaCorreo | null,
  nuevo: ContenidoPlantilla & { activa: boolean },
  usuarioId: number
): Promise<{ plantilla: PlantillaCorreoVista; cambiado: boolean }> {
  const antes = vista(d, actual);
  const campos = ["asunto", "cuerpoHtml", "cuerpoTexto", "activa"] as const;
  const cambios = campos.filter((c) => (antes[c] ?? null) !== (nuevo[c] ?? null));
  if (actual && cambios.length === 0) return { plantilla: antes, cambiado: false };

  const datos: DatosPlantillaCorreo = {
    clave: d.clave,
    nombre: d.nombre,
    descripcion: d.descripcion,
    asunto: nuevo.asunto,
    cuerpoHtml: nuevo.cuerpoHtml,
    cuerpoTexto: nuevo.cuerpoTexto,
    activa: nuevo.activa,
    variables: d.variables
  };
  const guardada = await deps.plantillaCorreoRepository.guardar(datos, usuarioId, {
    usuarioId,
    entidad: "plantilla_correo",
    accion: actual ? "editar" : "crear",
    datosAntes: actual ? Object.fromEntries(cambios.map((c) => [c, antes[c]])) : null,
    datosDespues: { clave: d.clave, ...Object.fromEntries(cambios.map((c) => [c, nuevo[c]])) }
  });
  return { plantilla: vista(d, guardada), cambiado: true };
}

export function actualizarPlantillaCorreo(deps: DepsPlantillas) {
  return async (clave: string, input: unknown, usuarioId: number) => {
    const d = porDefecto(clave);
    const dto = validar(actualizarPlantillaCorreoSchema, input);
    const malas = desconocidas(dto, d.variables);
    if (malas.length > 0) {
      throw new ErrorAplicacion(
        400,
        "VARIABLE_DESCONOCIDA",
        `Este correo no entrega ${malas.map((m) => `{{${m}}}`).join(", ")}. Variables disponibles: ${d.variables.map((v) => v.nombre).join(", ")}`,
        { variables: malas }
      );
    }
    const actual = await deps.plantillaCorreoRepository.buscarPorClave(clave);
    return guardarConAuditoria(
      deps,
      d,
      actual,
      { asunto: dto.asunto, cuerpoHtml: dto.cuerpoHtml, cuerpoTexto: dto.cuerpoTexto, activa: dto.activa ?? actual?.activa ?? true },
      usuarioId
    );
  };
}

/** Vuelve asunto y cuerpos al contenido original; mantiene si esta activa o no. */
export function restaurarPlantillaCorreo(deps: DepsPlantillas) {
  return async (clave: string, usuarioId: number) => {
    const d = porDefecto(clave);
    const actual = await deps.plantillaCorreoRepository.buscarPorClave(clave);
    return guardarConAuditoria(
      deps,
      d,
      actual,
      { asunto: d.asunto, cuerpoHtml: d.cuerpoHtml, cuerpoTexto: d.cuerpoTexto, activa: actual?.activa ?? true },
      usuarioId
    );
  };
}

async function renderizarBorrador(deps: DepsPlantillas, clave: string, borrador: { asunto?: string; cuerpoHtml?: string; cuerpoTexto?: string | null }) {
  const d = porDefecto(clave);
  const v = vista(d, await deps.plantillaCorreoRepository.buscarPorClave(clave));
  const contenido: ContenidoPlantilla = {
    asunto: borrador.asunto ?? v.asunto,
    cuerpoHtml: borrador.cuerpoHtml ?? v.cuerpoHtml,
    cuerpoTexto: borrador.cuerpoTexto === undefined ? v.cuerpoTexto : borrador.cuerpoTexto?.trim() ? borrador.cuerpoTexto : null
  };
  return {
    vista: v,
    correo: renderizarPlantillaCorreo(contenido, ejemplos(d.variables)),
    variablesDesconocidas: desconocidas(contenido, d.variables)
  };
}

/** Vista previa con los datos de ejemplo de cada variable. No guarda nada. */
export function vistaPreviaPlantillaCorreo(deps: DepsPlantillas) {
  return async (clave: string, input: unknown) => {
    const r = await renderizarBorrador(deps, clave, validar(borradorPlantillaCorreoSchema, input ?? {}));
    return { ...r.correo, variablesDesconocidas: r.variablesDesconocidas };
  };
}

/**
 * Envia la plantilla (o el borrador que se esta editando) con los datos de
 * ejemplo a una direccion, para probar el SMTP y ver el correo real. El asunto
 * lleva "[Prueba]". Sale por el mismo ServicioCorreo que el resto (respeta
 * MAIL_REDIRIGIR_A).
 */
export function enviarPruebaPlantillaCorreo(deps: DepsPlantillas & { servicioCorreo: ServicioCorreo }) {
  return async (clave: string, input: unknown, usuarioId: number) => {
    const dto = validar(pruebaPlantillaCorreoSchema, input);
    const { vista: v, correo } = await renderizarBorrador(deps, clave, dto);
    const saliente: CorreoSaliente = { para: dto.para, asunto: `[Prueba] ${correo.asunto}`, texto: correo.texto, html: correo.html };
    let error: string | null = null;
    try {
      await deps.servicioCorreo.enviar(saliente);
    } catch (err) {
      error = (err instanceof Error ? err.message : String(err)).slice(0, 300);
    }
    await deps.plantillaCorreoRepository.registrarAuditoria({
      usuarioId,
      entidad: "correo_prueba",
      entidadId: v.id ?? 0,
      accion: "crear",
      datosAntes: null,
      datosDespues: { clave, para: dto.para, asunto: saliente.asunto, enviado: error === null, ...(error ? { error } : {}) }
    });
    if (error) throw new ErrorAplicacion(502, "CORREO_NO_ENVIADO", `No se pudo enviar el correo de prueba: ${error}`);
    return { enviado: true, para: dto.para, asunto: saliente.asunto };
  };
}
