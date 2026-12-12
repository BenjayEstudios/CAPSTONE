import type { RouteOptions } from "fastify";
import { restablecerClave, solicitarRecuperacionClave } from "@cotizapp/application";
import { DrizzleCuentaRepository, DrizzleUsuarioRepository } from "@cotizapp/infrastructure";
import { logger } from "../../lib/logger.js";
import { crearDepsRecuperacion } from "../../lib/recuperacion.js";
import { crearLimitadorTasa } from "../../lib/rate-limit.js";

// Por IP (5 cada 15 min) y por correo (3 cada 15 min): lo segundo evita que
// alguien llene de correos la casilla de otro rotando IPs.
const limitarSolicitud = crearLimitadorTasa({ max: 5, ventanaMs: 15 * 60_000 });
const limitarSolicitudPorCorreo = crearLimitadorTasa({
  max: 3,
  ventanaMs: 15 * 60_000,
  clave: (request) => {
    const email = (request.body as { email?: unknown } | undefined)?.email;
    return `recuperar:${typeof email === "string" ? email.trim().toLowerCase().slice(0, 160) : ""}`;
  }
});
const limitarRestablecer = crearLimitadorTasa({ max: 20, ventanaMs: 15 * 60_000 });

const deps = (request: Parameters<NonNullable<RouteOptions["handler"]>>[0]) =>
  crearDepsRecuperacion({ ecommerce: request.server.ecommerceUrl, adminSite: request.server.adminSiteUrl });

// Publica. Responde 202 { ok: true } exista o no el correo.
export const solicitarRecuperacionRoute: RouteOptions = {
  method: "POST",
  url: "/auth/recuperar",
  preHandler: [limitarSolicitud, limitarSolicitudPorCorreo],
  handler: async (request, reply) => {
    const r = await solicitarRecuperacionClave({
      usuarioRepository: new DrizzleUsuarioRepository(request.server.db),
      cuentaRepository: new DrizzleCuentaRepository(request.server.db),
      servicioCorreo: request.server.servicioCorreo,
      recuperacion: deps(request),
      alFallarCorreo: (e) => logger.error("No se pudo enviar el correo de recuperacion", { err: e }),
      alFallarAuditoria: (e) => logger.error("No se pudo auditar la solicitud de recuperacion", { err: e })
    })(request.body as never);
    return reply.status(202).send(r);
  }
};

// Publica. Token del enlace + clave nueva.
export const restablecerClaveRoute: RouteOptions = {
  method: "POST",
  url: "/auth/restablecer",
  preHandler: [limitarRestablecer],
  handler: async (request) => {
    const db = request.server.db;
    return restablecerClave({
      usuarioRepository: new DrizzleUsuarioRepository(db),
      cuentaRepository: new DrizzleCuentaRepository(db),
      recuperacion: deps(request)
    })(request.body as never);
  }
};
