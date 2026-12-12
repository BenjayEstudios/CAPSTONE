export type OrdenEstado = "pendiente_pago" | "pagada" | "en_preparacion" | "despachada" | "entregada" | "reembolsada";
export type EnvioEstado = "por_despachar" | "en_preparacion" | "listo_retiro" | "despachado" | "entregado" | "cancelado";
export type MedioPago = "tarjeta" | "transferencia" | "linea_credito";

export interface LineaOrden {
  id: number;
  nombreProducto: string;
  formato: string | null;
  precioUnitario: number;
  cantidad: number;
  totalLinea: number;
}

export interface EnvioOrden {
  id: number;
  proveedorId: number;
  proveedorNombre: string;
  modalidad: "despacho" | "retiro";
  plazoHoras: number | null;
  costoDespacho: number | null;
  subtotal: number;
  comisionPct: string | null;
  comisionMonto: number | null;
  montoEnvio: number;
  montoALiquidar: number | null;
  estado: EnvioEstado;
  lineas?: LineaOrden[];
}

export interface OrdenResumen {
  id: number;
  codigo: string;
  estado: OrdenEstado;
  estadoPago: string;
  creadaEn: string;
  medioPago: MedioPago | null;
  comuna: string | null;
  cliente?: { nombre: string; organizacion: string };
  subtotal: number;
  costoDespachoTotal: number;
  comisionTotal: number | null;
  montoALiquidarTotal: number | null;
  total: number;
  envios: EnvioOrden[];
}

export interface OrdenDetalle extends OrdenResumen {
  direccionEntrega?: {
    calle: string;
    numero: string | null;
    complemento?: string | null;
    referencia?: string | null;
    comunaNombre: string;
    regionNombre: string;
  } | null;
  pagadoEn?: string | null;
  /** "webpay" | "paypal" | "simulada", o null si no se pago con tarjeta o no se reconoce. */
  pasarela?: string | null;
  requiereFactura?: boolean;
}

export interface OrdenesRespuesta {
  items: OrdenResumen[];
  pagina: number;
  tamano: number;
  total: number;
  totalPaginas: number;
}

export type TipoDte = 33 | 39 | 52 | 61;
export type EstadoSii = "pendiente" | "enviado" | "aceptado" | "rechazado";

// Documentos tributarios SIMULADOS de la orden (KAN-153).
export interface DocumentoOrden {
  id: number;
  tipoDte: TipoDte;
  tipoNombre: string;
  folio: number;
  ordenId: number | null;
  ordenCodigo?: string;
  ordenEnvioId: number | null;
  emisorRut: string;
  receptorRut: string | null;
  neto: number | null;
  iva: number | null;
  total: number;
  estadoSii: EstadoSii;
  trackIdSii: string | null;
  simulado: boolean;
  emitidoEn: string;
  pdfUrl: string;
}

export interface DocumentosRespuesta {
  items: DocumentoOrden[];
  pagina: number;
  tamano: number;
  total: number;
  totalPaginas: number;
}

export interface EmisionDocumentosRespuesta {
  ordenId: number;
  ordenCodigo: string;
  nuevos: number;
  documentos: DocumentoOrden[];
}

/** Filtros del listado admin (GET /admin/ordenes); los vacios no se envian. */
export interface FiltrosOrdenes {
  estado?: string;
  medioPago?: string;
  comunaId?: string;
  /** yyyy-mm-dd */
  desde?: string;
  hasta?: string;
  q?: string;
  /** "1": solo las con problema (las que cuenta el menu, 2026-12-12). */
  problema?: string;
  pagina?: number;
  tamano?: number;
}

/** Fila del listado admin (GET /admin/ordenes, 2026-12-12): liviana, sin lineas. */
export interface OrdenAdminFila {
  id: number;
  codigo: string;
  estado: OrdenEstado;
  estadoPago: string;
  medioPago: MedioPago | null;
  creadaEn: string;
  pagadoEn: string | null;
  comuna: string | null;
  cliente: { nombre: string; email: string; organizacion: string; rut: string };
  subtotal: number;
  costoDespachoTotal: number;
  comisionTotal: number;
  total: number;
  envios: number;
}

export interface ComunaFiltro {
  id: number;
  nombre: string;
  ordenes: number;
}

export interface OrdenesAdminRespuesta {
  items: OrdenAdminFila[];
  pagina: number;
  tamano: number;
  total: number;
  totalPaginas: number;
  comunas: ComunaFiltro[];
}
