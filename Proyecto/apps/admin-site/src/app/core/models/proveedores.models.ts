export type EstadoProveedor = "en_revision" | "activa" | "suspendida";
/**
 * 2026-12-12: "inicio_actividades" reemplaza a "carpeta_tributaria".
 * Copia de ProveedorDocumentoTipo / TIPOS_DOCUMENTO_PROVEEDOR de @cotizapp/domain
 * (packages/domain/src/entities/proveedor-documento.entity.ts); mantener alineado.
 * El admin-site no importa @cotizapp/domain: el build de nginx compila las apps
 * sin compilar los paquetes.
 */
export type TipoDocumento = "inicio_actividades" | "resolucion_sanitaria" | "vigencia";
export const TIPOS_DOCUMENTO_PROVEEDOR: readonly TipoDocumento[] = ["inicio_actividades", "resolucion_sanitaria", "vigencia"];

/** Nombres de CATALOGO_DOCUMENTOS_PROVEEDOR de @cotizapp/domain; mantener alineado. */
export const NOMBRE_DOCUMENTO: Readonly<Record<TipoDocumento, string>> = {
  inicio_actividades: "Inicio de actividades",
  resolucion_sanitaria: "Resolución sanitaria",
  vigencia: "Certificado de vigencia"
};

/**
 * Copia de TIPOS_CUENTA_BANCARIA y ETIQUETA_TIPO_CUENTA de @cotizapp/domain
 * (packages/domain/src/entities/banco.entity.ts); mantener alineado.
 */
export type TipoCuentaBancaria = "corriente" | "vista" | "ahorro" | "rut";
export const ETIQUETA_TIPO_CUENTA: Readonly<Record<TipoCuentaBancaria, string>> = {
  corriente: "Cuenta corriente",
  vista: "Cuenta vista",
  ahorro: "Cuenta de ahorro",
  rut: "CuentaRUT"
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
