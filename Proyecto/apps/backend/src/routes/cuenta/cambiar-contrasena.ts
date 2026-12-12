import type { RouteOptions } from "fastify";
import { cambiarClave } from "@cotizapp/application";
import { DrizzleCuentaRepository, DrizzleUsuarioRepository } from "@cotizapp/infrastructure";
import { requireAuth, requireSesion } from "../../plugins/auth.js";
import { crearLimitadorTasa } from "../../lib/rate-limit.js";

// Limite por usuario: frena probar claves actuales a ciegas con una sesion robada.
const limitarCambio = crearLimitadorTasa({ max: 10, ventanaMs: 15 * 60_000, clave: (request) => `clave:${request.auth?.sub}` });

// Cambio de contrasena con sesion: pide la actual y aplica la politica a la
// nueva. Los errores salen en 400 (no 401) para no cerrar la sesion del cliente.
export const cambiarContrasenaRoute: RouteOptions = {
  method: "POST",
  url: "/cuenta/contrasena",
  preHandler: [requireAuth, requireSesion, limitarCambio],
  handler: async (request) => {
    const db = request.server.db;
    return cambiarClave({
      usuarioRepository: new DrizzleUsuarioRepository(db),
      cuentaRepository: new DrizzleCuentaRepository(db)
    })(Number(request.auth?.sub), request.body);
  }
};
