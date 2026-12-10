import type { RouteOptions } from "fastify";
import { cotizarDespachoRoute } from "./cotizar.js";

export const despachoRoutes: RouteOptions[] = [cotizarDespachoRoute];
