import type { FastifyRequest, RouteOptions } from "fastify";
import {
  configurarWebhook,
  enviarEventoPruebaWebhook,
  listarEntregasWebhook,
  obtenerWebhook,
  regenerarSecretoWebhook
} from "@cotizapp/application";
import { DrizzleUsuarioRepository, DrizzleWebhookProveedorRepository } from "@cotizapp/infrastructure";
import { criptoIntegracion, depsAvisoVenta } from "../../lib/integracion.js";
import { guardiasPanelIntegracion } from "./tokens.js";

// Webhook de aviso de venta (KAN-228), desde el panel del proveedor.
const deps = (request: FastifyRequest) => ({
  webhookRepository: new DrizzleWebhookProveedorRepository(request.server.db),
  usuarioRepository: new DrizzleUsuarioRepository(request.server.db),
  cripto: criptoIntegracion,
  permitirHttp: request.server.webhookPermitirRedLocal
});
const uid = (request: FastifyRequest) => Number(request.auth?.sub);

export const obtenerWebhookRoute: RouteOptions = {
  method: "GET",
  url: "/proveedor/integracion/webhook",
  preHandler: guardiasPanelIntegracion,
  handler: async (request, reply) => reply.header("Cache-Control", "no-store").send(await obtenerWebhook(deps(request))(uid(request)))
};

// { url, activo? }: crea o cambia. El secreto se genera la primera vez.
export const configurarWebhookRoute: RouteOptions = {
  method: "PUT",
  url: "/proveedor/integracion/webhook",
  preHandler: guardiasPanelIntegracion,
  handler: async (request, reply) =>
    reply.header("Cache-Control", "no-store").send(await configurarWebhook(deps(request))(uid(request), request.body))
};

export const regenerarSecretoRoute: RouteOptions = {
  method: "POST",
  url: "/proveedor/integracion/webhook/secreto",
  preHandler: guardiasPanelIntegracion,
  handler: async (request, reply) => reply.header("Cache-Control", "no-store").send(await regenerarSecretoWebhook(deps(request))(uid(request)))
};

// Envia un evento "prueba" en el momento y devuelve como le fue.
export const pruebaWebhookRoute: RouteOptions = {
  method: "POST",
  url: "/proveedor/integracion/webhook/prueba",
  preHandler: guardiasPanelIntegracion,
  handler: async (request) =>
    enviarEventoPruebaWebhook({
      usuarioRepository: new DrizzleUsuarioRepository(request.server.db),
      ...depsAvisoVenta(request.server.db, request.server.emisorWebhook)
    })(uid(request))
};

export const entregasWebhookRoute: RouteOptions = {
  method: "GET",
  url: "/proveedor/integracion/webhook/entregas",
  preHandler: guardiasPanelIntegracion,
  handler: async (request) => listarEntregasWebhook(deps(request))(uid(request))
};
