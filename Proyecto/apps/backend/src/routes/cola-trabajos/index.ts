import type { FastifyRequest, RouteOptions } from "fastify";
import { idParamSchema } from "@cotizapp/domain";
import { descartarTrabajoFallido, estadoColaTrabajos, listarTrabajosFallidos, reintentarTrabajoFallido } from "@cotizapp/application";
import { DrizzleTrabajoFallidoRepository, DrizzleWebhookProveedorRepository } from "@cotizapp/infrastructure";
import { requireAuth, requirePermiso } from "../../plugins/auth.js";

// Cola de trabajos (KAN-237), dentro del modulo Tareas programadas del admin.
// Mismo permiso que las tareas: gestionar_tareas para leer (parcial o total);
// reintentar y descartar exigen total. Las reglas estan en
// application/cola-trabajos.use-cases.ts.
const deps = (request: FastifyRequest) => ({
  colaTrabajos: request.server.colaTrabajos,
  trabajoFallidoRepository: new DrizzleTrabajoFallidoRepository(request.server.db)
});
const uid = (request: FastifyRequest) => Number(request.auth?.sub);
const lectura = [requireAuth, requirePermiso("gestionar_tareas")];
const escritura = [requireAuth, requirePermiso({ codigo: "gestionar_tareas", minimo: "total" })];
const idDe = (request: FastifyRequest) => idParamSchema.parse(request.params).id;

// { modo: "redis"|"memoria", conectada, colas: [{ cola, esperando, enProceso, reintentando, completados, fallidos }], memoria, error,
//   fallidos: { pendiente: n, ... }, entregasWebhook: { pendiente, enviando, entregada, fallida } }
const estadoRoute: RouteOptions = {
  method: "GET",
  url: "/cola-trabajos",
  preHandler: lectura,
  handler: async (request) => estadoColaTrabajos({ ...deps(request), webhookRepository: new DrizzleWebhookProveedorRepository(request.server.db) })()
};

// ?estado=pendiente|reencolado|resuelto|descartado&cola=&pagina=&tamano= (mas reciente primero)
const fallidosRoute: RouteOptions = {
  method: "GET",
  url: "/cola-trabajos/fallidos",
  preHandler: lectura,
  handler: async (request) => listarTrabajosFallidos(deps(request))(request.query)
};

// Con Redis: 202 y el trabajo en "reencolado" (el worker lo deja en resuelto o pendiente).
// Sin Redis: se procesa en el momento; 200 con el resultado (resuelto o pendiente).
const reintentarRoute: RouteOptions = {
  method: "POST",
  url: "/cola-trabajos/fallidos/:id/reintentar",
  preHandler: escritura,
  handler: async (request, reply) => {
    const t = await reintentarTrabajoFallido(deps(request))(idDe(request), uid(request));
    return reply.status(t.estado === "reencolado" ? 202 : 200).send(t);
  }
};

const descartarRoute: RouteOptions = {
  method: "POST",
  url: "/cola-trabajos/fallidos/:id/descartar",
  preHandler: escritura,
  handler: async (request) => descartarTrabajoFallido(deps(request))(idDe(request), uid(request))
};

export const colaTrabajosRoutes: RouteOptions[] = [estadoRoute, fallidosRoute, reintentarRoute, descartarRoute];
