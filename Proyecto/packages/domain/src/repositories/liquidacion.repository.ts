import type {
  CorridaLiquidacion,
  EnvioElegibleAnticipo,
  EstadoSolicitudAnticipo,
  SolicitudAnticipo,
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

/** Entrega entregada y sin liquidar, con el folio de su orden y el cliente (insumo del deposito anticipado). */
export interface EnvioPendiente extends OrdenEnvio {
  ordenCodigo: string;
  /** Razon social de la organizacion compradora. */
  cliente: string;
}

/** Estado de un envio propio, para explicar por que no se puede adelantar. */
export interface EstadoEnvioProveedor {
  id: number;
  estado: OrdenEnvio["estado"];
  liquidacionId: number | null;
  /** Reservado por una solicitud de anticipo pendiente. */
  solicitudAnticipoId: number | null;
}

/** Montos de una solicitud de anticipo (los calcula application sobre las entregas bloqueadas). */
export interface CalculoSolicitudAnticipo {
  montoBruto: number;
  comision: number;
  comisionAnticipo: number;
  montoNeto: number;
  envios: EnvioElegibleAnticipo[];
}

export type ResultadoCrearSolicitud =
  | { resultado: "ok"; solicitud: SolicitudAnticipo }
  | { resultado: "pendiente_existente"; solicitud: SolicitudAnticipo }
  /** Envios pedidos que al bloquearlos ya no eran elegibles. */
  | { resultado: "no_elegibles"; envioIds: number[] }
  | { resultado: "sin_envios" };

export type ResultadoCerrarSolicitud =
  | { resultado: "ok"; solicitud: SolicitudAnticipo }
  | { resultado: "no_existe" }
  | { resultado: "no_pendiente"; solicitud: SolicitudAnticipo };

export type ResultadoAprobarSolicitud =
  | { resultado: "ok"; solicitud: SolicitudAnticipo; liquidacion: Liquidacion }
  | { resultado: "no_existe" }
  | { resultado: "no_pendiente"; solicitud: SolicitudAnticipo }
  /** Envios de la solicitud que ya no se pueden liquidar (se revierte todo). */
  | { resultado: "envios_perdidos"; envioIds: number[] };

export interface FiltrosSolicitudesAnticipo {
  estado?: EstadoSolicitudAnticipo;
  proveedorId?: number;
  /** Instantes [desde, hasta) sobre solicitada_en. */
  desde?: Date;
  hasta?: Date;
  pagina: number;
  tamano: number;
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
   * null si no habia nada que liquidar. Con `envioIds` (deposito anticipado con seleccion) solo
   * bloquea esos envios, ademas del rango; `calcular` recibe lo bloqueado y puede lanzar para revertir.
   */
  liquidarProveedor(
    proveedorId: number,
    rango: RangoLiquidacion,
    calcular: (envios: OrdenEnvio[]) => CalculoLiquidacion,
    actorId: number | null,
    opciones?: { tipo?: LiquidacionTipo; envioIds?: number[] }
  ): Promise<Liquidacion | null>;
  /**
   * Envios entregados sin liquidar del proveedor, de cualquier fecha, con folio y cliente
   * (las entregas elegibles del deposito anticipado), por fecha de entrega y id.
   */
  enviosPendientes(proveedorId: number): Promise<EnvioPendiente[]>;
  /** Estado de esos envios, solo los del proveedor (los ajenos o inexistentes no vienen). */
  estadoEnvios(proveedorId: number, ids: number[]): Promise<EstadoEnvioProveedor[]>;

  // ---- Solicitudes de deposito anticipado (2026-12-12) ----
  /**
   * UNA transaccion: serializa por proveedor (bloquea su organizacion), verifica que no tenga otra
   * solicitud pendiente, bloquea las entregas elegibles (`envioIds`, o todas si es null), llama a
   * `calcular` (puede lanzar para revertir), inserta la solicitud, reserva las entregas y audita.
   */
  crearSolicitud(
    proveedorId: number,
    envioIds: number[] | null,
    calcular: (envios: EnvioPendiente[]) => CalculoSolicitudAnticipo,
    actorId: number
  ): Promise<ResultadoCrearSolicitud>;
  /**
   * UNA transaccion: bloquea la solicitud pendiente y sus entregas, llama a `calcular` (puede lanzar
   * para revertir), inserta la liquidacion anticipada, liquida las entregas, marca la solicitud
   * aprobada y audita.
   */
  aprobarSolicitud(
    id: number,
    calcular: (envios: OrdenEnvio[]) => CalculoLiquidacion & { periodoDesde: string; periodoHasta: string },
    actorId: number
  ): Promise<ResultadoAprobarSolicitud>;
  /** Rechazo (admin, con motivo) o cancelacion (proveedor): libera las entregas y audita. Con proveedorId, una ajena = no_existe. */
  cerrarSolicitud(
    id: number,
    cierre: { estado: "rechazada" | "cancelada"; actorId: number; motivo?: string; proveedorId?: number }
  ): Promise<ResultadoCerrarSolicitud>;
  buscarSolicitud(id: number): Promise<SolicitudAnticipo | null>;
  listarSolicitudes(f: FiltrosSolicitudesAnticipo): Promise<{ items: SolicitudAnticipo[]; total: number }>;
  /** Las ultimas `limite` del proveedor, mas nuevas primero. */
  solicitudesDelProveedor(proveedorId: number, limite: number): Promise<SolicitudAnticipo[]>;
  /** Nombre y correo de contacto del proveedor (correos de la solicitud). */
  contactoProveedor(proveedorId: number): Promise<{ nombre: string; email: string | null } | null>;
  /** Correos de los usuarios internos activos con liquidar_proveedor = total (aviso de solicitud nueva). */
  correosAprobadores(): Promise<string[]>;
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
