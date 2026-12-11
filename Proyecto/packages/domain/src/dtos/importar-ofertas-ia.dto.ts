import { z } from "zod";
import { LIMITES_LISTA_IA, NIVELES_CONFIANZA, type FilaListaExtraida, type NivelConfianza } from "../services/extractor-lista-precios.js";
import type { ResultadoFilaImportacionOferta, AccionFilaOferta } from "./importar-ofertas.dto.js";

// Carga de la lista de precios con IA (KAN-236). El extractor lee la lista,
// el caso de uso asocia cada fila a un producto del catalogo maestro y las
// filas asociadas pasan por la MISMA importacion de ofertas de KAN-227
// (mismas reglas, misma simulacion).

// POST /ofertas/importar-ia?simular=true (por defecto) solo valida; false aplica.
export const importarOfertasIAQuerySchema = z.object({
  simular: z.enum(["true", "false"]).default("true")
});

const textoONulo = z.string().trim().max(200).nullable();

/**
 * Una fila tal como la devuelve el extractor. Los montos no se validan aca
 * contra los limites de la oferta: eso lo hace la importacion por fila, con el
 * mismo mensaje que para una planilla.
 */
export const filaListaExtraidaSchema = z.object({
  nombre: z.string().trim().min(1).max(200),
  marca: textoONulo,
  formato: textoONulo,
  precioCaja: z.number().finite(),
  unidadesPorCaja: z.number().finite().nullable(),
  cajasDisponibles: z.number().finite().nullable(),
  sku: z.string().trim().max(60).nullable(),
  ean: z.string().trim().max(20).nullable(),
  confianza: z.enum(NIVELES_CONFIANZA),
  nota: z.string().trim().max(300).nullable()
}) satisfies z.ZodType<FilaListaExtraida>;

export const extraccionListaSchema = z.object({
  filas: z.array(filaListaExtraidaSchema).max(LIMITES_LISTA_IA.maxFilas)
});

/**
 * Para aplicar sin volver a llamar a la IA: las filas que el proveedor dejo
 * marcadas en la simulacion, con el producto que se les asocio.
 */
export const filaConfirmadaIASchema = z.object({
  fila: z.number().int().positive(),
  productoId: z.number().int().positive(),
  extraida: filaListaExtraidaSchema,
  /** La confianza que se mostro en la simulacion (solo informativa). */
  confianza: z.enum(NIVELES_CONFIANZA).nullable().optional()
});
export type FilaConfirmadaIA = z.infer<typeof filaConfirmadaIASchema>;

/** Cuerpo JSON alternativo al multipart: texto pegado, o filas ya confirmadas. */
export const importarOfertasIACuerpoSchema = z
  .object({
    texto: z.string().max(LIMITES_LISTA_IA.maxCaracteresTexto).optional(),
    filas: z.array(filaConfirmadaIASchema).min(1).max(LIMITES_LISTA_IA.maxFilas).optional()
  })
  .refine((c) => (c.texto !== undefined) !== (c.filas !== undefined), { message: "Envia el texto de la lista o las filas confirmadas (una de las dos)" });

/** Como se encontro el producto del catalogo. */
export type ViaAsociacionIA = "ean" | "sku" | "nombre" | "confirmada";

export interface ProductoAsociadoIA {
  id: number;
  sku: string;
  ean: string | null;
  nombre: string;
  marca: string | null;
  formato: string | null;
}

export type AccionFilaIA = AccionFilaOferta | "no_encontrado";

export interface ResultadoFilaImportacionIA extends Omit<ResultadoFilaImportacionOferta, "accion"> {
  accion: AccionFilaIA;
  /** Lo que leyo el extractor. */
  extraida: FilaListaExtraida;
  /** null = no hubo candidato en el catalogo. */
  productoAsociado: ProductoAsociadoIA | null;
  asociacion: { via: ViaAsociacionIA; confianza: NivelConfianza } | null;
  /** La menor entre la de lectura y la de asociacion: la que se muestra con color. null si no se encontro. */
  confianza: NivelConfianza | null;
}

export interface ResultadoImportacionIADto {
  simulacion: boolean;
  /** Filas que devolvio el extractor (o que se confirmaron). */
  totalFilas: number;
  resumen: { creadas: number; actualizadas: number; sinCambios: number; errores: number; noEncontradas: number };
  filas: ResultadoFilaImportacionIA[];
  /** Quien leyo la lista (modelo de IA o "falso"); null si se aplicaron filas confirmadas. */
  modelo: string | null;
}
