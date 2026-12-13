/** Devolucion del dinero por la pasarela (KAN-148). no_integrada = la pasarela activa no devuelve: hay que hacerlo a mano. */
export interface DevolucionReembolso {
  resultado: "no_integrada" | "ok" | "error";
  pasarela: string | null;
  /** Referencia de la devolucion en la pasarela (Webpay: codigo de autorizacion; PayPal: id del refund). */
  referencia: string | null;
  /** Webpay: REVERSED o NULLIFIED; PayPal: estado del refund. */
  tipo: string | null;
  error: string | null;
  creadoEn: string | null;
}

export interface ReembolsoItem {
  id: number;
  folio: number;
  monto: number;
  motivo: string | null;
  usuarioId: number | null;
  creadoEn: string;
  pdfUrl: string;
  /** Ausente en respuestas anteriores a KAN-148. */
  devolucion?: DevolucionReembolso;
}

export interface ResumenReembolsos {
  orden: {
    id: number;
    codigo: string;
    estado: string;
    estadoPago: string;
    total: number;
    pagadoEn: string | null;
    cliente: string;
    organizacion: string;
  };
  reembolsado: number;
  saldo: number;
  reembolsable: boolean;
  items: ReembolsoItem[];
}

export interface CrearReembolsoBody {
  monto?: number;
  motivo: string;
}

export interface ReembolsoCreado extends ResumenReembolsos {
  notaCredito: { id: number; folio: number; total: number; pdfUrl: string };
  devolucionPasarela: "no_integrada" | "ok" | "error";
}

// Listado del panel (GET /reembolsos, 2026-12-12): un reembolso = una nota de credito.
export type EstadoDevolucion = "devuelto" | "fallido" | "manual";
export type TipoReembolso = "total" | "parcial";

export interface ReembolsoFila {
  notaCreditoId: number;
  folio: number;
  monto: number;
  emitidoEn: string;
  motivo: string | null;
  emitidoPor: string | null;
  tipo: TipoReembolso;
  devolucion: EstadoDevolucion;
  devolucionPasarela: string | null;
  devolucionReferencia: string | null;
  devolucionError: string | null;
  pdfUrl: string;
  orden: {
    id: number;
    codigo: string;
    estado: string;
    estadoPago: string;
    total: number;
    cliente: string;
    organizacion: string;
    rut: string;
  };
}

export interface ReembolsosRespuesta {
  items: ReembolsoFila[];
  pagina: number;
  tamano: number;
  total: number;
  totalPaginas: number;
  resumen: { cantidad: number; monto: number; porDevolverAMano: number };
}

export interface FiltrosReembolsos {
  devolucion?: string;
  tipo?: string;
  desde?: string;
  hasta?: string;
  q?: string;
  pagina?: number;
  tamano?: number;
}
