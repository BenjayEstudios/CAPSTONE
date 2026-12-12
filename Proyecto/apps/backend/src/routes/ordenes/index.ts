import type { FastifyRequest, RouteOptions } from "fastify";
import { idParamSchema } from "@cotizapp/domain";
import { calificarEnvio, cambiarEstadoEnvioConAviso, listarOrdenes, obtenerOrden, seguimientoEnvio } from "@cotizapp/application";
import { DrizzleCalificacionRepository, DrizzleDespachoRepository, DrizzleOrdenRepository, DrizzleUsuarioRepository } from "@cotizapp/infrastructure";
import { logger } from "../../lib/logger.js";
import { requireAuth, requirePermiso } from "../../plugins/auth.js";
import { listOrdenesAdminRoute } from "./admin-list.js";

const deps = (request: FastifyRequest) => ({
  ordenRepository: new DrizzleOrdenRepository(request.server.db),
  usuarioRepository: new DrizzleUsuarioRepository(request.server.db)
});
const uid = (request: FastifyRequest) => Number(request.auth?.sub);
// El alcance (propias / del proveedor / todas) lo resuelve el caso de uso segun rol y organizacion.
const preHandler = [requireAuth, requirePermiso("ver_ordenes_propias", "ver_todas_ordenes")];

// ?estado=&pagina=&tamano= (KAN-149)
export const listOrdenesRoute: RouteOptions = {
  method: "GET",
  url: "/ordenes",
  preHandler,
  handler: async (request) => listarOrdenes(deps(request))(uid(request), request.query)
};

export const getOrdenRoute: RouteOptions = {
  method: "GET",
  url: "/ordenes/:id",
  preHandler,
  handler: async (request) => obtenerOrden(deps(request))(uid(request), idParamSchema.parse(request.params).id)
};

// Courier (KAN-215): al pasar a "despachado" crea el envio en el courier y
// responde ademas `envioCourier` (codigo de seguimiento), o null si fallo.
const depsCourier = (request: FastifyRequest) => ({
  ...deps(request),
  despachoRepository: new DrizzleDespachoRepository(request.server.db),
  courier: request.server.servicioCourier,
  log: (mensaje: string, error?: unknown) => logger.error(mensaje, { error: error instanceof Error ? error.message : String(error) })
});

// 2026-12-12: despues del cambio, correo al comprador con el estado actual
// (plantilla estado_pedido). Si falla, el cambio queda igual y se audita;
// la respuesta suma `correoComprador`.
export const patchEstadoEnvioRoute: RouteOptions = {
  method: "PATCH",
  url: "/ordenes/envios/:id/estado",
  preHandler,
  handler: async (request) =>
    cambiarEstadoEnvioConAviso({
      ...depsCourier(request),
      crearAlDespachar: request.server.courierCrearAlDespachar,
      servicioCorreo: request.server.servicioCorreo,
      urlPedidos: request.server.ecommerceUrl ? `${request.server.ecommerceUrl.replace(/\/$/, "")}/pedidos` : undefined
    })(
      uid(request),
      idParamSchema.parse(request.params).id,
      request.body
    )
};

// Seguimiento del envio en el courier (KAN-215): comprador dueno, proveedor del envio o admin.
export const seguimientoEnvioRoute: RouteOptions = {
  method: "GET",
  url: "/ordenes/envios/:id/seguimiento",
  preHandler,
  handler: async (request) => seguimientoEnvio(depsCourier(request))(uid(request), idParamSchema.parse(request.params).id)
};

// El comprador califica al proveedor de un envio entregado, una vez (KAN-99).
export const calificarEnvioRoute: RouteOptions = {
  method: "POST",
  url: "/ordenes/envios/:id/calificacion",
  preHandler: [requireAuth, requirePermiso("ver_ordenes_propias")],
  handler: async (request, reply) => {
    const r = await calificarEnvio({
      calificacionRepository: new DrizzleCalificacionRepository(request.server.db),
      usuarioRepository: new DrizzleUsuarioRepository(request.server.db)
    })(uid(request), idParamSchema.parse(request.params).id, request.body);
    return reply.status(201).send(r);
  }
};

export const ordenRoutes: RouteOptions[] = [
  listOrdenesRoute,
  getOrdenRoute,
  patchEstadoEnvioRoute,
  seguimientoEnvioRoute,
  calificarEnvioRoute,
  // Panel de administracion (2026-12-12): listado con filtros.
  listOrdenesAdminRoute
];
