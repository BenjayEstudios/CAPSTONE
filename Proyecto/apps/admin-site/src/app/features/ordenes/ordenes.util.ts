import { HttpErrorResponse } from "@angular/common/http";
import { EnvioEstado, EnvioOrden, EstadoSii, MedioPago, OrdenEstado } from "../../core/models/ordenes.models";

const fmtCLP = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 });

export const ETIQUETA_ESTADO_ORDEN: Record<OrdenEstado, string> = {
  pendiente_pago: "Pendiente de pago",
  pagada: "Pagada",
  en_preparacion: "En preparación",
  despachada: "Despachada",
  entregada: "Entregada",
  reembolsada: "Reembolsada"
};
export const ETIQUETA_ESTADO_ENVIO: Record<EnvioEstado, string> = {
  por_despachar: "Por despachar",
  en_preparacion: "En preparación",
  listo_retiro: "Listo para retiro",
  despachado: "Despachado",
  entregado: "Entregado",
  cancelado: "Cancelado"
};
export const ETIQUETA_MEDIO_PAGO: Record<MedioPago, string> = {
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
  linea_credito: "Línea de crédito"
};

/** estado_pago de la orden (autorizado = pago iniciado, aun sin confirmar). */
export const ETIQUETA_ESTADO_PAGO: Record<string, string> = {
  autorizado: "Pago pendiente",
  pagado: "Pagado",
  fallido: "Pago fallido",
  reembolsado: "Reembolsado"
};

/** "En preparación · Pagado": estado de la orden y de su pago con las etiquetas del admin. */
export function textoEstadoOrdenPago(estado: string, estadoPago: string): string {
  const orden = ETIQUETA_ESTADO_ORDEN[estado as OrdenEstado] ?? estado;
  return `${orden} · ${ETIQUETA_ESTADO_PAGO[estadoPago] ?? estadoPago}`;
}

export const ETIQUETA_ESTADO_SII: Record<EstadoSii, string> = {
  pendiente: "Pendiente",
  enviado: "Enviado",
  aceptado: "Aceptado",
  rechazado: "Rechazado"
};

/** Mensaje para fallos al cargar/emitir/abrir documentos tributarios. */
export function mensajeErrorDocumentos(err: unknown): string {
  const e = err as HttpErrorResponse;
  const status = e?.status;
  const codigo = e?.error?.error?.code as string | undefined;
  const msg = e?.error?.error?.message as string | undefined;
  if (codigo === "ORDEN_NO_PAGADA") return "La orden no está pagada: aún no se pueden emitir documentos.";
  if (status === 403) return "No tienes permiso para esta acción sobre documentos (emitir requiere nivel total en órdenes).";
  if (status === 404) return "El documento o la orden no existe.";
  if (status === 0) return "No hay conexión con el servidor.";
  return msg ?? "Ocurrió un error inesperado. Inténtalo nuevamente.";
}

/** CLP sin decimales; "—" si no hay valor (p. ej. montos ocultos). */
export function formatoClp(v: number | null | undefined): string {
  return v === null || v === undefined || Number.isNaN(v) ? "—" : fmtCLP.format(v);
}

export function medioPagoEtiqueta(m: MedioPago | null | undefined): string {
  return m ? ETIQUETA_MEDIO_PAGO[m] : "—";
}

/** Plazo prometido en horas -> texto legible ("48 h", "2 días", "2 días 6 h"). */
export function formatoPlazo(horas: number | null | undefined): string {
  if (horas === null || horas === undefined) return "—";
  if (horas < 24) return `${horas} h`;
  const d = Math.floor(horas / 24);
  const h = horas % 24;
  return `${d} ${d === 1 ? "día" : "días"}${h ? ` ${h} h` : ""}`;
}

/** Comision efectiva de un envio: (subtotal - comision) no aplica; se muestra el porcentaje con coma local. */
export function formatoPct(p: string | null | undefined): string {
  if (p === null || p === undefined || p === "") return "—";
  const n = Number(p);
  return Number.isNaN(n) ? "—" : `${n.toLocaleString("es-CL", { maximumFractionDigits: 2 })} %`;
}

