import type { RouteOptions } from "fastify";
import { documentoParamSchema } from "@cotizapp/domain";
import { leerArchivoDocumento } from "@cotizapp/application";
import { DrizzleProveedorRepository } from "@cotizapp/infrastructure";
import { requireAuth, requirePermiso } from "../../plugins/auth.js";
import { enviarArchivoDocumento } from "../../lib/archivo-documento.js";
import { logger } from "../../lib/logger.js";

// KAN-259: el admin abre un documento del proveedor para revisarlo. Mismo
// permiso que ver la ficha y revisar documentos (aprobar_proveedor, parcial
// o total). El documento debe ser del proveedor de la URL (si no, 404). La
// descarga queda en el log estructurado del backend: auditoria_log no tiene
// una accion "ver" y agregarla pide migracion (pendiente, ver docs/cambios).
export const archivoDocumentoProveedorRoute: RouteOptions = {
  method: "GET",
  url: "/proveedores/:id/documentos/:documentoId/archivo",
  preHandler: [requireAuth, requirePermiso("aprobar_proveedor")],
  handler: async (request, reply) => {
    const { id, documentoId } = documentoParamSchema.parse(request.params);
    const archivo = await leerArchivoDocumento({
      proveedorRepository: new DrizzleProveedorRepository(request.server.db),
      almacenArchivos: request.server.almacenArchivos
    })(id, documentoId);
    logger.info("Documento de proveedor abierto por un administrador", {
      usuarioId: Number(request.auth?.sub),
      proveedorId: id,
      documentoId
    });
    return enviarArchivoDocumento(reply, archivo);
  }
};
