import type { RouteOptions } from "fastify";
import { cotizarDespacho } from "@cotizapp/application";
import { DrizzleDespachoRepository } from "@cotizapp/infrastructure";
import { requireAuth } from "../../plugins/auth.js";

// Cotizacion referencial del courier (KAN-215): ?comunaDestino&proveedorId&bultos&pesoKg.
// Cualquier sesion; no cambia el costo de despacho del checkout.
export const cotizarDespachoRoute: RouteOptions = {
  method: "GET",
  url: "/despachos/cotizar",
  preHandler: [requireAuth],
  handler: async (request) =>
    cotizarDespacho({
      despachoRepository: new DrizzleDespachoRepository(request.server.db),
      courier: request.server.servicioCourier
    })(request.query)
};
