import type { RouteOptions } from "fastify";
import { kpisDashboard } from "@cotizapp/application";
import { DrizzleAnaliticaRepository } from "@cotizapp/infrastructure";
import { requireAuth, requirePermiso } from "../../plugins/auth.js";

// Solo lectura (KAN-220). GET /dashboard/kpis?mes=YYYY-MM: KPIs de la
// plataforma (kpisPlataforma), embudo vista -> clic -> conversion real y
// busquedas sin resultado (terminosSinResultados). Trae montos y ordenes:
// pide ver_todas_ordenes, como /dashboard/resumen.
export const kpisDashboardRoute: RouteOptions = {
  method: "GET",
  url: "/dashboard/kpis",
  preHandler: [requireAuth, requirePermiso("ver_todas_ordenes")],
  handler: async (request) => kpisDashboard({ analiticaRepository: new DrizzleAnaliticaRepository(request.server.db) })(request.query)
};
