// 2026-12-12: "inicio_actividades" reemplaza a "carpeta_tributaria". Los tipos,
// nombres de documentos y tipos de cuenta se leen de @cotizapp/domain por ruta
// (alias "@cotizapp/documentos-proveedor" y "@cotizapp/bancos" de tsconfig.json,
// el mismo mecanismo que "@cotizapp/reglas-cuenta"): ya no son copias.
import { CATALOGO_DOCUMENTOS_PROVEEDOR, type ProveedorDocumentoTipo } from "@cotizapp/documentos-proveedor";
import type { TipoCuentaBancaria } from "@cotizapp/bancos";

export { TIPOS_DOCUMENTO_PROVEEDOR } from "@cotizapp/documentos-proveedor";
export { ETIQUETA_TIPO_CUENTA } from "@cotizapp/bancos";
export type { TipoCuentaBancaria };
export type TipoDocumento = ProveedorDocumentoTipo;
export type EstadoProveedor = "en_revision" | "activa" | "suspendida";

export const NOMBRE_DOCUMENTO: Readonly<Record<TipoDocumento, string>> = {
  inicio_actividades: CATALOGO_DOCUMENTOS_PROVEEDOR.inicio_actividades.nombre,
  resolucion_sanitaria: CATALOGO_DOCUMENTOS_PROVEEDOR.resolucion_sanitaria.nombre,
  vigencia: CATALOGO_DOCUMENTOS_PROVEEDOR.vigencia.nombre
};
export type VigenciaDocumento = "al_dia" | "por_vencer" | "vencido";
export type RevisionEstado = "pendiente" | "aprobado" | "rechazado";

export interface ResumenDocumentos {
  total: number;
  pendientes: number;
  aprobados: number;
  rechazados: number;
}

export interface ProveedorListadoItem {
  id: string;
  razonSocial: string;
  nombreFantasia: string | null;
  rut: string;
  estado: EstadoProveedor;
  comisionPct: number | null;
  creadaEn: string;
  documentos: ResumenDocumentos;
}

export interface ProveedorListadoRespuesta {
  items: ProveedorListadoItem[];
  pagina: number;
  tamano: number;
  total: number;
  totalPaginas: number;
}

export interface FiltrosProveedores {
  estado?: EstadoProveedor | "";
  q?: string;
  pagina?: number;
  tamano?: number;
}

export interface DocumentoProveedor {
  id: string;
  proveedorId: string;
  tipo: TipoDocumento;
  url: string;
  venceEn: string | null;
  vigencia: VigenciaDocumento;
  revisionEstado: RevisionEstado;
  motivoRechazo: string | null;
  revisadoPor: { id: string; nombre: string } | null;
  revisadoEn: string | null;
}

export interface ProveedorFicha {
  id: string;
  razonSocial: string;
  nombreFantasia: string | null;
  rut: string;
  giro: string | null;
  emailContacto: string | null;
  telefono: string | null;
  estado: EstadoProveedor;
  comisionPct: number | null;
  banco: string | null;
  cuentaBancaria: string | null;
  /** 2026-12-12; opcional con un backend anterior. */
  tipoCuentaBancaria?: TipoCuentaBancaria | null;
  creadaEn: string;
  documentos: DocumentoProveedor[];
  requisitos: { documentosFaltantes: TipoDocumento[]; puedeAprobar: boolean };
}

export interface ResultadoEstado {
  id: string;
  estado: EstadoProveedor;
  comisionPct: number | null;
}
