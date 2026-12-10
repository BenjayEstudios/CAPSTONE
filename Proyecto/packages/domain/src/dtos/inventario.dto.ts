import { z } from "zod";
import type { ProductoEstado, ProductoUnidad } from "../entities/producto.entity.js";
import type { OfertaEstado } from "./oferta.dto.js";

// Modulo de inventario del proveedor (KAN-230, plan Empresa en vista previa).
// Opcional: el marketplace funciona sin el. Stock en CAJAS, la misma unidad
// que el cupo de la oferta (oferta.cajas_disponibles, KAN-212).

/**
 * entrada: llega mercaderia (+). venta_local: vendio en su local (-).
 * ajuste: conteo fisico, deja el stock en la cifra contada (+/-).
 * venta_cotizapp: la registra el sistema al pagarse una orden (-).
 */
export const TIPOS_MOVIMIENTO_INVENTARIO = ["entrada", "venta_local", "venta_cotizapp", "ajuste"] as const;
export type TipoMovimientoInventario = (typeof TIPOS_MOVIMIENTO_INVENTARIO)[number];
/** Los que registra el proveedor a mano (venta_cotizapp la registra el sistema). */
export const TIPOS_MOVIMIENTO_MANUAL = ["entrada", "venta_local", "ajuste"] as const;
export type TipoMovimientoManual = (typeof TIPOS_MOVIMIENTO_MANUAL)[number];

/** Tope de cajas por movimiento y de stock: el mismo del cupo de la oferta. */
export const MAX_CAJAS_INVENTARIO = 10_000_000;

// EAN-8, UPC-A (12), EAN-13 o GTIN-14: solo digitos. El lector de codigos
// actua como teclado; puede mandar espacios al final.
export const codigoBarrasSchema = z.string().trim().regex(/^\d{8,14}$/, "Codigo invalido: 8 a 14 digitos");

export const codigoBarrasParamSchema = z.object({ codigo: codigoBarrasSchema });

/**
 * Codigos equivalentes, el exacto primero: un lector puede leer como UPC-A
 * (12 digitos) un producto que el catalogo tiene como EAN-13 con un 0
 * adelante, y al reves.
 */
export function codigosEquivalentes(codigo: string): string[] {
  const c = codigo.trim();
  if (c.length === 12) return [c, `0${c}`];
  if (c.length === 13 && c.startsWith("0")) return [c, c.slice(1)];
  return [c];
}

// POST /inventario/movimientos. cantidad en cajas: lo que entra o se vende,
// o en un ajuste la cifra contada (puede ser 0).
export const registrarMovimientoSchema = z
  .object({
    productoId: z.number().int().positive(),
    tipo: z.enum(TIPOS_MOVIMIENTO_MANUAL),
    cantidad: z.number().int().min(0).max(MAX_CAJAS_INVENTARIO),
    nota: z.string().trim().max(160).optional()
  })
  .refine((v) => v.tipo === "ajuste" || v.cantidad >= 1, {
    message: "La cantidad debe ser al menos 1 caja",
    path: ["cantidad"]
  });
export type RegistrarMovimientoDto = z.input<typeof registrarMovimientoSchema>;

export const listarMovimientosQuerySchema = z.object({
  productoId: z.coerce.number().int().positive().optional(),
  limite: z.coerce.number().int().min(1).max(100).default(30)
});

// POST /inventario/productos/:id/igualar-cupo. Sin cajas = el cupo libre
// (stock menos lo reservado por ordenes por pagar).
export const igualarCupoSchema = z.object({
  cajas: z.number().int().min(0).max(MAX_CAJAS_INVENTARIO).optional()
});
export type IgualarCupoDto = z.input<typeof igualarCupoSchema>;

/** Producto del catalogo maestro tal como lo ve el inventario. */
export interface ProductoInventarioDto {
  id: number;
  sku: string;
  ean: string | null;
  nombre: string;
  marca: string | null;
  formato: string | null;
  unidad: ProductoUnidad;
  estado: ProductoEstado;
}

/** Cupo de Cotizapp: la oferta del proveedor para ese producto. */
export interface CupoOfertaDto {
  id: number;
  estado: OfertaEstado;
  /** null = sin cifra ("disponible"). */
  cajasDisponibles: number | null;
  unidadesPorCaja: number | null;
}

/**
 * Una fila del inventario del proveedor. cupoLibre = stock - reservadas
 * (cajas de ordenes por pagar, que siguen en bodega pero ya estan
 * comprometidas). diferencia = cupo de la oferta - cupoLibre: > 0 es cupo
 * sobre el stock real (riesgo de sobreventa). null si no hay oferta o su
 * cupo no tiene cifra.
 */
export interface StockInventarioDto {
  producto: ProductoInventarioDto;
  /** Cajas en bodega. null si el producto todavia no esta en el inventario. */
  cajas: number | null;
  reservadas: number;
  cupoLibre: number | null;
  actualizadoEn: Date | null;
  oferta: CupoOfertaDto | null;
  diferencia: number | null;
}

export interface MovimientoInventarioDto {
  id: number;
  productoId: number;
  producto: string;
  tipo: TipoMovimientoInventario;
  /** Con signo: + entra, - sale. Un ajuste lleva la diferencia contra el conteo. */
  cantidad: number;
  cajasResultantes: number;
  nota: string | null;
  ordenId: number | null;
  /** Nombre de quien lo registro; null si lo registro el sistema. */
  usuario: string | null;
  creadoEn: Date;
}
