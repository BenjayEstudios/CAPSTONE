import type { OrdenEstado, PagoMedio } from "../entities/orden.entity.js";
import type { EstadoDevolucion, TipoReembolso } from "../dtos/admin-ordenes.dto.js";

// Listados del panel de administracion (2026-12-12): ordenes de la plataforma
// con filtros y reembolsos emitidos. Solo lectura; el detalle de una orden y
// la emision de reembolsos siguen en OrdenRepository y
// DocumentoTributarioRepository.

/** Filtros ya validados; las fechas llegan como rango [desde, hastaExclusivo). */
export interface FiltrosOrdenesAdmin {
  estado?: OrdenEstado;
  medioPago?: PagoMedio;
  comunaId?: number;
  /**
   * Solo las "con problema" (2026-12-12, igual que el contador del menu):
   * pago fallido sin pagar, o pagadas hace mas de `horasAtraso` sin despachar.
   */
  conProblema?: { horasAtraso: number; ahora: Date };
  desde?: Date;
  hastaExclusivo?: Date;
  q?: string;
  pagina: number;
  tamano: number;
}

/** Fila liviana del listado (sin lineas): lo que muestra la tabla de ordenes. */
export interface OrdenAdminFila {
  id: number;
  codigo: string;
  estado: OrdenEstado;
  estadoPago: "autorizado" | "pagado" | "fallido" | "reembolsado";
  medioPago: PagoMedio | null;
  creadaEn: Date;
  pagadoEn: Date | null;
  comuna: string | null;
  cliente: { nombre: string; email: string; organizacion: string; rut: string };
  subtotal: number;
  costoDespachoTotal: number;
  comisionTotal: number;
  total: number;
  /** Envios (uno por proveedor) de la orden. */
  envios: number;
}

export interface ComunaConOrdenes {
  id: number;
  nombre: string;
  ordenes: number;
}

export interface FiltrosReembolsosAdmin {
  devolucion?: EstadoDevolucion;
  tipo?: TipoReembolso;
  desde?: Date;
  hastaExclusivo?: Date;
  q?: string;
  pagina: number;
  tamano: number;
}

/** Un reembolso = una nota de credito (DTE 61) con su motivo y el resultado de la devolucion. */
export interface ReembolsoAdminFila {
  notaCreditoId: number;
  folio: number;
  monto: number;
  emitidoEn: Date;
  motivo: string | null;
  /** Quien lo emitio (auditoria "reembolsar"); null en datos sin auditoria. */
  emitidoPor: string | null;
  /** total = la nota cubre el total de la orden; parcial = una parte. */
  tipo: TipoReembolso;
  devolucion: EstadoDevolucion;
  devolucionPasarela: string | null;
  devolucionReferencia: string | null;
  devolucionError: string | null;
  orden: {
    id: number;
    codigo: string;
    estado: OrdenEstado;
    estadoPago: OrdenAdminFila["estadoPago"];
    total: number;
    cliente: string;
    organizacion: string;
    rut: string;
  };
}

export interface ResumenReembolsosAdmin {
  /** Sobre el resultado filtrado completo (no solo la pagina). */
  cantidad: number;
  monto: number;
  /** Reembolsos cuyo dinero hay que devolver a mano (fallido o manual). */
  porDevolverAMano: number;
}

export interface AdminOrdenesRepository {
  listarOrdenes(f: FiltrosOrdenesAdmin): Promise<{ items: OrdenAdminFila[]; total: number }>;
  /** Comunas de entrega que tienen al menos una orden, por nombre (para el filtro). */
  comunasConOrdenes(): Promise<ComunaConOrdenes[]>;
  listarReembolsos(f: FiltrosReembolsosAdmin): Promise<{ items: ReembolsoAdminFila[]; total: number; resumen: ResumenReembolsosAdmin }>;
}
