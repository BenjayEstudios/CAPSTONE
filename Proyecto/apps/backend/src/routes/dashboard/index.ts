import type { RouteOptions } from "fastify";
import { analisisDashboardRoute } from "./analisis.js";
import { catalogoDashboardRoute } from "./catalogo.js";
import { kpisDashboardRoute } from "./kpis.js";
import { resumenDashboardRoute } from "./resumen.js";

export const dashboardRoutes: RouteOptions[] = [resumenDashboardRoute, catalogoDashboardRoute, kpisDashboardRoute, analisisDashboardRoute];
