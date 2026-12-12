import type { RouteOptions } from "fastify";
import { actualizarPerfilCuenta } from "@cotizapp/application";
import { DrizzleComunaRepository, DrizzleCuentaRepository } from "@cotizapp/infrastructure";
import { requireAuth, requireSesion } from "../../plugins/auth.js";

// "Mi perfil": nombre y telefono (cualquier rol); empresa y direccion
// principal solo para organizaciones tipo cliente. Responde el perfil
// actualizado. Reglas en application (actualizarPerfilCuenta).
export const actualizarPerfilCuentaRoute: RouteOptions = {
  method: "PATCH",
  url: "/cuenta/perfil",
  preHandler: [requireAuth, requireSesion],
  handler: async (request) => {
    const db = request.server.db;
    return actualizarPerfilCuenta({
      cuentaRepository: new DrizzleCuentaRepository(db),
      comunaRepository: new DrizzleComunaRepository(db)
    })(Number(request.auth?.sub), request.body);
  }
};
