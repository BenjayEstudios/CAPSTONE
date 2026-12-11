import type { RouteOptions } from "fastify";
import { listarPlantillasCorreo } from "@cotizapp/application";
import { DrizzlePlantillaCorreoRepository } from "@cotizapp/infrastructure";
import { preHandlerPlantillasCorreo } from "./permiso.js";

export const listPlantillasCorreoRoute: RouteOptions = {
  method: "GET",
  url: "/plantillas-correo",
  preHandler: preHandlerPlantillasCorreo,
  handler: async (request) => listarPlantillasCorreo({ plantillaCorreoRepository: new DrizzlePlantillaCorreoRepository(request.server.db) })()
};
