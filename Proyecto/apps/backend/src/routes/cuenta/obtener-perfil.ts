import type { RouteOptions } from "fastify";
import { obtenerPerfilCuenta } from "@cotizapp/application";
import { DrizzleCuentaRepository } from "@cotizapp/infrastructure";
import { requireAuth, requireSesion } from "../../plugins/auth.js";

// "Mi perfil" (2026-12-12): datos del usuario del token, su organizacion y
// sus direcciones. Cualquier sesion vigente (KAN-259: no un proveedor en
// revision ni suspendido).
export const obtenerPerfilCuentaRoute: RouteOptions = {
  method: "GET",
  url: "/cuenta/perfil",
  preHandler: [requireAuth, requireSesion],
  handler: async (request) =>
    obtenerPerfilCuenta({ cuentaRepository: new DrizzleCuentaRepository(request.server.db) })(Number(request.auth?.sub))
};
