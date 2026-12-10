import { z } from "zod";
import type { OfertaEstado } from "./oferta.dto.js";

// Importacion de ofertas del proveedor desde Excel (KAN-227). Cada fila de la
// planilla identifica un producto del catalogo maestro (por SKU o EAN) y trae
// el precio de la caja, el minimo y el cupo en cajas. Si el proveedor ya
// tiene oferta para ese producto se actualiza; si no, se crea.

// POST /ofertas/importar?simular=true (por defecto) solo valida; false aplica.
export const importarOfertasQuerySchema = z.object({
  simular: z.enum(["true", "false"]).default("true")
});

/** Columnas que entiende la planilla de ofertas. */
export type ClaveColumnaOferta = "sku" | "ean" | "precioCaja" | "minimoCajas" | "cajasDisponibles" | "unidadesPorCaja" | "estado";

/** Estados que se pueden pedir en la planilla. Una oferta nueva "pausada" nace como borrador. */
export const ESTADOS_IMPORTACION_OFERTA = ["publicada", "pausada"] as const;

export type AccionFilaOferta = "crear" | "actualizar" | "sin_cambios" | "error";

export interface ResultadoFilaImportacionOferta {
  /** Numero de fila en la planilla. */
  fila: number;
  sku: string | null;
  ean: string | null;
  /** Nombre del producto del catalogo, si se encontro. */
  producto?: string;
  accion: AccionFilaOferta;
  /** Solo al aplicar una fila creada, o en una oferta existente. */
  ofertaId?: number;
  /** Estado con que queda (o quedaria) la oferta. */
  estado?: OfertaEstado;
  /** Que cambia, legible: "precio $12.990 -> $12.490; cajas 40 -> sin cifra". */
  cambios?: string[];
  /** Avisos que no impiden la fila (una nueva pedida "pausada" nace como borrador). */
  aviso?: string;
  /** El precio por unidad supera el tope de la ficha: se abre (o se abriria) un caso de moderacion. */
  revisionPrecio?: boolean;
  error?: { codigo: string; mensaje: string };
}

export interface ResultadoImportacionOfertasDto {
  /** true = solo se valido; no se escribio nada. */
  simulacion: boolean;
  totalFilas: number;
  resumen: { creadas: number; actualizadas: number; sinCambios: number; errores: number };
  filas: ResultadoFilaImportacionOferta[];
}
