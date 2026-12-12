import type { FastifyRequest, RouteOptions } from "fastify";
import { idParamSchema } from "@cotizapp/domain";
import {
  aprobarSolicitudAnticipo,
  cancelarSolicitudAnticipo,
  candadoDeTarea,
  generarArchivoNomina,
  generarLiquidacionesConNomina,
  listarCorridas,
  listarLiquidaciones,
  listarSolicitudesAnticipo,
  listarMisLiquidaciones,
  obtenerMiLiquidacion,
  obtenerLiquidacion,
  obtenerSolicitudAnticipo,
  pagarLiquidacion,
  rechazarSolicitudAnticipo,
  solicitarAnticipo,
  vistaPreviaAnticipo
} from "@cotizapp/application";
import {
  DrizzleLiquidacionRepository,
  DrizzleTareaProgramadaRepository,
  DrizzleUsuarioRepository,
  EvaluadorCronCroner
} from "@cotizapp/infrastructure";
import { logger } from "../../lib/logger.js";
import { depsCorridas } from "../../lib/tareas-programadas.js";
import { requireAuth, requirePermiso } from "../../plugins/auth.js";

const log = (mensaje: string, error?: unknown) =>
  logger.warn(mensaje, error === undefined ? undefined : { error: error instanceof Error ? error.message : String(error) });

const deps = (request: FastifyRequest) => ({
  ...depsCorridas({
    db: request.server.db,
    servicioCorreo: request.server.servicioCorreo,
    correoBanco: request.server.correoBancoLiquidaciones,
    urlAdmin: request.server.adminSiteUrl,
    log
  }),
  liquidacionRepository: new DrizzleLiquidacionRepository(request.server.db),
  usuarioRepository: new DrizzleUsuarioRepository(request.server.db),
  urlEcommerce: request.server.ecommerceUrl
});
const uid = (request: FastifyRequest) => Number(request.auth?.sub);
// Lectura: cualquier nivel (parcial o total). Escritura: total.
const lectura = [requireAuth, requirePermiso("liquidar_proveedor")];
const escritura = [requireAuth, requirePermiso({ codigo: "liquidar_proveedor", minimo: "total" })];
// Proveedor: sus liquidaciones (y el deposito anticipado). requirePermiso deja
// fuera al proveedor en revision o suspendido (403 PROVEEDOR_*).
const proveedor = [requireAuth, requirePermiso("ver_ordenes_propias")];

// ?proveedorId=&estado=&tipo=&desde=&hasta=&pagina=&tamano= (KAN-152; tipo desde el 2026-12-12)
const listRoute: RouteOptions = {
  method: "GET",
  url: "/liquidaciones",
  preHandler: lectura,
  handler: async (request) => listarLiquidaciones(deps(request))(request.query)
};

// Proveedor autenticado: solo las de su organizacion. (Ruta estatica: tiene prioridad sobre /:id.)
const miasRoute: RouteOptions = {
  method: "GET",
  url: "/liquidaciones/mias",
  preHandler: proveedor,
  handler: async (request) => listarMisLiquidaciones(deps(request))(uid(request), request.query)
};

// Detalle de una liquidacion propia con sus envios (KAN-111). Una ajena = 404.
const miaRoute: RouteOptions = {
  method: "GET",
  url: "/liquidaciones/mias/:id",
  preHandler: proveedor,
  handler: async (request) => obtenerMiLiquidacion(deps(request))(uid(request), idParamSchema.parse(request.params).id)
};

// Deposito anticipado (2026-12-12): el proveedor elige entregas (?envios=12,15
// en la vista previa) y SOLICITA ({ envios?, netoConfirmado }): queda una
// solicitud pendiente con las entregas reservadas, que el admin aprueba (se
// liquida) o rechaza. Regla y contrato en docs/decisiones/LIQUIDACION-ANTICIPADA.md.
const anticipoVistaRoute: RouteOptions = {
  method: "GET",
  url: "/liquidaciones/anticipada",
  preHandler: proveedor,
  handler: async (request) => vistaPreviaAnticipo(deps(request))(uid(request), request.query)
};

const anticipoRoute: RouteOptions = {
  method: "POST",
  url: "/liquidaciones/anticipada",
  preHandler: proveedor,
  handler: async (request, reply) => reply.status(201).send(await solicitarAnticipo(deps(request))(uid(request), request.body))
};

