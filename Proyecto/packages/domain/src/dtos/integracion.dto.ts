import { z } from "zod";
import type { OfertaEstado } from "./oferta.dto.js";

// API para proveedores (KAN-228): el proveedor se conecta a Cotizapp con un
// token que emite Cotizapp (nunca pedimos las claves de su sistema), actualiza
// cupo, precio y estado de sus ofertas y recibe un webhook por cada venta.
// Ver docs/desarrollo/API-PARA-PROVEEDORES.md.

/** Prefijo reconocible de los tokens de API ("ctz_" + 43 caracteres base64url). */
export const PREFIJO_TOKEN_API = "ctz_";
/** Formato exacto de un token: se rechaza sin ir a la base si no calza. */
export const FORMATO_TOKEN_API = /^ctz_[A-Za-z0-9_-]{43}$/;
/** Caracteres del token que se guardan y muestran para reconocerlo ("ctz_" + 8). */
export const LARGO_PREFIJO_VISIBLE = 12;
/** Tokens activos (no revocados) por organizacion. */
export const MAX_TOKENS_ACTIVOS = 10;

// ---- Tokens (panel del proveedor, con su sesion normal)

export const crearTokenApiSchema = z.object({
  nombre: z.string().trim().min(1).max(80)
});
export type CrearTokenApiDto = z.input<typeof crearTokenApiSchema>;

/** Un token tal como se lista: nunca el secreto, solo su prefijo visible. */
export interface TokenApiDto {
  id: number;
  nombre: string;
  /** Los primeros caracteres del token ("ctz_Ab12Cd34"), para reconocerlo. */
  prefijo: string;
  creadoEn: Date;
  /** Nombre de quien lo creo. */
  creadoPor: string | null;
  ultimoUsoEn: Date | null;
  revocadoEn: Date | null;
  estado: "activo" | "revocado";
}

/** Respuesta de crear: el token completo, que se muestra UNA sola vez. */
export interface TokenApiCreadoDto extends TokenApiDto {
  token: string;
}

// ---- Webhook (aviso de cada venta)

export const EVENTOS_WEBHOOK = ["venta.pagada", "prueba"] as const;
export type EventoWebhook = (typeof EVENTOS_WEBHOOK)[number];

export const ESTADOS_ENTREGA_WEBHOOK = ["pendiente", "enviando", "entregada", "fallida"] as const;
export type EstadoEntregaWebhook = (typeof ESTADOS_ENTREGA_WEBHOOK)[number];

/**
 * PUT del webhook. La URL debe ser https (el adaptador ademas rechaza
 * direcciones de red local salvo que el ambiente lo permita para desarrollo).
 */
export const configurarWebhookSchema = z.object({
  url: z
    .string()
    .trim()
    .url()
    .max(500)
    .refine((u) => /^https?:\/\//i.test(u), { message: "La URL debe empezar con https://" }),
  activo: z.boolean().default(true)
});
export type ConfigurarWebhookDto = z.input<typeof configurarWebhookSchema>;

export interface WebhookProveedorDto {
  url: string;
  /** Secreto con el que se firma cada envio (HMAC-SHA256). Lo ve el proveedor en su panel. */
  secreto: string;
  activo: boolean;
  actualizadoEn: Date;
}

/** Una entrega del webhook tal como la ve el proveedor en su panel. */
export interface EntregaWebhookDto {
  id: number;
  evento: EventoWebhook;
  ordenId: number | null;
  estado: EstadoEntregaWebhook;
  intentos: number;
  proximoIntentoEn: Date | null;
  ultimoCodigoHttp: number | null;
  ultimoError: string | null;
  entregadaEn: Date | null;
  creadaEn: Date;
}

/** Linea de la venta para el proveedor: solo sus productos. */
export interface LineaVentaWebhook {
  productoId: number;
  sku: string;
  ean: string | null;
  producto: string;
  formato: string | null;
  ofertaId: number;
  cajas: number;
  precioPorCaja: number;
  total: number;
}

/**
 * Cuerpo del evento venta.pagada. Solo lo que el proveedor necesita para
 * preparar y despachar su parte: sin nombre, correo, telefono ni RUT del
 * comprador, ni las lineas de otros proveedores. La direccion completa la ve
 * en su panel (Ordenes), con su sesion.
 */
export interface EventoVentaPagada {
  id: string;
  evento: "venta.pagada";
  creadoEn: string;
  datos: {
    ordenId: number;
    folio: string;
    envioId: number;
    pagadaEn: string;
    modalidad: "despacho" | "retiro";
    /** Comuna de despacho (o del punto de retiro). */
    comuna: string | null;
    region: string | null;
    plazoHoras: number | null;
    lineas: LineaVentaWebhook[];
    /** Suma de las lineas de este proveedor. */
    subtotal: number;
    costoDespacho: number;
    moneda: "CLP";
  };
}

// ---- API de integracion (autenticada con el token)

export const listarOfertasIntegracionQuerySchema = z.object({
  estado: z.enum(["borrador", "publicada", "pausada"]).optional(),
  q: z.string().trim().min(1).max(100).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  tamano: z.coerce.number().int().min(1).max(100).default(50)
});

/** Oferta como la ve la API de integracion: con el SKU y EAN del producto. */
export interface OfertaIntegracionDto {
  ofertaId: number;
  productoId: number;
  sku: string;
  ean: string | null;
  producto: string;
  formato: string | null;
  unidadesPorCaja: number | null;
  /** Precio de UNA caja (KAN-212). */
  precioPorCaja: number;
  /** Cupo Cotizapp: cajas que el proveedor asigna a la venta online. null = disponible sin cifra. */
  cajasDisponibles: number | null;
  estado: OfertaEstado;
  actualizadaEn: Date;
}

export const MAX_OFERTAS_POR_LOTE = 100;

/**
 * Un cambio del lote. La oferta se identifica con UNO de ofertaId, sku o ean
 * (sku y ean son del producto del catalogo maestro). Al menos un cambio.
 */
export const cambioOfertaIntegracionSchema = z
  .object({
    ofertaId: z.number().int().positive().optional(),
    sku: z.string().trim().min(1).max(24).optional(),
    ean: z.string().trim().regex(/^\d{8,14}$/, "El EAN son 8 a 14 digitos").optional(),
    cajasDisponibles: z.number().int().min(0).max(10_000_000).nullable().optional(),
    precioPorCaja: z.number().int().min(1).max(100_000_000).optional(),
    estado: z.enum(["publicada", "pausada"]).optional(),
    motivo: z.string().trim().min(1).max(80).optional()
  })
  .refine((c) => [c.ofertaId, c.sku, c.ean].filter((v) => v !== undefined).length === 1, {
    message: "Identifica la oferta con uno (y solo uno) de ofertaId, sku o ean"
  })
  .refine((c) => c.cajasDisponibles !== undefined || c.precioPorCaja !== undefined || c.estado !== undefined, {
    message: "Indica al menos uno de cajasDisponibles, precioPorCaja o estado"
  });
export type CambioOfertaIntegracionDto = z.input<typeof cambioOfertaIntegracionSchema>;

export const actualizarOfertasLoteSchema = z.object({
  ofertas: z.array(z.unknown()).min(1).max(MAX_OFERTAS_POR_LOTE)
});

/** Resultado de cada cambio del lote, en el mismo orden en que llego. */
export type ResultadoCambioIntegracion =
  | { indice: number; ok: true; oferta: OfertaIntegracionDto; revisionPrecio: { casoId: number } | null }
  | { indice: number; ok: false; error: { code: string; message: string } };
