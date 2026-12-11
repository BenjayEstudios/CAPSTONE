import type { RouteOptions } from "fastify";
import { claveParamSchema } from "@cotizapp/domain";
import { obtenerPlantillaCorreo } from "@cotizapp/application";
import { DrizzlePlantillaCorreoRepository } from "@cotizapp/infrastructure";
import { preHandlerPlantillasCorreo } from "./permiso.js";

export const obtenerPlantillaCorreoRoute: RouteOptions = {
  method: "GET",
  url: "/plantillas-correo/:clave",
  preHandler: preHandlerPlantillasCorreo,
  handler: async (request) =>
    obtenerPlantillaCorreo({ plantillaCorreoRepository: new DrizzlePlantillaCorreoRepository(request.server.db) })(
      claveParamSchema.parse(request.params).clave
    )
};
