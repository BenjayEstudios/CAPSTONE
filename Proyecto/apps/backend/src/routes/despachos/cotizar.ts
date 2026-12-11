import type { RouteOptions } from "fastify";
import { cotizarDespacho } from "@cotizapp/application";
import { DrizzleDespachoRepository } from "@cotizapp/infrastructure";
import { requireAuth, requireSesion } from "../../plugins/auth.js";

// Cotizacion referencial del courier (KAN-215): ?comunaDestino&proveedorId&bultos&pesoKg.
// Cualquier sesion vigente (KAN-259: no un proveedor en revision ni
// suspendido); no cambia el costo de despacho del checkout.
export const cotizarDespachoRoute: RouteOptions = {
  method: "GET",
  url: "/despachos/cotizar",
  preHandler: [requireAuth, requireSesion],
  handler: async (request) =>
    cotizarDespacho({
      despachoRepository: new DrizzleDespachoRepository(request.server.db),
      courier: request.server.servicioCourier
    })(request.query)
};