/** Totales de liquidacion de una lista de envios (excluye cancelados). */
export function totalesEnvios(envios: EnvioOrden[]): { comision: number; aLiquidar: number } {
  const act = envios.filter((e) => e.estado !== "cancelado");
  return {
    comision: act.reduce((t, e) => t + (e.comisionMonto ?? 0), 0),
    aLiquidar: act.reduce((t, e) => t + (e.montoALiquidar ?? 0), 0)
  };
}

export function mensajeErrorOrdenes(err: unknown): string {
  const e = err as HttpErrorResponse;
  const status = e?.status;
  const msg = e?.error?.error?.message as string | undefined;
  if (status === 403) return "No tienes permiso para ver las órdenes.";
  if (status === 404) return "La orden no existe.";
  if (status === 0) return "No hay conexión con el servidor.";
  return msg ?? "Ocurrió un error inesperado. Inténtalo nuevamente.";
}

// ---- Panel de ordenes y reembolsos (2026-12-12) ----

/**
 * Tono del chip de cada estado (ordenes, envios, pagos, DTE y devoluciones):
 * espera (falta el pago), pagado, proceso (preparando), camino (despachado o
 * listo para retiro), exito (entregado, aceptado, devuelto), alerta (fallo) y
 * cerrado (reembolsado, cancelado).
 */
export type TonoEstado = "espera" | "pagado" | "proceso" | "camino" | "exito" | "alerta" | "cerrado" | "neutro";
export const TONO_ESTADO: Record<string, TonoEstado> = {
  pendiente_pago: "espera",
  autorizado: "espera",
  manual: "espera",
  pendiente: "espera",
  enviado: "proceso",
  pagada: "pagado",
  pagado: "pagado",
  por_despachar: "proceso",
  en_preparacion: "proceso",
  despachada: "camino",
  despachado: "camino",
  listo_retiro: "camino",
  entregada: "exito",
  entregado: "exito",
  aceptado: "exito",
  devuelto: "exito",
  fallido: "alerta",
  rechazado: "alerta",
  reembolsada: "cerrado",
  reembolsado: "cerrado",
  cancelado: "cerrado"
};
export function tonoEstado(estado: string | null | undefined): TonoEstado {
  return (estado && TONO_ESTADO[estado]) || "neutro";
}

const ETIQUETA_PASARELA: Record<string, string> = { webpay: "Webpay", paypal: "PayPal", simulada: "pago de prueba" };

/** "Tarjeta (Webpay)", "Transferencia", "—". */
export function textoMedioPago(m: MedioPago | null | undefined, pasarela?: string | null): string {
  if (!m) return "—";
  const base = ETIQUETA_MEDIO_PAGO[m];
  const p = pasarela ? ETIQUETA_PASARELA[pasarela] : undefined;
  return m === "tarjeta" && p ? `${base} (${p})` : base;
}

/** Filtros del listado de ordenes que viven en la URL (fuente de verdad). */
export const FILTROS_ORDENES = ["estado", "medioPago", "comuna", "desde", "hasta", "q", "problema"] as const;
export type FiltroOrdenes = (typeof FILTROS_ORDENES)[number];

/** Cuantos filtros hay activos (para "Limpiar filtros" y el resumen). */
export function filtrosActivos(valores: Partial<Record<FiltroOrdenes, string>>): number {
  return FILTROS_ORDENES.filter((k) => (valores[k] ?? "").trim() !== "").length;
}

/** Query params que borran todos los filtros y la pagina, conservando la orden abierta. */
export function paramsSinFiltros(): Record<string, null> {
  return Object.fromEntries([...FILTROS_ORDENES, "pagina"].map((k) => [k, null]));
}

/** Direccion de entrega en una linea: "Av. Irarrazaval 3450, depto 12". */
export function textoDireccion(d: { calle: string; numero: string | null; complemento?: string | null } | null | undefined): string {
  if (!d) return "—";
  return [[d.calle, d.numero].filter(Boolean).join(" "), d.complemento].filter(Boolean).join(", ");
}

/** Etiqueta de un codigo en un mapa, o el codigo tal cual si no esta (estados nuevos del backend). */
export function etiquetaDe(mapa: Record<string, string>, codigo: string): string {
  return mapa[codigo] ?? codigo;
}
