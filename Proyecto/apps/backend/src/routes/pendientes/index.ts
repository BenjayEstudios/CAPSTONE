import type { RouteOptions } from "fastify";
import { resumenPendientes } from "@cotizapp/application";
import { DrizzlePendientesRepository, DrizzleUsuarioRepository } from "@cotizapp/infrastructure";
import { requireAuth, requireSesion } from "../../plugins/auth.js";

// GET /admin/pendientes (2026-12-12): los numeros del menu lateral del admin
// (moderacion, proveedores, ordenes, reembolsos, liquidaciones y, desde el
// 2026-12-12, anticipos: solicitudes de deposito anticipado). Solo vienen
// las claves de los modulos que el usuario puede ver segun su matriz de
// permisos; el equipo interno es el unico que recibe algo (otros: 403).
// El admin-site lo pide al entrar, al navegar y cada 60 s.
export const pendientesAdminRoute: RouteOptions = {
  method: "GET",
  url: "/admin/pendientes",
  preHandler: [requireAuth, requireSesion],
  handler: async (request, reply) => {
    const db = request.server.db;
    const resumen = await resumenPendientes({
      usuarioRepository: new DrizzleUsuarioRepository(db),
      pendientesRepository: new DrizzlePendientesRepository(db)
    })(Number(request.auth?.sub));
    reply.header("cache-control", "no-store");
    return resumen;
  }
};

export const pendientesRoutes: RouteOptions[] = [pendientesAdminRoute];
