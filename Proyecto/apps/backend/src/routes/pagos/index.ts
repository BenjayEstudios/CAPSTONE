import type { FastifyReply, FastifyRequest, RouteOptions } from "fastify";
import { idParamSchema, type PasarelaPago } from "@cotizapp/domain";
import {
  ErrorAplicacion,
  confirmarRetornoPago,
  emitirDocumentosOrden,
  formularioPago,
  iniciarPago,
  listarMetodosPago,
  notificarOrdenPagada,
  registrarVentasCotizapp
} from "@cotizapp/application";
import { DrizzleDocumentoTributarioRepository, DrizzleInventarioRepository, DrizzleOrdenRepository, DrizzleProveedorRepository, DrizzleUsuarioRepository } from "@cotizapp/infrastructure";
import { avisarVentaPagada } from "../../lib/integracion.js";
import { logger } from "../../lib/logger.js";
import { pasarelaORespaldo, pasarelasDe } from "../../lib/pasarela.js";
import { responderErrorFormularioPago, responderFormularioPago, responderVueltaApp } from "../../lib/paginas-pago.js";
import { requireAuth, requirePermiso } from "../../plugins/auth.js";

// Pago de la orden con Webpay Plus (KAN-95; la pasarela es KAN-148).
// 1. POST /ordenes/:id/pago -> { urlPago, token }: el ecommerce envia token_ws a urlPago.
// 2. Webpay devuelve al comprador a /pagos/webpay/retorno (GET o POST de formulario).
// 3. El retorno confirma, marca la orden y redirige al ecommerce con el resultado.
//
// Desde la app mobile (body con urlRetorno "cotizapp://app/..."):
// - la return_url de la pasarela lleva ?origen=app (sin columnas nuevas);
// - la app abre GET /pagos/webpay/ir?token_ws=... en el navegador, que arma el
//   formulario POST a Webpay (PayPal es GET: la app abre urlPago);
// - el retorno con origen=app responde una pagina con el resultado y el boton
//   "Volver a Cotizapp" (cotizapp://app/comprador/pedidos/<id>/pago, armado
//   aca, nunca el urlRetorno del cliente). Igual con PayPal (su retorno lleva
//   el mismo ?origen=app).
//
// KAN-233: con varias pasarelas habilitadas (PASARELAS=webpay,paypal) el body
// de POST /ordenes/:id/pago puede traer `pasarela` (GET /pagos/metodos lista
// las habilitadas). Cada pasarela vuelve a su ruta: PayPal a
// /pagos/paypal/retorno; Webpay y la simulada a /pagos/webpay/retorno. Cada
// retorno confirma con la pasarela que inicio el pago de la orden.

export const RUTA_RETORNO_WEBPAY = "/pagos/webpay/retorno";
export const RUTA_RETORNO_PAYPAL = "/pagos/paypal/retorno";
export const RUTA_IR_WEBPAY = "/pagos/webpay/ir";
/** Parametro fijo de la return_url que marca un pago iniciado desde la app. */
export const MARCA_ORIGEN_APP = "origen=app";

export const iniciarPagoRoute: RouteOptions = {
  method: "POST",
  url: "/ordenes/:id/pago",
  preHandler: [requireAuth, requirePermiso("ver_ordenes_propias")],
  handler: async (request, reply) => {
    const urlRetorno = (pasarela: string) => request.server.publicBaseUrl + (pasarela === "paypal" ? RUTA_RETORNO_PAYPAL : RUTA_RETORNO_WEBPAY);
    const r = await iniciarPago({
      ordenRepository: new DrizzleOrdenRepository(request.server.db),
      usuarioRepository: new DrizzleUsuarioRepository(request.server.db),
      pasarela: request.server.pasarelaPago,
      pasarelas: pasarelasDe(request.server),
      urlRetorno,
      urlRetornoApp: (pasarela) => `${urlRetorno(pasarela)}?${MARCA_ORIGEN_APP}`
    })(Number(request.auth?.sub), idParamSchema.parse(request.params).id, request.body);
    return reply.status(201).send(r);
  }
};

/** GET /pagos/metodos (KAN-233, publico): pasarelas habilitadas para el checkout, con su nombre visible. */
export const metodosPagoRoute: RouteOptions = {
  method: "GET",
  url: "/pagos/metodos",
  handler: async (request) => listarMetodosPago(pasarelasDe(request.server))
};

