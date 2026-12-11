import type { RouteOptions } from "fastify";
import { claveParamSchema } from "@cotizapp/domain";
import { actualizarPlantillaCorreo, restaurarPlantillaCorreo } from "@cotizapp/application";
import { DrizzlePlantillaCorreoRepository } from "@cotizapp/infrastructure";
import { preHandlerPlantillasCorreo } from "./permiso.js";

// Guarda asunto, cuerpos y activa (crea la fila si aun no existe). Auditoria
// en la misma transaccion (entidad plantilla_correo).
export const actualizarPlantillaCorreoRoute: RouteOptions = {
  method: "PUT",
  url: "/plantillas-correo/:clave",
  preHandler: preHandlerPlantillasCorreo,
  handler: async (request) =>
    actualizarPlantillaCorreo({ plantillaCorreoRepository: new DrizzlePlantillaCorreoRepository(request.server.db) })(
      claveParamSchema.parse(request.params).clave,
      request.body,
      Number(request.auth?.sub)
    )
};

// Vuelve al contenido original del sistema (el mismo texto que el codigo).
export const restaurarPlantillaCorreoRoute: RouteOptions = {
  method: "POST",
  url: "/plantillas-correo/:clave/restaurar",
  preHandler: preHandlerPlantillasCorreo,
  handler: async (request) =>
    restaurarPlantillaCorreo({ plantillaCorreoRepository: new DrizzlePlantillaCorreoRepository(request.server.db) })(
      claveParamSchema.parse(request.params).clave,
      Number(request.auth?.sub)
    )
};
