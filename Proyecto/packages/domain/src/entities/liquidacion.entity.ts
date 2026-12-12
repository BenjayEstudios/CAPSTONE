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

// ---- Liquidacion anticipada: comision por tramos (UNICO lugar de la regla) ----

/**
 * Tramos de la comision por deposito anticipado, sobre el neto acumulado
 * pendiente (lo que el proveedor recibiria en la liquidacion semanal).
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
