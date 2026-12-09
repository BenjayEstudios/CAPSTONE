import type { RouteOptions } from "fastify";
import { resumenDashboard } from "@cotizapp/application";
import { DrizzleDashboardRepository } from "@cotizapp/infrastructure";
import { requireAuth, requirePermiso } from "../../plugins/auth.js";

// Solo lectura. GET /dashboard/resumen?mes=YYYY-MM (por defecto, mes actual en America/Santiago).
// Muestra ordenes y montos: pide ver_todas_ordenes (admin_general y soporte).
export const resumenDashboardRoute: RouteOptions = {
  method: "GET",
  url: "/dashboard/resumen",
  preHandler: [requireAuth, requirePermiso("ver_todas_ordenes")],
  handler: async (request) => resumenDashboard({ dashboardRepository: new DrizzleDashboardRepository(request.server.db) })(request.query)
};
