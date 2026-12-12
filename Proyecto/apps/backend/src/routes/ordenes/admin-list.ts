import type { RouteOptions } from "fastify";
import { listarOrdenesAdmin } from "@cotizapp/application";
import { DrizzleAdminOrdenesRepository } from "@cotizapp/infrastructure";
import { requireAuth, requirePermiso } from "../../plugins/auth.js";

// Listado del panel de administracion (2026-12-12):
// ?estado=&medioPago=&comunaId=&desde=&hasta=&q=&pagina=&tamano=
// Separado de GET /ordenes (comprador, proveedor y admin) para no cambiar su
// contrato. Responde filas livianas (sin lineas) y las comunas con ordenes
// para el filtro; el detalle sigue en GET /ordenes/:id.
export const listOrdenesAdminRoute: RouteOptions = {
  method: "GET",
  url: "/admin/ordenes",
  preHandler: [requireAuth, requirePermiso("ver_todas_ordenes")],
  handler: async (request) =>
    listarOrdenesAdmin({ adminOrdenesRepository: new DrizzleAdminOrdenesRepository(request.server.db) })(request.query)
};
