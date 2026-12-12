import type { TipoCuentaBancaria } from "./banco.entity.js";

export type LiquidacionEstado = "pendiente" | "pagada";
/** semanal: la tarea programada (o "Generar" del admin); anticipada: la pide el proveedor (2026-12-12). */
export const TIPOS_LIQUIDACION = ["semanal", "anticipada"] as const;
export type LiquidacionTipo = (typeof TIPOS_LIQUIDACION)[number];

// Ver DataBase/dbDiagram.sql -> Table liquidacion.
// montoNeto es lo que se deposita: montoBruto - comision - comisionAnticipo
// (comisionAnticipo = 0 en las semanales).
export interface Liquidacion {
  id: number;
  proveedorId: number;
  periodoDesde: string; // YYYY-MM-DD
  periodoHasta: string; // YYYY-MM-DD
  montoBruto: number;
  comision: number;
  montoNeto: number;
  estado: LiquidacionEstado;
  pagadaEn: Date | null;
  tipo: LiquidacionTipo;
  comisionAnticipo: number;
  /** Corrida (nomina de pago) en que salio; null en las anteriores al 2026-12-12. */
  corridaId: number | null;
}

// ---- Corridas y nomina de pago (Excel para el banco) ----

export const ORIGENES_CORRIDA = ["tarea", "manual", "proveedor"] as const;
export type OrigenCorrida = (typeof ORIGENES_CORRIDA)[number];

/** Una ejecucion que genero liquidaciones: tiene su Excel de nomina de pago. */
export interface CorridaLiquidacion {
  id: number;
  tipo: LiquidacionTipo;
  /** tarea: la tarea programada; manual: "Generar liquidaciones" del admin; proveedor: deposito anticipado. */
  origen: OrigenCorrida;
  periodoDesde: string;
  periodoHasta: string;
  cantidad: number;
  montoNeto: number;
  creadaPor: number | null;
  creadaEn: Date;
  /** Casillas a las que se envio el Excel (null = no se envio: sin casilla configurada o fallo). */
  correoEnviadoA: string | null;
  correoEnviadoEn: Date | null;
  correoError: string | null;
}

/** Una fila de la nomina: una liquidacion con los datos bancarios del proveedor. */
export interface FilaNominaPago {
  liquidacionId: number;
  proveedorId: number;
  rut: string;
  razonSocial: string;
  emailContacto: string | null;
  banco: string | null;
  tipoCuenta: TipoCuentaBancaria | null;
  numeroCuenta: string | null;
  montoNeto: number;
  comisionAnticipo: number;
  periodoDesde: string;
  periodoHasta: string;
  tipo: LiquidacionTipo;
}

// ---- Liquidacion anticipada: entregas elegibles (seleccion, 2026-12-12) ----

/**
 * Una entrega que el proveedor puede adelantar: entregada y sin liquidar.
 * Lo no entregado no es elegible (puede terminar anulado o reembolsado).
 * montoBruto = subtotal + despacho; montoNeto = bruto - comision Cotizapp.
 */
export interface EnvioElegibleAnticipo {
  envioId: number;
  ordenId: number;
  /** Folio visible de la orden (orden.codigo, ej. CM-90412). */
  ordenCodigo: string;
  /** Razon social de la organizacion compradora. */
  cliente: string;
  /** Fecha de cierre de la entrega (orden_envio.actualizado_en). */
  entregadoEn: Date;
  montoBruto: number;
  comision: number;
  montoNeto: number;
}

/**
 * Por que un envio pedido no se puede adelantar. NO_ENCONTRADO cubre tambien
 * el envio de otro proveedor (no se distingue, para no revelar que existe).
 * RESERVADO: esta en una solicitud de anticipo pendiente de aprobacion.
 */
export const MOTIVOS_ENVIO_NO_ELEGIBLE = ["NO_ENCONTRADO", "NO_ENTREGADO", "YA_LIQUIDADO", "RESERVADO"] as const;
export type MotivoEnvioNoElegible = (typeof MOTIVOS_ENVIO_NO_ELEGIBLE)[number];

