import { z } from "zod";

// GET /despachos/cotizar (KAN-215): cotizacion referencial del courier desde
// la bodega del proveedor hasta una comuna (ids de GET /comunas).
export const cotizarDespachoQuerySchema = z.object({
  comunaDestino: z.coerce.number().int().positive(),
  proveedorId: z.coerce.number().int().positive(),
  bultos: z.coerce.number().int().min(1).max(200).default(1),
  /** Peso total; sin el, se estima con PESO_POR_BULTO_KG por caja. */
  pesoKg: z.coerce.number().positive().max(5000).optional()
});
export type CotizarDespachoQueryDto = z.infer<typeof cotizarDespachoQuerySchema>;

/** Peso supuesto por caja mientras los productos no tengan peso (kg). */
export const PESO_POR_BULTO_KG = 10;
