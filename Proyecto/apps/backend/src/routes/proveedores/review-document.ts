import type { RouteOptions } from "fastify";
import { documentoParamSchema } from "@cotizapp/domain";
import { revisarDocumentoProveedor } from "@cotizapp/application";
import { DrizzleProveedorRepository } from "@cotizapp/infrastructure";
import { logger } from "../../lib/logger.js";
import { requireAuth, requirePermiso } from "../../plugins/auth.js";

// Aprueba o rechaza un documento del proveedor. Desde el 2026-12-12 avisa al
// proveedor por correo (plantilla revision_documento_proveedor); si el correo
// falla, la revision igual queda y la respuesta no cambia.
export const reviewDocumentoProveedorRoute: RouteOptions = {
  method: "PATCH",
  url: "/proveedores/:id/documentos/:documentoId/revision",
  preHandler: [requireAuth, requirePermiso("aprobar_proveedor")],
  handler: async (request) => {
    const { id, documentoId } = documentoParamSchema.parse(request.params);
    return revisarDocumentoProveedor({
      proveedorRepository: new DrizzleProveedorRepository(request.server.db),
      servicioCorreo: request.server.servicioCorreo,
      urlEcommerce: request.server.ecommerceUrl,
      log: (mensaje, error) => logger.warn(mensaje, { error: error instanceof Error ? error.message : String(error) })
    })(id, documentoId, request.body, Number(request.auth?.sub));
  }
};
