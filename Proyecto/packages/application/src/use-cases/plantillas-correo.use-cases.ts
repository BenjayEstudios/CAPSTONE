import {
  actualizarPlantillaCorreoSchema,
  borradorPlantillaCorreoSchema,
  CATALOGO_PLANTILLAS_CORREO,
  plantillaCorreoPorDefecto,
  pruebaPlantillaCorreoSchema,
  type BloqueCorreo,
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
import { bloquesDeEjemplo } from "./correo-bloques.js";
import { escaparHtml, estilizarCuerpo, marcoCorreoHtml, pieTextoCorreo, type MarcaCorreo } from "./correo-diseno.js";

// Plantillas de correo administrables (KAN-234) y su diseno (2026-12-11).
//
// - Render: {{variable}} se reemplaza por su valor; en el HTML el valor va
//   escapado (un nombre con "<" no inyecta marcado). Una variable sin valor
//   queda vacia. Los bloques del sistema ({{detalle_compra}}, botones...) van
//   tal cual en el HTML (los arma correo-bloques.ts, con sus valores ya
//   escapados), con su version de texto en el texto plano y vacios en el asunto.
// - El cuerpo editable es HTML parcial: componerCorreo le pone estilos en
//   linea a las etiquetas simples y lo envuelve en el marco de Cotizapp
//   (correo-diseno.ts: preheader, encabezado con logo, pie). Al texto plano
//   le agrega el pie.
// - conPlantillasCorreo envuelve el ServicioCorreo real: si el correo trae
//   `plantilla`, usa la fila ACTIVA de plantilla_correo con esa clave; si no
//   existe, esta inactiva o la base falla, el contenido por defecto del
//   catalogo, con el mismo diseno. Si el render fallara, sale el texto de
//   correos.ts. Un correo nunca deja de salir por la plantilla.
// - Casos de uso del admin: listar, ver, guardar, restaurar, vista previa y
//   correo de prueba (los dos ultimos con el correo completo, con diseno).
//   Guardar y restaurar escriben auditoria_log en la misma transaccion; la
//   prueba deja su propia fila (entidad correo_prueba).

const VARIABLE = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

type Modo = "html" | "texto" | "asunto";

function rellenar(plantilla: string, variables: Record<string, string>, modo: Modo, bloques: Record<string, BloqueCorreo> = {}): string {
  return plantilla.replace(VARIABLE, (_m, nombre: string) => {
    if (Object.prototype.hasOwnProperty.call(bloques, nombre)) {
      const b = bloques[nombre] as BloqueCorreo;
      return modo === "html" ? b.html : modo === "texto" ? b.texto : "";
    }
    const v = Object.prototype.hasOwnProperty.call(variables, nombre) ? (variables[nombre] ?? "") : "";
    return modo === "html" ? escaparHtml(v) : v;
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
    .replace(/<\/(p|div|h[1-6]|li|tr|table|blockquote)>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (e) => ENTIDADES[e] ?? e)
    .split("\n")
    .map((l) => l.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Lineas en blanco de mas (un bloque vacio deja su linea). */
const compactar = (texto: string) => texto.replace(/\n[ \t]*(\n[ \t]*){2,}/g, "\n\n").trim();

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

/**
 * Asunto, cuerpo HTML PARCIAL (sin marco ni estilos) y texto de una plantilla
 * con sus variables y bloques.
 */
export function renderizarPlantillaCorreo(
  p: ContenidoPlantilla,
  variables: Record<string, string>,
  bloques: Record<string, BloqueCorreo> = {}
): CorreoRenderizado {
  const html = rellenar(p.cuerpoHtml, variables, "html", bloques);
  let texto: string;
  if (p.cuerpoTexto) {
    texto = compactar(rellenar(p.cuerpoTexto, variables, "texto", bloques));
  } else {
    // Derivado del HTML: los bloques se cambian por su texto (no por su tabla).
    const marcas = Object.fromEntries(Object.keys(bloques).map((n, i) => [n, { html: `<p>[[bloque-${i}]]</p>`, texto: "" }]));
    texto = htmlATexto(rellenar(p.cuerpoHtml, variables, "html", marcas));
    Object.keys(bloques).forEach((n, i) => {
      texto = texto.split(`[[bloque-${i}]]`).join((bloques[n] as BloqueCorreo).texto);
    });
    texto = compactar(texto);
  }
  return {
    // Una sola linea: un salto en el asunto seria una cabecera nueva.
    asunto: rellenar(p.asunto, variables, "asunto", bloques).replace(/[\r\n]+/g, " ").replace(/\s{2,}/g, " ").trim(),
    html,
    texto
  };
}

/** Lo que el marco necesita de la definicion del correo (catalogo). */
export type DefinicionCorreo = Pick<PlantillaCorreoPorDefecto, "preheader" | "motivo">;

/**
 * Correo completo con el diseno de Cotizapp: asunto, documento HTML (marco +
 * cuerpo con estilos en linea) y texto plano con el pie.
 */
export function componerCorreo(a: {
  contenido: ContenidoPlantilla;
  definicion: DefinicionCorreo;
  variables: Record<string, string>;
  bloques?: Record<string, BloqueCorreo>;
  marca: MarcaCorreo;
}): CorreoRenderizado {
  const r = renderizarPlantillaCorreo(a.contenido, a.variables, a.bloques);
  const motivo = rellenar(a.definicion.motivo, a.variables, "asunto").trim();
  return {
    asunto: r.asunto,
    html: marcoCorreoHtml({
      asunto: r.asunto,
      preheader: rellenar(a.definicion.preheader, a.variables, "asunto"),
      motivo,
      cuerpoHtml: estilizarCuerpo(r.html),
      marca: a.marca
    }),
    texto: r.texto + pieTextoCorreo(a.marca, motivo)
  };
}

const ejemplos = (variables: VariablePlantillaCorreo[]) =>
  Object.fromEntries(variables.filter((v) => !v.bloque).map((v) => [v.nombre, v.ejemplo]));

function desconocidas(p: ContenidoPlantilla, variables: VariablePlantillaCorreo[]): string[] {
  const validas = new Set(variables.map((v) => v.nombre));
  return variablesUsadas(`${p.asunto}\n${p.cuerpoHtml}\n${p.cuerpoTexto ?? ""}`).filter((n) => !validas.has(n));
}

// ---------------------------------------------------------------------------
// Envio con plantillas

export function conPlantillasCorreo(deps: {
  servicioCorreo: ServicioCorreo;
  plantillaCorreoRepository: Pick<PlantillaCorreoRepository, "buscarPorClave">;
  marca: MarcaCorreo;
  log?: (mensaje: string, error?: unknown) => void;
}): ServicioCorreo {
  return {
    async enviar(correo: CorreoSaliente): Promise<void> {
      const { plantilla, ...respaldo } = correo;
      let final: CorreoSaliente = respaldo;
      if (plantilla) {
        const defecto = plantillaCorreoPorDefecto(plantilla.clave);
        let contenido: ContenidoPlantilla | null = defecto ?? null;
        try {
          const p = await deps.plantillaCorreoRepository.buscarPorClave(plantilla.clave);
          if (p?.activa) contenido = p;
        } catch (err) {
          deps.log?.(`No se pudo leer la plantilla de correo "${plantilla.clave}"; se usa el contenido por defecto`, err);
        }
        if (contenido) {
          try {
            const r = componerCorreo({
              contenido,
              definicion: defecto ?? { preheader: "", motivo: "" },
              variables: plantilla.variables,
              bloques: plantilla.bloques,
              marca: deps.marca
            });
            final = { para: correo.para, asunto: r.asunto || respaldo.asunto, texto: r.texto, html: r.html };
            if (respaldo.adjuntos?.length) final.adjuntos = respaldo.adjuntos;
          } catch (err) {
            deps.log?.(`No se pudo armar el correo "${plantilla.clave}"; se envia el texto del codigo`, err);
          }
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

async function renderizarBorrador(
  deps: DepsPlantillas & { marca: MarcaCorreo },
  clave: string,
  borrador: { asunto?: string; cuerpoHtml?: string; cuerpoTexto?: string | null }
) {
  const d = porDefecto(clave);
  const v = vista(d, await deps.plantillaCorreoRepository.buscarPorClave(clave));
  const contenido: ContenidoPlantilla = {
    asunto: borrador.asunto ?? v.asunto,
    cuerpoHtml: borrador.cuerpoHtml ?? v.cuerpoHtml,
    cuerpoTexto: borrador.cuerpoTexto === undefined ? v.cuerpoTexto : borrador.cuerpoTexto?.trim() ? borrador.cuerpoTexto : null
  };
  return {
    vista: v,
    correo: componerCorreo({ contenido, definicion: d, variables: ejemplos(d.variables), bloques: bloquesDeEjemplo(clave), marca: deps.marca }),
    variablesDesconocidas: desconocidas(contenido, d.variables)
  };
}

/**
 * Vista previa con los datos de ejemplo de cada variable y bloque: el correo
 * completo, con el diseno (lo mismo que se envia). No guarda nada.
 */
export function vistaPreviaPlantillaCorreo(deps: DepsPlantillas & { marca: MarcaCorreo }) {
  return async (clave: string, input: unknown) => {
    const r = await renderizarBorrador(deps, clave, validar(borradorPlantillaCorreoSchema, input ?? {}));
    return { ...r.correo, variablesDesconocidas: r.variablesDesconocidas };
  };
}

/**
 * Envia la plantilla (o el borrador que se esta editando) con los datos de
 * ejemplo a una o varias direcciones (hasta 5, `para` como string separado
 * por coma o como lista), para probar el SMTP y ver el correo real. El asunto
 * lleva "[Prueba]". Es UN envio con todos los destinatarios en "Para", por el
 * mismo ServicioCorreo que el resto: respeta MAIL_REDIRIGIR_A a proposito (en
 * QA la prueba nunca sale del equipo; el asunto dice a quienes iba) y lleva
 * el mismo diseno que un correo real. La respuesta y la auditoria traen
 * `para` (los correos unidos por ", ", como antes con uno) y `destinatarios`.
 */
export function enviarPruebaPlantillaCorreo(deps: DepsPlantillas & { servicioCorreo: ServicioCorreo; marca: MarcaCorreo }) {
  return async (clave: string, input: unknown, usuarioId: number) => {
    const dto = validar(pruebaPlantillaCorreoSchema, input);
    const { vista: v, correo } = await renderizarBorrador(deps, clave, dto);
    const destinatarios = dto.para;
    const para = destinatarios.join(", ");
    const saliente: CorreoSaliente = { para, asunto: `[Prueba] ${correo.asunto}`, texto: correo.texto, html: correo.html };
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
      datosDespues: { clave, para, destinatarios, asunto: saliente.asunto, enviado: error === null, ...(error ? { error } : {}) }
    });
    if (error) throw new ErrorAplicacion(502, "CORREO_NO_ENVIADO", `No se pudo enviar el correo de prueba: ${error}`);
    return { enviado: true, para, destinatarios, asunto: saliente.asunto };
  };
}
