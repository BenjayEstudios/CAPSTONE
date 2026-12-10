import type { FastifyRequest, RouteOptions } from "fastify";
import { crearTokenApi, listarTokensApi, revocarTokenApi } from "@cotizapp/application";
import { DrizzleTokenApiRepository, DrizzleUsuarioRepository } from "@cotizapp/infrastructure";
import { criptoIntegracion } from "../../lib/integracion.js";
import { REQUISITO_INTEGRACIONES, requireAuth, requirePermiso } from "../../plugins/auth.js";

// Tokens de API del proveedor (KAN-228), desde su panel con la sesion normal.
// Siempre los de la organizacion de la sesion.
export const guardiasPanelIntegracion = [requireAuth, requirePermiso(REQUISITO_INTEGRACIONES)];

const deps = (request: FastifyRequest) => ({
  tokenApiRepository: new DrizzleTokenApiRepository(request.server.db),
  usuarioRepository: new DrizzleUsuarioRepository(request.server.db),
  cripto: criptoIntegracion
});
const uid = (request: FastifyRequest) => Number(request.auth?.sub);

export const listarTokensRoute: RouteOptions = {
  method: "GET",
  url: "/proveedor/integracion/tokens",
  preHandler: guardiasPanelIntegracion,
  handler: async (request) => listarTokensApi(deps(request))(uid(request))
};

// 201 con el token completo: es la unica vez que se devuelve.
export const crearTokenRoute: RouteOptions = {
  method: "POST",
  url: "/proveedor/integracion/tokens",
  preHandler: guardiasPanelIntegracion,
  handler: async (request, reply) => {
    const r = await crearTokenApi(deps(request))(uid(request), request.body);
    return reply.status(201).header("Cache-Control", "no-store").send(r);
  }
};

export const revocarTokenRoute: RouteOptions = {
  method: "DELETE",
  url: "/proveedor/integracion/tokens/:id",
  preHandler: guardiasPanelIntegracion,
  handler: async (request, reply) => {
    await revocarTokenApi(deps(request))(uid(request), request.params);
    return reply.status(204).send();
  }
};