async function retorno(request: FastifyRequest, reply: FastifyReply, pasarelaRuta: PasarelaPago, datosPasarela?: unknown) {
  const db = request.server.db;
  const datos = datosPasarela ?? (request.method === "POST" ? request.body : request.query);
  const r = await confirmarRetornoPago({
    ordenRepository: new DrizzleOrdenRepository(db),
    pasarela: pasarelaRuta,
    pasarelas: pasarelasDe(request.server),
    // Boleta o factura y guias de despacho (DTE simulados, KAN-153).
    alAprobar: async (ordenId) => {
      await emitirDocumentosOrden({ documentoRepository: new DrizzleDocumentoTributarioRepository(db), emisorRut: process.env.SII_EMISOR_RUT || undefined })(ordenId);
    },
    // Correos de confirmacion al comprador y aviso a cada proveedor (KAN-156).
    // Despues, el aviso por webhook a los proveedores con integracion (KAN-228):
    // encola y envia sin esperar la red del proveedor; nunca lanza. Va en
    // finally para que se encole aunque fallen los correos.
    alPagar: async (ordenId) => {
      try {
        return await notificarOrdenPagada({
          ordenRepository: new DrizzleOrdenRepository(db),
          usuarioRepository: new DrizzleUsuarioRepository(db),
          proveedorRepository: new DrizzleProveedorRepository(db),
          servicioCorreo: request.server.servicioCorreo,
          urlPanelProveedor: `${request.server.ecommerceUrl.replace(/\/$/, "")}/proveedor/ventas`,
          // Boton "Ver mi pedido" del correo al comprador (solo el enlace; el pago no cambia).
          urlPedidos: `${request.server.ecommerceUrl.replace(/\/$/, "")}/pedidos`,
          log: (mensaje, error) => logger.error(mensaje, { error: error instanceof Error ? error.message : String(error) })
        })(ordenId);
      } finally {
        await avisarVentaPagada(request.server)(ordenId);
      }
    },
    // Venta por Cotizapp en el inventario de los proveedores que lo llevan (KAN-230). Nunca lanza.
    alDescontarInventario: (ordenId) =>
      registrarVentasCotizapp({
        inventarioRepository: new DrizzleInventarioRepository(db),
        log: (mensaje, error) => logger.error(mensaje, { error: error instanceof Error ? error.message : String(error) })
      })(ordenId),
    log: (mensaje, error) => logger.error(mensaje, { error: error instanceof Error ? error.message : String(error) })
  })(datos);
  // Pago iniciado desde la app: pagina con el resultado y vuelta a la app.
  if ((request.query as { origen?: unknown } | undefined)?.origen === "app") {
    return responderVueltaApp(reply, r.ordenId, r.resultado);
  }
  const base = request.server.ecommerceUrl.replace(/\/$/, "");
  const destino = r.ordenId
    ? `${base}/checkout/resultado?orden=${r.ordenId}&pago=${r.resultado}`
    : `${base}/carro?pago=${r.resultado}`;
  // 303: el navegador sigue con GET aunque Webpay haya llegado por POST.
  return reply.redirect(destino, 303);
}

// Publica: la llama el navegador del comprador al volver de Webpay.
// Con una sola pasarela habilitada (webpay o simulada) la de la ruta es esa, como antes.
const retornoWebpay = (request: FastifyRequest, reply: FastifyReply) => retorno(request, reply, pasarelaORespaldo(request.server, "webpay"));
export const retornoWebpayGetRoute: RouteOptions = { method: "GET", url: RUTA_RETORNO_WEBPAY, handler: retornoWebpay };
export const retornoWebpayPostRoute: RouteOptions = { method: "POST", url: RUTA_RETORNO_WEBPAY, handler: retornoWebpay };

/**
 * PayPal vuelve con GET ?token=<id de la orden de PayPal>&PayerID=... si el
 * comprador aprobo, o con resultado=cancelado (lo agrega el adaptador a la
 * cancel_url) si anulo. Se traduce a la forma que entiende confirmarRetornoPago
 * (token_ws = confirmar; TBK_TOKEN = anulado).
 */
export function datosRetornoPayPal(query: unknown): { token_ws?: string; TBK_TOKEN?: string } {
  const q = (query ?? {}) as { token?: unknown; resultado?: unknown };
  const token = typeof q.token === "string" && q.token ? q.token : undefined;
  if (!token) return {};
  return q.resultado === "cancelado" ? { TBK_TOKEN: token } : { token_ws: token };
}

export const retornoPayPalRoute: RouteOptions = {
  method: "GET",
  url: RUTA_RETORNO_PAYPAL,
  handler: (request, reply) => retorno(request, reply, pasarelaORespaldo(request.server, "paypal"), datosRetornoPayPal(request.query))
};

/**
 * Publica (la abre el navegador desde la app): formulario auto-enviado que
 * hace el POST de token_ws a Webpay, como NavegadorPasarela en el ecommerce.
 * Solo para el token vigente de una orden pendiente; si no, pagina de error.
 */
export const irAWebpayRoute: RouteOptions = {
  method: "GET",
  url: RUTA_IR_WEBPAY,
  handler: async (request, reply) => {
    try {
      const { accion, token } = await formularioPago({
        ordenRepository: new DrizzleOrdenRepository(request.server.db),
        pasarela: pasarelaORespaldo(request.server, "webpay"),
        pasarelas: pasarelasDe(request.server)
      })(request.query);
      return responderFormularioPago(reply, accion, token);
    } catch (err) {
      if (err instanceof ErrorAplicacion) return responderErrorFormularioPago(reply, err.statusCode, err.message);
      throw err;
    }
  }
};

export const pagoRoutes: RouteOptions[] = [metodosPagoRoute, iniciarPagoRoute, retornoWebpayGetRoute, retornoWebpayPostRoute, retornoPayPalRoute, irAWebpayRoute];