// ---- Solicitud de deposito anticipado (aprobacion del admin, 2026-12-12) ----

/**
 * pendiente: la pidio el proveedor y sus entregas quedan reservadas;
 * aprobada: el admin la aprobo y se creo la liquidacion anticipada;
 * rechazada: el admin la rechazo con motivo (entregas liberadas);
 * cancelada: el proveedor la retiro antes de que se resolviera (entregas liberadas).
 */
export const ESTADOS_SOLICITUD_ANTICIPO = ["pendiente", "aprobada", "rechazada", "cancelada"] as const;
export type EstadoSolicitudAnticipo = (typeof ESTADOS_SOLICITUD_ANTICIPO)[number];

/** Ver DataBase/dbDiagram.sql -> Table liquidacion_solicitud. Montos y envios: foto del momento de la solicitud. */
export interface SolicitudAnticipo {
  id: number;
  proveedorId: number;
  proveedorNombre: string;
  estado: EstadoSolicitudAnticipo;
  cantidadEnvios: number;
  montoBruto: number;
  comision: number;
  comisionAnticipo: number;
  /** Neto a recibir: montoBruto - comision - comisionAnticipo. */
  montoNeto: number;
  envios: EnvioElegibleAnticipo[];
  solicitadaEn: Date;
  solicitadaPor: number | null;
  resueltaEn: Date | null;
  /** El admin que la aprobo o rechazo, o el usuario del proveedor que la cancelo. */
  resueltaPor: number | null;
  motivoRechazo: string | null;
  liquidacionId: number | null;
}

// ---- Liquidacion anticipada: comision por tramos (UNICO lugar de la regla) ----

/**
 * Tramos de la comision por deposito anticipado, sobre el neto de las
 * entregas elegidas en la solicitud (lo que el proveedor recibiria por ellas
 * en la liquidacion semanal). Se calcula por solicitud.
 * Montos en CLP, enteros. Ver docs/decisiones/LIQUIDACION-ANTICIPADA.md.
 * - menos de $300.000: $3.000 fijo
 * - $300.000 a $1.999.999: 1,5% con tope de $10.000
 * - $2.000.000 o mas: 1% sin tope
 */
export const TRAMOS_COMISION_ANTICIPO = [
  { hasta: 300_000, fijo: 3_000, pct: null, tope: null, descripcion: "Menos de $300.000: $3.000 fijo" },
  { hasta: 2_000_000, fijo: null, pct: 1.5, tope: 10_000, descripcion: "$300.000 a $1.999.999: 1,5% con tope de $10.000" },
  { hasta: null, fijo: null, pct: 1, tope: null, descripcion: "$2.000.000 o más: 1% sin tope" }
] as const;

export type TramoComisionAnticipo = (typeof TRAMOS_COMISION_ANTICIPO)[number];

/** Tramo que aplica a un neto acumulado (`hasta` es exclusivo). */
export function tramoComisionAnticipo(montoNeto: number): TramoComisionAnticipo {
  return TRAMOS_COMISION_ANTICIPO.find((t) => t.hasta === null || montoNeto < t.hasta) ?? TRAMOS_COMISION_ANTICIPO[TRAMOS_COMISION_ANTICIPO.length - 1]!;
}

/**
 * Comision del deposito anticipado en CLP enteros (porcentaje redondeado al
 * peso: 666.667 x 1,5% = 10.000,005 -> 10.000). Con un neto de 0 o menos, 0.
 */
export function comisionAnticipo(montoNeto: number): number {
  if (!Number.isFinite(montoNeto) || montoNeto <= 0) return 0;
  const t = tramoComisionAnticipo(montoNeto);
  if (t.fijo !== null) return t.fijo;
  const valor = Math.round((montoNeto * (t.pct ?? 0)) / 100);
  return t.tope !== null ? Math.min(valor, t.tope) : valor;
}
