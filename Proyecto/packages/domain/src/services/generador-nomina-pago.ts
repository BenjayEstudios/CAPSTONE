import type { CorridaLiquidacion, FilaNominaPago } from "../entities/liquidacion.entity.js";

// Nomina de pago de liquidaciones para el banco (2026-12-12). application arma
// las filas (armarNominaPago: RUT, codigo de banco, glosa, que filas faltan);
// el adaptador solo las escribe en un archivo. Hoy: Excel (.xlsx) con
// exceljs en apps/backend/src/lib/nomina-pago.ts. Formato en
// docs/desarrollo/NOMINA-DE-PAGO.md.

/** Una fila lista para cargar en el banco ("pagos masivos a terceros"). */
export interface FilaNominaBanco {
  numero: number;
  /** Sin puntos, con guion y DV en mayuscula: 76123456-K. */
  rutBeneficiario: string;
  /** Razon social en mayusculas, sin tildes (max 60). */
  nombreBeneficiario: string;
  codigoBanco: string;
  banco: string;
  tipoCuenta: string;
  /** Solo digitos. */
  numeroCuenta: string;
  monto: number;
  /** Max 40 caracteres, sin tildes. */
  glosa: string;
  emailAviso: string;
  liquidacionId: number;
}

export interface NominaPago {
  corrida: CorridaLiquidacion;
  /** Filas con todos los datos bancarios y monto mayor a 0. */
  pagables: FilaNominaBanco[];
  /** Liquidaciones con monto pero sin datos bancarios completos: no van a la hoja del banco. */
  sinDatos: Array<{ fila: FilaNominaPago; faltan: string[] }>;
  /** Liquidaciones en $0 (toda la venta en comision): no se depositan. */
  montoCero: FilaNominaPago[];
  totalPagable: number;
  generadaEn: Date;
}

export interface GeneradorNominaPago {
  /** El archivo de la nomina. */
  generar(nomina: NominaPago): Promise<Uint8Array>;
  readonly extension: string;
  readonly mime: string;
}
