import { z } from "zod";
import { PASARELAS_PAGO } from "../services/pasarela-pago.js";

export const ORDEN_ESTADOS = ["pendiente_pago", "pagada", "en_preparacion", "despachada", "entregada", "reembolsada"] as const;
export const ORDEN_ENVIO_ESTADOS = ["por_despachar", "en_preparacion", "listo_retiro", "despachado", "entregado", "cancelado"] as const;

// ?estado= filtra por estado de la orden (cliente/admin) o del envio (proveedor); el caso de uso valida segun el perfil.
export const listarOrdenesQuerySchema = z.object({
  estado: z.string().trim().min(1).max(30).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  tamano: z.coerce.number().int().min(1).max(100).default(20)
});
export type ListarOrdenesQueryDto = z.infer<typeof listarOrdenesQuerySchema>;

// GET /proveedor/ventas (KAN-105): los envios del proveedor, filtrables por estado del envio.
export const listarVentasQuerySchema = z.object({
  estado: z.enum(ORDEN_ENVIO_ESTADOS).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  tamano: z.coerce.number().int().min(1).max(100).default(20)
});
export type ListarVentasQueryDto = z.infer<typeof listarVentasQuerySchema>;

// GET /proveedor/clientes (KAN-106).
export const listarClientesQuerySchema = z.object({
  pagina: z.coerce.number().int().min(1).default(1),
  tamano: z.coerce.number().int().min(1).max(100).default(50)
});

export const cambiarEstadoEnvioSchema = z.object({ estado: z.enum(ORDEN_ENVIO_ESTADOS) });
export type CambiarEstadoEnvioDto = z.infer<typeof cambiarEstadoEnvioSchema>;

// POST /ordenes/:id/pago (KAN-95). Hoy solo "tarjeta" pasa por la pasarela
// (Webpay: credito, debito y prepago); transferencia y linea de credito
// responden 409 MEDIO_PAGO_NO_DISPONIBLE (ver DECISIONES-ABIERTAS).
export const MEDIOS_PAGO = ["tarjeta", "transferencia", "linea_credito"] as const;
/** urlRetorno que marca un pago iniciado desde la app mobile (enlace profundo). */
export const PREFIJO_RETORNO_APP = "cotizapp://app/";
export const iniciarPagoSchema = z.object({
  medioPago: z.enum(MEDIOS_PAGO).default("tarjeta"),
  // Solo sirve para saber si el pago viene de la app (empieza con
  // PREFIJO_RETORNO_APP). El backend nunca redirige a este valor; uno invalido
  // se ignora en vez de rechazar el pago.
  urlRetorno: z.string().max(500).optional().catch(undefined),
  // KAN-233: pasarela elegida por el comprador. Sin ella, la por defecto (la
  // primera habilitada). Un codigo desconocido es 400 VALIDACION; uno conocido
  // pero no habilitado, 400 PASARELA_NO_HABILITADA (lo decide el caso de uso).
  pasarela: z.enum(PASARELAS_PAGO).optional()
});
export type IniciarPagoDto = z.infer<typeof iniciarPagoSchema>;

// GET /pagos/webpay/ir?token_ws=... (mobile): el token de la transaccion que
// se reenvia por formulario a Webpay. Solo letras, digitos, "-" y "_": se
// escribe en HTML (Webpay: 64 hex; la pasarela simulada: sim-<uuid>).
export const irAPagoSchema = z.object({ token_ws: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/) });
export type IrAPagoDto = z.infer<typeof irAPagoSchema>;

// Lo que la pasarela devuelve al comprador en la URL de retorno (Webpay Plus):
// token_ws en el flujo normal (aprobado o rechazado); TBK_TOKEN si el
// comprador anulo; solo TBK_ORDEN_COMPRA/TBK_ID_SESION si se agoto el tiempo.
export const retornoWebpaySchema = z.object({
  token_ws: z.string().trim().min(1).max(64).optional(),
  TBK_TOKEN: z.string().trim().min(1).max(64).optional(),
  TBK_ORDEN_COMPRA: z.string().trim().min(1).max(26).optional(),
  TBK_ID_SESION: z.string().trim().min(1).max(61).optional()
});
export type RetornoWebpayDto = z.infer<typeof retornoWebpaySchema>;
