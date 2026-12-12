import type {
  CorridaLiquidacion,
  FilaNominaPago,
  Liquidacion,
  LiquidacionEstado,
  LiquidacionTipo,
  OrigenCorrida
} from "../entities/liquidacion.entity.js";
import type { OrdenEnvio } from "../entities/orden-envio.entity.js";

export interface LiquidacionConProveedor extends Liquidacion {
  proveedorNombre: string;
}

export interface EnvioLiquidado {
  envioId: number;
  ordenId: number;
  ordenCodigo: string;
  entregadoEn: Date;
  montoBruto: number;
  comision: number;
  montoNeto: number;
}

export interface FiltrosLiquidaciones {
  proveedorId?: number;
  estado?: LiquidacionEstado;
  tipo?: LiquidacionTipo;
  /** Periodo contenido en [desde, hasta] (YYYY-MM-DD). */
  desde?: string;
  hasta?: string;
  pagina: number;
  tamano: number;
}

/** Rango de cierre de envios: [desde, hasta) como instantes; periodo* son las fechas locales (Chile) del corte. */
export interface RangoLiquidacion {
  desde: Date;
  hasta: Date;
  periodoDesde: string;
  periodoHasta: string;
}

export interface CalculoLiquidacion {
  montoBruto: number;
  comision: number;
  montoNeto: number;
  /** Solo liquidacion anticipada: ya descontada de montoNeto. */
  comisionAnticipo?: number;
  envios: Array<{ envioId: number; montoBruto: number; comision: number; montoNeto: number }>;
}

export interface NuevaCorrida {
  tipo: LiquidacionTipo;
  origen: OrigenCorrida;
  periodoDesde: string;
  periodoHasta: string;
  creadaPor: number | null;
  liquidacionIds: number[];
}

export type ResultadoPago = { resultado: "ok"; liquidacion: Liquidacion } | { resultado: "no_existe" } | { resultado: "ya_pagada" };

export interface LiquidacionRepository {
  /** Proveedores con envios entregados, sin liquidar, cuyo cierre cae en el rango. */
  proveedoresConPendientes(rango: RangoLiquidacion): Promise<number[]>;
  /**
   * UNA transaccion: bloquea los envios entregados sin liquidar del proveedor dentro del rango, calcula,
   * inserta la liquidacion, llena los montos liquidados en cada envio y registra auditoria.
   * null si no habia nada que liquidar.
   */
  liquidarProveedor(
    proveedorId: number,
    rango: RangoLiquidacion,
    calcular: (envios: OrdenEnvio[]) => CalculoLiquidacion,
    actorId: number | null,
    opciones?: { tipo?: LiquidacionTipo }
  ): Promise<Liquidacion | null>;
  /** Envios entregados sin liquidar del proveedor, de cualquier fecha (insumo del deposito anticipado). */
  enviosPendientes(proveedorId: number): Promise<OrdenEnvio[]>;
  /** La liquidacion anticipada del proveedor que sigue pendiente de pago (a lo mas una). */
  anticipoAbierto(proveedorId: number): Promise<Liquidacion | null>;
  /** Transaccion: inserta la corrida y la asigna a esas liquidaciones (cantidad y neto salen de ellas). */
  crearCorrida(datos: NuevaCorrida): Promise<CorridaLiquidacion>;
  registrarCorreoCorrida(id: number, envio: { enviadoA: string | null; enviadoEn: Date | null; error: string | null }): Promise<void>;
  listarCorridas(f: { pagina: number; tamano: number }): Promise<{ items: CorridaLiquidacion[]; total: number }>;
  buscarCorrida(id: number): Promise<CorridaLiquidacion | null>;
  /** Las liquidaciones de la corrida con los datos bancarios del proveedor, por id. */
  filasNomina(corridaId: number): Promise<FilaNominaPago[]>;
  listar(f: FiltrosLiquidaciones): Promise<{ items: LiquidacionConProveedor[]; total: number }>;
  buscarPorId(id: number): Promise<{ liquidacion: LiquidacionConProveedor; envios: EnvioLiquidado[] } | null>;
  /** Transaccion con bloqueo: marca pagada + auditoria. */
  marcarPagada(id: number, pagadaEn: Date, actorId: number): Promise<ResultadoPago>;
}
