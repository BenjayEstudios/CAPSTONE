// El ecommerce y el admin-site importan ESTE archivo por ruta (alias
// "@cotizapp/documentos-proveedor" de su tsconfig, integracion del 12-12):
// no debe importar nada.
// 2026-12-12: "inicio_actividades" (Inicio de actividades del SII) reemplaza a
// "carpeta_tributaria". La migracion pasa las filas existentes de un tipo al
// otro conservando su revision (docs/decisiones/DECISIONES-CERRADAS.md).
export type ProveedorDocumentoTipo = "inicio_actividades" | "resolucion_sanitaria" | "vigencia";
// Vigencia del documento (no su revision).
export type ProveedorDocumentoVigencia = "al_dia" | "por_vencer" | "vencido";
// Revision manual del admin.
export type ProveedorDocumentoRevision = "pendiente" | "aprobado" | "rechazado";

export const TIPOS_DOCUMENTO_PROVEEDOR = ["inicio_actividades", "resolucion_sanitaria", "vigencia"] as const;

export const TIPOS_DOCUMENTO_REQUERIDOS: readonly ProveedorDocumentoTipo[] = TIPOS_DOCUMENTO_PROVEEDOR;

/** Lo que el proveedor necesita saber de cada documento: que es y donde se obtiene. */
export interface DefinicionDocumentoProveedor {
  tipo: ProveedorDocumentoTipo;
  nombre: string;
  /** Que es, en una frase. */
  descripcion: string;
  /** Donde se obtiene. */
  dondeObtener: string;
  /** La resolucion sanitaria y el certificado de vigencia vencen; el inicio de actividades no. */
  requiereVencimiento: boolean;
}

/**
 * Catalogo unico de los documentos exigidos al proveedor (backend, web y
 * mobile leen los textos de aca o de GET /proveedor/documentos).
 */
export const CATALOGO_DOCUMENTOS_PROVEEDOR: Readonly<Record<ProveedorDocumentoTipo, DefinicionDocumentoProveedor>> = {
  inicio_actividades: {
    tipo: "inicio_actividades",
    nombre: "Inicio de actividades",
    descripcion:
      "Comprobante del SII de que la empresa declaró el inicio de sus actividades comerciales, con su RUT, razón social, giro y fecha de inicio.",
    dondeObtener:
      "En sii.cl, con el RUT y la clave tributaria de la empresa: Servicios online › RUT e Inicio de Actividades › Consultar y certificar. Descarga el certificado en PDF.",
    requiereVencimiento: false
  },
  resolucion_sanitaria: {
    tipo: "resolucion_sanitaria",
    nombre: "Resolución sanitaria",
    descripcion:
      "Autorización de la SEREMI de Salud para elaborar, almacenar o distribuir alimentos en la bodega o planta desde donde despachas.",
    dondeObtener:
      "La emite la SEREMI de Salud de tu región; se tramita y descarga en seremienlinea.minsal.cl. Indica su fecha de vencimiento al subirla.",
    requiereVencimiento: true
  },
  vigencia: {
    tipo: "vigencia",
    nombre: "Certificado de vigencia",
    descripcion: "Certifica que la sociedad existe y está vigente, con sus representantes legales.",
    dondeObtener:
      "En registrodeempresasysociedades.cl si la empresa se creó por «Tu empresa en un día», o en el Conservador de Bienes Raíces que corresponda. Pide uno con menos de 60 días de antigüedad.",
    requiereVencimiento: true
  }
};

// Ver DataBase/dbDiagram.sql -> Table proveedor_documento.
export interface ProveedorDocumento {
  id: number;
  proveedorId: number;
  tipo: ProveedorDocumentoTipo;
  url: string;
  venceEn: string | null; // YYYY-MM-DD
  vigencia: ProveedorDocumentoVigencia;
  revisionEstado: ProveedorDocumentoRevision;
  motivoRechazo: string | null;
  revisadoPor: { id: number; nombre: string } | null;
  revisadoEn: Date | null;
}
