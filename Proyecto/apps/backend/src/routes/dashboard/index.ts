import type { RouteOptions } from "fastify";
import { catalogoDashboardRoute } from "./catalogo.js";
import { resumenDashboardRoute } from "./resumen.js";

export const dashboardRoutes: RouteOptions[] = [resumenDashboardRoute, catalogoDashboardRoute];
