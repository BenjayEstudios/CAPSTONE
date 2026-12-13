import type { FastifyRequest, RouteOptions } from "fastify";
import { idParamSchema } from "@cotizapp/domain";
import { anularLineasVenta, detalleVentaProveedor, devolverConPasarelaDelPago, resumenVentasProveedor } from "@cotizapp/application";
import {
  DrizzleDocumentoTributarioRepository,
  DrizzleModeracionRepository,
  DrizzleOrdenRepository,
  DrizzleUsuarioRepository
} from "@cotizapp/infrastructure";
import { logger } from "../../lib/logger.js";
import { pasarelasDe } from "../../lib/pasarela.js";
import { requireAuth, requirePermiso } from "../../plugins/auth.js";

// Ordenes de venta del proveedor (2026-12-12, revision para la presentacion):
// resumen para el badge y el aviso de nueva orden, detalle completo de un
// envio y anulacion de lineas con reembolso. Mismo permiso que
// GET /proveedor/ventas; un proveedor en revision recibe 403 (requirePermiso).
// Contrato: docs/desarrollo/API-ORDENES-PROVEEDOR.md.
const preHandler = [requireAuth, requirePermiso("ver_ordenes_propias")];
const uid = (request: FastifyRequest) => Number(request.auth?.sub);
const log = (mensaje: string, error?: unknown) => logger.error(mensaje, { error: error instanceof Error ? error.message : String(error) });
const deps = (request: FastifyRequest) => ({
  ordenRepository: new DrizzleOrdenRepository(request.server.db),
  usuarioRepository: new DrizzleUsuarioRepository(request.server.db)
});

export const resumenVentasRoute: RouteOptions = {
  method: "GET",
  url: "/proveedor/ventas/resumen",
  preHandler,
  handler: async (request) => resumenVentasProveedor(deps(request))(uid(request))
};

export const detalleVentaRoute: RouteOptions = {
  method: "GET",
  url: "/proveedor/ventas/:id",
  preHandler,
  handler: async (request) => detalleVentaProveedor(deps(request))(uid(request), idParamSchema.parse(request.params).id)
};

// Reembolso por el flujo de /ordenes/:id/reembolsos (nota de credito + pasarela del pago) y correo al comprador.
export const anularLineasRoute: RouteOptions = {
  method: "POST",
  url: "/proveedor/ventas/:id/anular",
  preHandler,
  handler: async (request, reply) => {
    const r = await anularLineasVenta({
      ...deps(request),
      documentoRepository: new DrizzleDocumentoTributarioRepository(request.server.db),
      emisorRut: process.env.SII_EMISOR_RUT || undefined,
      moderacionRepository: new DrizzleModeracionRepository(request.server.db),
      devolverDinero: devolverConPasarelaDelPago(pasarelasDe(request.server)),
      pasarelaNombre: request.server.pasarelaPago?.nombre,
      servicioCorreo: request.server.servicioCorreo,
      urlPedidos: request.server.ecommerceUrl ? `${request.server.ecommerceUrl.replace(/\/$/, "")}/pedidos` : undefined,
      log
    })(uid(request), idParamSchema.parse(request.params).id, request.body);
    return reply.status(201).send(r);
  }
};

export const ventasProveedorRoutes: RouteOptions[] = [resumenVentasRoute, detalleVentaRoute, anularLineasRoute];
