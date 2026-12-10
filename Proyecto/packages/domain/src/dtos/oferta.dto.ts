import { z } from "zod";
import type { ProductoUnidad } from "../entities/producto.entity.js";

// Ofertas del proveedor (KAN-146): una por producto x proveedor. Siempre se
// opera sobre las ofertas de la organizacion de la sesion.

export const OFERTA_ESTADOS = ["borrador", "publicada", "pausada"] as const;
export type OfertaEstado = (typeof OFERTA_ESTADOS)[number];
export const MODALIDADES_ENTREGA = ["despacho", "retiro", "ambos"] as const;
export type ModalidadEntrega = (typeof MODALIDADES_ENTREGA)[number];

/**
 * Precio por mayor (KAN-212): precioUnitario de una oferta es el precio de UNA
 * CAJA (el formato mayorista) y la cantidad del carro y de la orden va en
 * cajas. Para comparar proveedores con cajas de distinto tamano se usa el
 * precio por unidad. Una oferta sin unidades por caja (o con 0) vende de a 1.
 */
export function unidadesDeCaja(unidadesPorCaja: number | null | undefined): number {
  return unidadesPorCaja && unidadesPorCaja > 0 ? unidadesPorCaja : 1;
}

/** Precio de una unidad de la caja, redondeado al peso: 49960 por caja de 4 -> 12490. */
export function precioPorUnidad(precioCaja: number, unidadesPorCaja: number | null | undefined): number {
  return Math.round(precioCaja / unidadesDeCaja(unidadesPorCaja));
}

/** Rangos [min, max] de los campos enteros de una oferta. Los usa tambien la importacion desde Excel (KAN-227). */
export const LIMITES_OFERTA = {
  precioUnitario: [1, 100_000_000],
  unidadesPorCaja: [1, 10_000],
  cajasDisponibles: [0, 10_000_000],
  minimoCompra: [1, 10_000],
  plazoHoras: [1, 720]
} as const satisfies Record<string, readonly [number, number]>;

const entero = ([min, max]: readonly [number, number]) => z.number().int().min(min).max(max);
const camposOferta = {
  precioUnitario: entero(LIMITES_OFERTA.precioUnitario),
  unidadesPorCaja: entero(LIMITES_OFERTA.unidadesPorCaja).nullable().optional(),
  cajasDisponibles: entero(LIMITES_OFERTA.cajasDisponibles).nullable().optional(),
  // Minimo de compra en CAJAS, la misma unidad que la cantidad del carro (KAN-212).
  minimoCompra: entero(LIMITES_OFERTA.minimoCompra).nullable().optional(),
  plazoHoras: entero(LIMITES_OFERTA.plazoHoras).nullable().optional(),
  modalidadEntrega: z.enum(MODALIDADES_ENTREGA),
  notasCliente: z.string().trim().max(240).nullable().optional()
};

// POST /ofertas. estado: "publicada" (default) o "borrador" para dejarla lista sin mostrarla.
export const crearOfertaSchema = z.object({
  productoId: entero([1, Number.MAX_SAFE_INTEGER]),
  ...camposOferta,
  estado: z.enum(["borrador", "publicada"]).default("publicada")
});
export type CrearOfertaDto = z.input<typeof crearOfertaSchema>;

// PATCH /ofertas/:id. motivo (opcional) queda en oferta_precio_historial.
export const actualizarOfertaSchema = z
  .object({
    precioUnitario: camposOferta.precioUnitario.optional(),
    unidadesPorCaja: camposOferta.unidadesPorCaja,
    cajasDisponibles: camposOferta.cajasDisponibles,
    minimoCompra: camposOferta.minimoCompra,
    plazoHoras: camposOferta.plazoHoras,
    modalidadEntrega: camposOferta.modalidadEntrega.optional(),
    notasCliente: camposOferta.notasCliente,
    estado: z.enum(["publicada", "pausada"]).optional(),
    motivo: z.string().trim().min(1).max(120).optional()
  })
  .refine((v) => Object.entries(v).some(([k, x]) => k !== "motivo" && x !== undefined), {
    message: "Indica al menos un campo a modificar"
  });
export type ActualizarOfertaDto = z.input<typeof actualizarOfertaSchema>;

export const listarMisOfertasQuerySchema = z.object({
  estado: z.enum(OFERTA_ESTADOS).optional(),
  q: z.string().trim().min(1).max(100).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  tamano: z.coerce.number().int().min(1).max(100).default(20)
});

export const productosDisponiblesQuerySchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  categoriaId: z.coerce.number().int().positive().optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  tamano: z.coerce.number().int().min(1).max(100).default(20)
});

