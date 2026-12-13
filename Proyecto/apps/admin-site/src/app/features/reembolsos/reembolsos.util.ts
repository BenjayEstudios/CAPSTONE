import { HttpErrorResponse } from "@angular/common/http";
import { DevolucionReembolso, EstadoDevolucion, TipoReembolso } from "../../core/models/reembolsos.models";

export type ModoReembolso = "total" | "parcial";

export interface ValidacionReembolso {
  monto?: number;
  error?: string;
  errorMotivo?: string;
}

/** Valida el formulario: total usa el saldo; parcial exige un entero CLP entre 1 y el saldo. */
export function validarReembolso(modo: ModoReembolso, montoTexto: string, motivo: string, saldo: number): ValidacionReembolso {
  const m = motivo.trim();
  const errorMotivo = m.length === 0 ? "Indica el motivo del reembolso." : m.length > 300 ? "El motivo admite hasta 300 caracteres." : undefined;
  if (modo === "total") return { monto: saldo, errorMotivo };
  const limpio = montoTexto.replace(/[.\s$]/g, "");
  if (!/^\d+$/.test(limpio)) return { error: "Ingresa un monto en pesos (número entero).", errorMotivo };
  const monto = Number(limpio);
  if (monto < 1) return { error: "El monto debe ser mayor a 0.", errorMotivo };
  if (monto > saldo) return { error: "El monto excede el saldo reembolsable.", errorMotivo };
  return { monto, errorMotivo };
}

/** Texto corto del resultado de la devolucion por pasarela, para la tabla y el aviso (KAN-148). */
export function textoDevolucion(d: Pick<DevolucionReembolso, "resultado" | "referencia" | "error"> | undefined | null): string {
  if (!d || d.resultado === "no_integrada") return "No integrada: devolver el dinero a mano";
  if (d.resultado === "ok") return d.referencia ? `Devuelto por la pasarela (ref. ${d.referencia})` : "Devuelto por la pasarela";
  return `Falló: ${d.error ?? "error de la pasarela"}. Devolver a mano`;
}

export function mensajeErrorReembolsos(err: unknown): string {
  const e = err as HttpErrorResponse;
  const status = e?.status;
  const code = e?.error?.error?.code as string | undefined;
  const msg = e?.error?.error?.message as string | undefined;
  if (status === 403) return "No tienes permiso para emitir reembolsos.";
  if (status === 0) return "No hay conexión con el servidor.";
  if (code === "MONTO_EXCEDE_SALDO") return msg ?? "El monto excede el saldo reembolsable.";
  if (code === "ORDEN_NO_PAGADA") return "La orden no está pagada: no se puede reembolsar.";
  if (status === 404) return msg ?? "La orden no existe.";
  return msg ?? "Ocurrió un error inesperado. Inténtalo nuevamente.";
}

// ---- Listado de reembolsos (2026-12-12) ----

export const ETIQUETA_DEVOLUCION: Record<EstadoDevolucion, string> = {
  devuelto: "Devuelto por la pasarela",
  fallido: "Falló: devolver a mano",
  manual: "Devolver a mano"
};
export const ETIQUETA_TIPO_REEMBOLSO: Record<TipoReembolso, string> = { total: "Total", parcial: "Parcial" };

/** Filtros del listado que viven en la URL. `folio` (la orden abierta) no es un filtro. */
export const FILTROS_REEMBOLSOS = ["devolucion", "tipo", "desde", "hasta", "q"] as const;
export type FiltroReembolsos = (typeof FILTROS_REEMBOLSOS)[number];

export function filtrosReembolsosActivos(valores: Partial<Record<FiltroReembolsos, string>>): number {
  return FILTROS_REEMBOLSOS.filter((k) => (valores[k] ?? "").trim() !== "").length;
}

/** Folio de orden tal como se busca: sin espacios y en mayusculas ("cm-90412 " -> "CM-90412"). */
export function normalizarFolio(texto: string): string {
  return texto.trim().replace(/\s+/g, "").toUpperCase();
}
