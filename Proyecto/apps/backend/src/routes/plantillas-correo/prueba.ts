import type { RouteOptions } from "fastify";
import { claveParamSchema } from "@cotizapp/domain";
import { enviarPruebaPlantillaCorreo, vistaPreviaPlantillaCorreo } from "@cotizapp/application";
import { DrizzlePlantillaCorreoRepository } from "@cotizapp/infrastructure";
import { preHandlerPlantillasCorreo } from "./permiso.js";

// Vista previa del borrador (o de la plantilla vigente) con datos de ejemplo:
// el correo completo, con el diseno (html = documento HTML). No guarda.
export const vistaPreviaPlantillaCorreoRoute: RouteOptions = {
  method: "POST",
  url: "/plantillas-correo/:clave/vista-previa",
  preHandler: preHandlerPlantillasCorreo,
  handler: async (request) =>
    vistaPreviaPlantillaCorreo({
      plantillaCorreoRepository: new DrizzlePlantillaCorreoRepository(request.server.db),
      marca: request.server.marcaCorreo
    })(
      claveParamSchema.parse(request.params).clave,
      request.body
    )
};

// Envia el correo de prueba por el ServicioCorreo real (SMTP o consola, y
// MAIL_REDIRIGIR_A) a uno o varios destinatarios (body.para: string separado
// por coma o lista, hasta 5; un envio con todos). 502 CORREO_NO_ENVIADO si el
// SMTP lo rechaza; el intento queda en auditoria_log (entidad correo_prueba,
// con la lista) en ambos casos.
export const pruebaPlantillaCorreoRoute: RouteOptions = {
  method: "POST",
  url: "/plantillas-correo/:clave/prueba",
  preHandler: preHandlerPlantillasCorreo,
  handler: async (request) =>
    enviarPruebaPlantillaCorreo({
      plantillaCorreoRepository: new DrizzlePlantillaCorreoRepository(request.server.db),
      servicioCorreo: request.server.servicioCorreo,
      marca: request.server.marcaCorreo
    })(claveParamSchema.parse(request.params).clave, request.body, Number(request.auth?.sub))
};
