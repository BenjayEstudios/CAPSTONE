import { HttpErrorResponse } from "@angular/common/http";
import {
  DocumentoProveedor, ETIQUETA_TIPO_CUENTA, EstadoProveedor, NOMBRE_DOCUMENTO, ProveedorFicha, ProveedorListadoItem,
  ResultadoEstado, TIPOS_DOCUMENTO_PROVEEDOR, TipoCuentaBancaria, TipoDocumento
} from "../../core/models/proveedores.models";

/** Nombre de cada documento exigido ("vigencia" es el Certificado de vigencia). */
export const ETIQUETA_DOC: Record<TipoDocumento, string> = { ...NOMBRE_DOCUMENTO };

export const etiquetaTipoCuenta = (t: TipoCuentaBancaria | null | undefined): string =>
  t ? (ETIQUETA_TIPO_CUENTA[t] ?? t) : "—";

export const ETIQUETA_ESTADO: Record<EstadoProveedor, string> = {
  en_revision: "En revisión",
  activa: "Activa",
  suspendida: "Suspendida"
};

export const etiquetaDoc = (t: string) => ETIQUETA_DOC[t as TipoDocumento] ?? t;

// comisionPct puede llegar como numero, string decimal o null.
export function normalizarComision(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export function formatearComision(v: number | null | undefined): string {
  return v === null || v === undefined ? "—" : `${v}%`;
}

export const normalizarItem = (i: ProveedorListadoItem): ProveedorListadoItem => ({
  ...i, comisionPct: normalizarComision(i.comisionPct)
});
/**
 * 2026-12-12: el backend migra "carpeta_tributaria" a "inicio_actividades";
 * por si llega una fila vieja (backend anterior), se lee como el tipo nuevo.
 */
const tipoDocumento = (t: string): TipoDocumento => (t === "carpeta_tributaria" ? "inicio_actividades" : (t as TipoDocumento));

export const normalizarFicha = (f: ProveedorFicha): ProveedorFicha => ({
  ...f,
  comisionPct: normalizarComision(f.comisionPct),
  documentos: (f.documentos ?? []).map((d) => ({ ...d, tipo: tipoDocumento(d.tipo) })),
  requisitos: f.requisitos
    ? { ...f.requisitos, documentosFaltantes: (f.requisitos.documentosFaltantes ?? []).map(tipoDocumento) }
    : f.requisitos
});
export const normalizarResultado = (r: ResultadoEstado): ResultadoEstado => ({
  ...r, comisionPct: normalizarComision(r.comisionPct)
});

export interface AccionesPermitidas {
  aprobar: boolean;
  rechazar: boolean;
  suspender: boolean;
}

// Acciones del proveedor segun estado (suspendida solo puede volver a aprobarse).
export function accionesPermitidas(estado: EstadoProveedor): AccionesPermitidas {
  return {
    aprobar: estado !== "activa",
    rechazar: estado === "en_revision",
    suspender: estado === "en_revision" || estado === "activa"
  };
}

// Valida comision opcional: "" => null (sin comision).
export function validarComision(texto: string): { valor: number | null; error: string | null } {
  const t = texto.trim();
  if (!t) return { valor: null, error: null };
  const n = Number(t.replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > 100) return { valor: null, error: "La comisión debe ser un número entre 0 y 100." };
  return { valor: n, error: null };
}

export function validarMotivo(texto: string): string | null {
  const t = texto.trim();
  if (t.length < 1) return "El motivo es obligatorio.";
  if (t.length > 240) return "El motivo no puede superar los 240 caracteres.";
  return null;
}

const MENSAJES: Record<string, string> = {
  TRANSICION_INVALIDA: "Esa acción no es válida para el estado actual del proveedor.",
  PROVEEDOR_NO_ENCONTRADO: "El proveedor no existe o fue eliminado.",
  DOCUMENTO_NO_ENCONTRADO: "El documento no existe o no pertenece a este proveedor.",
  VALIDACION: "Los datos enviados no son válidos. Revisa los campos."
};

export function mensajeErrorProveedor(err: unknown): string {
  const e = err as HttpErrorResponse;
  const status = e?.status;
  const code = e?.error?.error?.code as string | undefined;
  const msg = e?.error?.error?.message as string | undefined;
  if (status === 403) return "No tienes permiso para realizar esta acción.";
  if (code === "REQUISITOS_INCOMPLETOS") {
    return `No se puede aprobar: requisitos incompletos${msg ? ` (${msg})` : ""}.`;
  }
  if (code && MENSAJES[code]) return code === "VALIDACION" && msg ? `${MENSAJES[code]} ${msg}` : MENSAJES[code];
  if (status === 0) return "No hay conexión con el servidor.";
  return msg ?? "Ocurrió un error inesperado. Inténtalo nuevamente.";
}

// ---- KAN-259 / 2026-12-12: checklist de documentos y que falta para aprobar

export type EstadoRevisionDoc = "aprobado" | "rechazado" | "pendiente" | "sin_subir";

export const ETIQUETA_REVISION_DOC: Record<EstadoRevisionDoc, string> = {
  aprobado: "Aprobado",
  rechazado: "Rechazado",
  pendiente: "Pendiente de revisión",
  sin_subir: "Sin subir"
};

/** Una tarjeta del checklist: el documento vigente de un tipo y sus versiones anteriores. */
export interface TarjetaDocumento {
  tipo: TipoDocumento;
  nombre: string;
  estado: EstadoRevisionDoc;
  actual: DocumentoProveedor | null;
  /** De la mas nueva a la mas vieja. */
  anteriores: DocumentoProveedor[];
}

export interface FaltanteAprobacion {
  tipo: TipoDocumento;
  etiqueta: string;
  /** "sin subir", "pendiente de revisión", "rechazado" o "vencido". */
  motivo: string;
}

/** El documento vigente de cada tipo: el de id mayor (los anteriores son versiones previas). */
export function documentosVigentes(docs: DocumentoProveedor[]): Map<TipoDocumento, DocumentoProveedor> {
  const vigentes = new Map<TipoDocumento, DocumentoProveedor>();
  for (const d of docs) {
    const actual = vigentes.get(d.tipo);
    if (!actual || Number(d.id) > Number(actual.id)) vigentes.set(d.tipo, d);
  }
  return vigentes;
}

/** Los tres documentos exigidos, siempre en el mismo orden, aunque falte alguno. */
export function tarjetasDocumentos(docs: DocumentoProveedor[]): TarjetaDocumento[] {
  const vigentes = documentosVigentes(docs);
  return TIPOS_DOCUMENTO_PROVEEDOR.map((tipo) => {
    const actual = vigentes.get(tipo) ?? null;
    const anteriores = docs.filter((d) => d.tipo === tipo && d !== actual).sort((a, b) => Number(b.id) - Number(a.id));
    return { tipo, nombre: etiquetaDoc(tipo), estado: actual ? actual.revisionEstado : "sin_subir", actual, anteriores };
  });
}

/**
 * Por que no se puede aprobar todavia: los tipos que el backend marca en
 * requisitos.documentosFaltantes (o, si no viene, los exigidos sin aprobar),
 * con el motivo segun el documento vigente de ese tipo. Vacio = se puede aprobar.
 */
export function faltantesParaAprobar(f: Pick<ProveedorFicha, "documentos" | "requisitos">): FaltanteAprobacion[] {
  const vigentes = documentosVigentes(f.documentos);
  const tipos = f.requisitos?.documentosFaltantes ?? TIPOS_DOCUMENTO_PROVEEDOR.filter((t) => vigentes.get(t)?.revisionEstado !== "aprobado");
  return tipos.map((tipo) => {
    const d = vigentes.get(tipo);
    const motivo = !d
      ? "sin subir"
      : d.revisionEstado === "rechazado"
        ? "rechazado"
        : d.revisionEstado === "pendiente"
          ? "pendiente de revisión"
          : d.vigencia === "vencido"
            ? "vencido"
            : "por revisar";
    return { tipo, etiqueta: etiquetaDoc(tipo), motivo };
  });
}

/** "Inicio de actividades (rechazado), Certificado de vigencia (pendiente de revisión)". */
export function textoFaltantes(faltantes: FaltanteAprobacion[]): string {
  return faltantes.map((x) => `${x.etiqueta} (${x.motivo})`).join(", ");
}

/**
 * Codigo de error del backend de una respuesta pedida como blob: el cuerpo
 * del error tambien llega como Blob y hay que leerlo.
 */
export async function codigoDeErrorBlob(err: unknown): Promise<string | undefined> {
  if (!(err instanceof HttpErrorResponse)) return undefined;
  try {
    const cuerpo: unknown = err.error instanceof Blob ? JSON.parse(await err.error.text()) : err.error;
    return (cuerpo as { error?: { code?: string } } | null)?.error?.code;
  } catch {
    return undefined;
  }
}

/** Por que no se pudo abrir el archivo (GET /proveedores/:id/documentos/:documentoId/archivo). */
export function mensajeErrorArchivo(status: number | undefined, code: string | undefined): string {
  if (code === "ARCHIVO_NO_DISPONIBLE") return "Este documento no tiene archivo (dato de ejemplo).";
  if (code === "DOCUMENTO_NO_ENCONTRADO") return MENSAJES["DOCUMENTO_NO_ENCONTRADO"];
  if (status === 403) return "No tienes permiso para ver los documentos de proveedores.";
  if (status === 0) return "No hay conexión con el servidor.";
  return "No se pudo abrir el documento. Inténtalo nuevamente.";
}
