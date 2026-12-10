import type { RouteOptions } from "fastify";
import { dashboardCatalogo } from "@cotizapp/application";
import { DrizzleAnaliticaRepository, DrizzleDashboardRepository } from "@cotizapp/infrastructure";
import { REQUISITOS_LECTURA_CATALOGO, requireAuth, requirePermiso } from "../../plugins/auth.js";

// Solo lectura (KAN-223). GET /dashboard/catalogo?mes=YYYY-MM: salud del
// catalogo y busquedas sin resultado del mes, sin ordenes ni montos. Pide lo
// mismo que leer el catalogo de administracion (crear_producto, o
// cargar_imagenes en total): lo ven editor_catalogo y admin_general.
export const catalogoDashboardRoute: RouteOptions = {
  method: "GET",
  url: "/dashboard/catalogo",
  preHandler: [requireAuth, requirePermiso(...REQUISITOS_LECTURA_CATALOGO)],
  handler: async (request) =>
    dashboardCatalogo({
      dashboardRepository: new DrizzleDashboardRepository(request.server.db),
      analiticaRepository: new DrizzleAnaliticaRepository(request.server.db)
    })(request.query)
};
