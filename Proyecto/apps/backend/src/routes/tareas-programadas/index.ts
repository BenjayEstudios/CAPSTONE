import type { FastifyRequest, RouteOptions } from "fastify";
import {
  actualizarTarea,
  ejecutarTareaAhora,
  listarEjecuciones,
  listarTareas,
  previsualizarCron
} from "@cotizapp/application";
import { DrizzleTareaProgramadaRepository, EvaluadorCronCroner } from "@cotizapp/infrastructure";
import { requireAuth, requirePermiso } from "../../plugins/auth.js";

// Tareas programadas (KAN-235). Permiso gestionar_tareas: leer con cualquier
// nivel (parcial o total); editar, pausar y "Ejecutar ahora" exigen total.
// Las reglas estan en application/tareas-programadas.use-cases.ts.
const evaluadorCron = new EvaluadorCronCroner();
const deps = (request: FastifyRequest) => ({
  tareaRepository: new DrizzleTareaProgramadaRepository(request.server.db),
  evaluadorCron,
  ejecutores: request.server.ejecutoresTareas,
  log: (m: string, e?: unknown) => request.log.warn({ err: e }, m)
});
const uid = (request: FastifyRequest) => Number(request.auth?.sub);
const lectura = [requireAuth, requirePermiso("gestionar_tareas")];
const escritura = [requireAuth, requirePermiso({ codigo: "gestionar_tareas", minimo: "total" })];
const claveDe = (request: FastifyRequest) => (request.params as { clave?: string }).clave;

const listRoute: RouteOptions = {
  method: "GET",
  url: "/tareas-programadas",
  preHandler: lectura,
  handler: async (request) => ({
    planificadorActivo: request.server.planificador?.activo() ?? false,
    items: await listarTareas(deps(request))()
  })
};

// ?expresion=&zona= -> { valida, descripcion, proximas } | { valida: false, error }. Para el editor del admin.
const previsualizarRoute: RouteOptions = {
  method: "GET",
  url: "/tareas-programadas/previsualizar",
  preHandler: lectura,
  handler: async (request) => previsualizarCron(deps(request))(request.query)
};

// ?clave=&pagina=&tamano= (mas reciente primero)
const ejecucionesRoute: RouteOptions = {
  method: "GET",
  url: "/tareas-programadas/ejecuciones",
  preHandler: lectura,
  handler: async (request) => listarEjecuciones(deps(request))(request.query)
};

// Body { expresionCron?, zonaHoraria?, activa? }. Devuelve la tarea con sus proximas 3 ejecuciones.
const updateRoute: RouteOptions = {
  method: "PATCH",
  url: "/tareas-programadas/:clave",
  preHandler: escritura,
  handler: async (request) => {
    const tarea = await actualizarTarea(deps(request))(claveDe(request), request.body, uid(request));
    request.server.planificador?.refrescar();
    return tarea;
  }
};

// "Ejecutar ahora": 200 si termino (estado ok|error), 202 si sigue en curso, 409 si ya corria.
const ejecutarRoute: RouteOptions = {
  method: "POST",
  url: "/tareas-programadas/:clave/ejecutar",
  preHandler: escritura,
  handler: async (request, reply) => {
    const r = await ejecutarTareaAhora(deps(request))(claveDe(request), uid(request));
    return reply.status(r.estado === "en_curso" ? 202 : 200).send(r);
  }
};

export const tareaProgramadaRoutes: RouteOptions[] = [listRoute, previsualizarRoute, ejecucionesRoute, updateRoute, ejecutarRoute];