const anticipoCancelarRoute: RouteOptions = {
  method: "POST",
  url: "/liquidaciones/anticipada/solicitudes/:id/cancelar",
  preHandler: proveedor,
  handler: async (request) => cancelarSolicitudAnticipo(deps(request))(uid(request), idParamSchema.parse(request.params).id)
};

// Admin: solicitudes de deposito anticipado. ?estado=&proveedorId=&desde=&hasta=&pagina=&tamano=
const solicitudesRoute: RouteOptions = {
  method: "GET",
  url: "/liquidaciones/solicitudes",
  preHandler: lectura,
  handler: async (request) => listarSolicitudesAnticipo(deps(request))(request.query)
};

const solicitudRoute: RouteOptions = {
  method: "GET",
  url: "/liquidaciones/solicitudes/:id",
  preHandler: lectura,
  handler: async (request) => obtenerSolicitudAnticipo(deps(request))(idParamSchema.parse(request.params).id)
};

// Body { netoConfirmado }. Liquida con el mismo candado de la tarea programada.
const aprobarSolicitudRoute: RouteOptions = {
  method: "POST",
  url: "/liquidaciones/solicitudes/:id/aprobar",
  preHandler: escritura,
  handler: async (request) => {
    const candado = candadoDeTarea(
      { tareaRepository: new DrizzleTareaProgramadaRepository(request.server.db), evaluadorCron: new EvaluadorCronCroner(), log },
      "liquidaciones",
      uid(request)
    );
    return aprobarSolicitudAnticipo({ ...deps(request), candado })(idParamSchema.parse(request.params).id, request.body, uid(request));
  }
};

// Body { motivo } (5 a 300 caracteres).
const rechazarSolicitudRoute: RouteOptions = {
  method: "POST",
  url: "/liquidaciones/solicitudes/:id/rechazar",
  preHandler: escritura,
  handler: async (request) => rechazarSolicitudAnticipo(deps(request))(idParamSchema.parse(request.params).id, request.body, uid(request))
};

// Corridas (nominas de pago) y su Excel (2026-12-12).
const corridasRoute: RouteOptions = {
  method: "GET",
  url: "/liquidaciones/corridas",
  preHandler: lectura,
  handler: async (request) => listarCorridas(deps(request))(request.query)
};

const nominaRoute: RouteOptions = {
  method: "GET",
  url: "/liquidaciones/corridas/:id/nomina",
  preHandler: lectura,
  handler: async (request, reply) => {
    const a = await generarArchivoNomina(deps(request))(idParamSchema.parse(request.params).id);
    return reply
      .header("Content-Type", a.mime)
      .header("Content-Disposition", `attachment; filename="${a.nombreArchivo}"`)
      .header("Cache-Control", "no-store")
      .send(Buffer.from(a.contenido));
  }
};

const getRoute: RouteOptions = {
  method: "GET",
  url: "/liquidaciones/:id",
  preHandler: lectura,
  handler: async (request) => obtenerLiquidacion(deps(request))(idParamSchema.parse(request.params).id)
};

// Body { desde?, hasta? } (YYYY-MM-DD, hora de Chile). Sin desde = semana anterior.
// Desde el 2026-12-12 registra la corrida, arma la nomina y la envia por correo.
const generarRoute: RouteOptions = {
  method: "POST",
  url: "/liquidaciones/generar",
  preHandler: escritura,
  handler: async (request) => generarLiquidacionesConNomina(deps(request))(request.body, uid(request), "manual")
};

const pagarRoute: RouteOptions = {
  method: "POST",
  url: "/liquidaciones/:id/pagar",
  preHandler: escritura,
  handler: async (request) =>
    pagarLiquidacion(deps(request))(idParamSchema.parse(request.params).id, request.body, uid(request))
};

export const liquidacionRoutes: RouteOptions[] = [
  listRoute,
  miasRoute,
  miaRoute,
  anticipoVistaRoute,
  anticipoRoute,
  anticipoCancelarRoute,
  solicitudesRoute,
  solicitudRoute,
  aprobarSolicitudRoute,
  rechazarSolicitudRoute,
  corridasRoute,
  nominaRoute,
  getRoute,
  generarRoute,
  pagarRoute
];