/** Oferta tal como la ve su proveedor, con los datos del producto. */
export interface OfertaProveedorDto {
  id: number;
  productoId: number;
  proveedorId: number;
  /** Precio de una caja (KAN-212). */
  precioUnitario: number;
  /** precioUnitario / unidadesPorCaja, redondeado. Aditivo (KAN-212). */
  precioPorUnidad: number;
  unidadesPorCaja: number | null;
  cajasDisponibles: number | null;
  cajasIniciales: number | null;
  /** Minimo de compra en cajas (KAN-212). */
  minimoCompra: number | null;
  plazoHoras: number | null;
  modalidadEntrega: ModalidadEntrega;
  notasCliente: string | null;
  estado: OfertaEstado;
  actualizadaEn: Date;
  producto: {
    id: number;
    sku: string;
    /** EAN del producto. Aditivo (KAN-228): la API de integracion identifica ofertas por SKU o EAN. */
    ean?: string | null;
    nombre: string;
    formato: string | null;
    unidad: ProductoUnidad;
    /** Contenido del formato (5 para un bidon de 5 L): precio por kg/L. Aditivo (KAN-103). */
    contenido: number | null;
    precioReferencia: number | null;
    /** Tope sobre la referencia, en %: para avisar antes de publicar. Aditivo (KAN-103). */
    topeSobreReferenciaPct: number | null;
    /**
     * URL de la imagen principal del producto (la de menor orden si ninguna es
     * principal), o null si no tiene. Aditivo (KAN-229): la app la muestra en
     * "Mis ofertas". Mismo criterio que imagenUrl del catalogo.
     */
    imagenUrl?: string | null;
  };
}

/**
 * Posicion de una oferta publicada del proveedor frente a las demas ofertas
 * visibles del mismo producto (GET /ofertas/comparacion, KAN-104). Visible =
 * oferta publicada de un proveedor activo, como en el catalogo publico.
 */
export interface ComparacionOfertaDto {
  ofertaId: number;
  productoId: number;
  producto: string;
  formato: string | null;
  /** Precio de mi caja. */
  miPrecio: number;
  /** 1 = el mas barato POR UNIDAD (KAN-212): las cajas pueden ser de distinto tamano. Los empates comparten posicion. */
  posicion: number;
  /** Ofertas visibles del producto, incluida la mia. */
  total: number;
  /** El precio por unidad mas bajo llevado a mi caja: lo que costaria mi caja a ese precio (KAN-212). */
  precioMasBajo: number;
  /** miPrecio - precioMasBajo (0 si soy el mas barato). */
  diferencia: number;
  /** Aditivos (KAN-212): las unidades de mi caja (1 si la oferta no las declara) y la misma comparacion por unidad. */
  unidadesPorCaja: number;
  miPrecioPorUnidad: number;
  precioMasBajoPorUnidad: number;
  diferenciaPorUnidad: number;
  /**
   * Aditivo (KAN-213): si mi precio por unidad supera al mas barato por mas
   * del umbral (el mayor entre $1.000 y 5 % del mas barato), el umbral
   * aplicado y la diferencia en %. null si no hay alerta.
   */
  alerta: { umbral: number; diferenciaPct: number } | null;
}

/** La comparacion tal como sale del repositorio: la alerta la calcula el caso de uso. */
export type ComparacionOfertaBase = Omit<ComparacionOfertaDto, "alerta">;

/**
 * Alerta de GET /alertas/proveedor (KAN-213): una oferta publicada mia cuyo
 * precio por unidad supera al mas barato del mismo producto por mas del
 * umbral. No dice que proveedor es el mas barato. La oferta se sigue
 * mostrando en el comparador: solo se avisa.
 */
export interface AlertaPrecioCompetenciaDto {
  ofertaId: number;
  productoId: number;
  producto: string;
  formato: string | null;
  unidadesPorCaja: number;
  /** Precio de mi caja. */
  miPrecio: number;
  miPrecioPorUnidad: number;
  precioMasBajoPorUnidad: number;
  diferenciaPorUnidad: number;
  /** diferenciaPorUnidad / precioMasBajoPorUnidad, en %, con un decimal. */
  diferenciaPct: number;
  /** Umbral por unidad que se aplico. */
  umbral: number;
  posicion: number;
  total: number;
}

/** Una fila de oferta_precio_historial (GET /ofertas/:id/historial, KAN-103). */
export interface CambioOfertaDto {
  id: number;
  precioAnterior: number | null;
  precioNuevo: number | null;
  cajasAnteriores: number | null;
  cajasNuevas: number | null;
  motivo: string | null;
  cambiadoPor: string | null;
  cambiadoEn: Date;
}

/**
 * Si el precio supera el tope sobre la referencia: el caso de moderacion
 * abierto. La referencia es por unidad (por formato), asi que se compara el
 * precio por unidad de la caja (KAN-212).
 */
export interface RevisionPrecioDto {
  casoId: number;
  /** Por unidad. */
  precioReferencia: number;
  topePct: number;
  /** Maximo por unidad sin revision. */
  precioMaximo: number;
  /** Aditivos (KAN-212): el precio por unidad evaluado y el maximo llevado a la caja de la oferta. */
  precioPorUnidad: number;
  precioMaximoPorCaja: number;
}

export interface ResultadoOfertaDto {
  oferta: OfertaProveedorDto;
  revisionPrecio: RevisionPrecioDto | null;
}

/** Producto publicado al que el proveedor todavia no le asigno oferta (KAN-102). */
export interface ProductoDisponibleDto {
  id: number;
  sku: string;
  nombre: string;
  marca: string | null;
  formato: string | null;
  unidad: ProductoUnidad;
  /** Contenido del formato en la unidad (5 para un bidon de 5 L); null si no se declaro. Aditivo (KAN-102). */
  contenido: number | null;
  categoriaId: number;
  precioReferencia: number | null;
  topeSobreReferenciaPct: number | null;
}
