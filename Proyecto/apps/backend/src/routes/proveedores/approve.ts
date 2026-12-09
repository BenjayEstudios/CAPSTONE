import type { RouteOptions } from "fastify";
import { idParamSchema } from "@cotizapp/domain";
import { aprobarProveedor } from "@cotizapp/application";
import { DrizzleModeracionRepository, DrizzleProveedorRepository } from "@cotizapp/infrastructure";
import { logger } from "../../lib/logger.js";
import { requireAuth, requirePermiso } from "../../plugins/auth.js";

export const aprobarProveedorRoute: RouteOptions = {
  method: "POST",
  url: "/proveedores/:id/aprobar",
  preHandler: [requireAuth, requirePermiso("aprobar_proveedor")],
  handler: async (request) => {
    const { id } = idParamSchema.parse(request.params);
    return aprobarProveedor({
      proveedorRepository: new DrizzleProveedorRepository(request.server.db),
      moderacionRepository: new DrizzleModeracionRepository(request.server.db),
      log: (mensaje, error) => logger.error(mensaje, { error: error instanceof Error ? error.message : String(error) })
    })(
      id,
      request.body,
      Number(request.auth?.sub)
    );
  }
};
