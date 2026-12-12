import type { FastifyRequest, RouteOptions } from "fastify";
import { idParamSchema } from "@cotizapp/domain";
import { buscarReembolsosPorCodigo, crearReembolso, devolverConPasarelaDelPago, listarReembolsosAdmin, listarReembolsosOrden } from "@cotizapp/application";
import { DrizzleAdminOrdenesRepository, DrizzleDocumentoTributarioRepository, DrizzleModeracionRepository } from "@cotizapp/infrastructure";
import { logger } from "../../lib/logger.js";
import { pasarelasDe } from "../../lib/pasarela.js";
import { requireAuth, requirePermiso } from "../../plugins/auth.js";

// KAN-120. Devolucion del dinero por la pasarela activa (KAN-148): Webpay y PayPal implementan
// PasarelaPago.devolver; el caso de uso guarda el resultado (ok o error y referencias).
// KAN-233: con varias pasarelas habilitadas se devuelve por la que cobro la orden.
const deps = (request: FastifyRequest) => ({
  documentoRepository: new DrizzleDocumentoTributarioRepository(request.server.db),
  emisorRut: process.env.SII_EMISOR_RUT || undefined,
  // KAN-155: cada reembolso abre un caso de moderacion.
  moderacionRepository: new DrizzleModeracionRepository(request.server.db),
  // KAN-148: si la pasarela sabe devolver (Webpay, PayPal), el reembolso tambien devuelve el dinero.
  devolverDinero: devolverConPasarelaDelPago(pasarelasDe(request.server)),
  pasarelaNombre: request.server.pasarelaPago?.nombre,
  log: (mensaje: string, error?: unknown) => logger.error(mensaje, { error: error instanceof Error ? error.message : String(error) })
});
const uid = (request: FastifyRequest) => Number(request.auth?.sub);
const lectura = [requireAuth, requirePermiso("emitir_reembolso")];
const escritura = [requireAuth, requirePermiso({ codigo: "emitir_reembolso", minimo: "total" })];

export const buscarReembolsoRoute: RouteOptions = {
  method: "GET",
  url: "/reembolsos/buscar",
  preHandler: lectura,
  handler: async (request) => buscarReembolsosPorCodigo(deps(request))(request.query)
};

export const listReembolsosRoute: RouteOptions = {
  method: "GET",
  url: "/ordenes/:id/reembolsos",
  preHandler: lectura,
  handler: async (request) => listarReembolsosOrden(deps(request))(idParamSchema.parse(request.params).id)
};

export const createReembolsoRoute: RouteOptions = {
  method: "POST",
  url: "/ordenes/:id/reembolsos",
  preHandler: escritura,
  handler: async (request, reply) =>
    reply.status(201).send(await crearReembolso(deps(request))(uid(request), idParamSchema.parse(request.params).id, request.body))
};

// Listado del panel (2026-12-12): ?devolucion=devuelto|fallido|manual&tipo=total|parcial&desde=&hasta=&q=&pagina=&tamano=
// Cada reembolso es una nota de credito (DTE 61) con su motivo y la devolucion por pasarela; incluye un resumen del filtro.
export const listReembolsosAdminRoute: RouteOptions = {
  method: "GET",
  url: "/reembolsos",
  preHandler: lectura,
  handler: async (request) =>
    listarReembolsosAdmin({ adminOrdenesRepository: new DrizzleAdminOrdenesRepository(request.server.db) })(request.query)
};

export const reembolsoRoutes: RouteOptions[] = [buscarReembolsoRoute, listReembolsosRoute, createReembolsoRoute, listReembolsosAdminRoute];
