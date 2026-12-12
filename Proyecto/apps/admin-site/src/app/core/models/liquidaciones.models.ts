export type EstadoLiquidacion = "pendiente" | "pagada";

/**
 * 2026-12-12. Copia de LiquidacionTipo, OrigenCorrida y CorridaLiquidacion de
 * @cotizapp/domain (packages/domain/src/entities/liquidacion.entity.ts);
 * mantener alineado. El admin-site no importa @cotizapp/domain: el build de
 * nginx compila las apps sin compilar los paquetes.
 * semanal: la tarea programada o "Generar liquidaciones"; anticipada: la pide el proveedor.
 */
export type TipoLiquidacion = "semanal" | "anticipada";
export type OrigenCorrida = "tarea" | "manual" | "proveedor";

export interface Liquidacion {
  id: number;
  proveedorId: number;
  proveedorNombre: string;
  periodoDesde: string; // YYYY-MM-DD
  periodoHasta: string;
  montoBruto: number;
  comision: number;
  montoNeto: number;
  estado: EstadoLiquidacion;
  pagadaEn: string | null;
  /** 2026-12-12: montoNeto = montoBruto - comision - comisionAnticipo (0 en las semanales). */
  tipo: TipoLiquidacion;
  comisionAnticipo: number;
  /** Nomina de pago en que salio; null en las anteriores al 2026-12-12. */
  corridaId: number | null;
}

/** Una ejecucion que genero liquidaciones, con su Excel de nomina de pago (GET /liquidaciones/corridas). */
export interface CorridaLiquidacion {
  id: number;
  tipo: TipoLiquidacion;
  origen: OrigenCorrida;
  periodoDesde: string;
  periodoHasta: string;
  cantidad: number;
  montoNeto: number;
  creadaPor: number | null;
  creadaEn: string;
  /** Casillas a las que se envio el Excel (null = no se envio). */
  correoEnviadoA: string | null;
  correoEnviadoEn: string | null;
  correoError: string | null;
}

export interface CorridasRespuesta {
  items: CorridaLiquidacion[];
  pagina: number;
  tamano: number;
  total: number;
  totalPaginas: number;
}

export interface EnvioLiquidado {
  envioId: number;
  ordenId: number;
  ordenCodigo: string;
  entregadoEn: string;
  montoBruto: number;
  comision: number;
  montoNeto: number;
}

export interface LiquidacionDetalle extends Liquidacion {
  envios: EnvioLiquidado[];
}

export interface LiquidacionesRespuesta {
  items: Liquidacion[];
  pagina: number;
  tamano: number;
  total: number;
  totalPaginas: number;
}

export interface FiltrosLiquidaciones {
  proveedorId?: number | "";
  estado?: EstadoLiquidacion | "";
  tipo?: TipoLiquidacion | "";
  desde?: string;
  hasta?: string;
  pagina?: number;
  tamano?: number;
}

export interface ResultadoGeneracion {
  periodoDesde: string;
  periodoHasta: string;
  zonaHoraria: string;
  creadas: number;
  montoBruto: number;
  comision: number;
  montoNeto: number;
  liquidaciones: Liquidacion[];
  errores: Array<{ proveedorId: number; mensaje: string }>;
  /** 2026-12-12: la nomina de pago de esta generacion (null si no se creo ninguna liquidacion). */
  corrida?: CorridaLiquidacion | null;
}

// ---- 2026-12-12 (contrato v2): solicitudes de deposito anticipado que aprueba el admin.

export type EstadoSolicitudAnticipo = "pendiente" | "aprobada" | "rechazada" | "cancelada";

/** Un envio de la solicitud (foto de los montos al momento de solicitar). */
export interface EnvioSolicitudAnticipo extends EnvioLiquidado {
  cliente?: string;
}

/**
 * Solicitud de anticipo: el proveedor la crea (pendiente, reserva sus envios);
 * al aprobarla se liquida (liquidacion tipo anticipada); al rechazarla o
 * cancelarla se liberan los envios. montoNeto = bruto - comision - comisionAnticipo.
 */
export interface SolicitudAnticipo {
  id: number;
  proveedorId: number;
  proveedorNombre: string;
  estado: EstadoSolicitudAnticipo;
  cantidadEnvios: number;
  montoBruto: number;
  comision: number;
  comisionAnticipo: number;
  montoNeto: number;
  tramo: string | null;
  envios: EnvioSolicitudAnticipo[];
  solicitadaEn: string;
  solicitadaPor: number | null;
  resueltaEn: string | null;
  resueltaPor: number | null;
  motivoRechazo: string | null;
  liquidacionId: number | null;
}

export interface SolicitudesAnticipoRespuesta {
  items: SolicitudAnticipo[];
  pagina: number;
  tamano: number;
  total: number;
  totalPaginas: number;
}

export interface FiltrosSolicitudesAnticipo {
  estado?: EstadoSolicitudAnticipo | "";
  proveedorId?: number | "";
  desde?: string;
  hasta?: string;
  pagina?: number;
  tamano?: number;
}

/** Montos de una solicitud; el 409 ACUMULADO_CAMBIO trae el calculo de ahora en `detalle`. */
export interface MontosSolicitud {
  montoBruto: number;
  comision: number;
  comisionAnticipo: number;
  montoNeto: number;
  tramo: string | null;
}

export interface ResultadoAprobacion {
  solicitud: SolicitudAnticipo;
  liquidacion: Liquidacion;
  corridaId: number | null;
}
