import type { RouteOptions } from "fastify";
import { cambiarPublicacionProductos } from "@cotizapp/application";
import { DrizzleCategoriaRepository, DrizzleProductoRepository } from "@cotizapp/infrastructure";
import { requireAuth, requirePermiso } from "../../plugins/auth.js";

// POST /productos/publicacion (2026-12-12): despublicar (estado "archivado")
// o volver a publicar fichas del catalogo maestro, por ids o por seleccion
// ({ sinImagen: true } y/o { categoriaId }), con motivo. Cada ficha que cambia
// deja su fila en auditoria_log en la misma transaccion.
export const publicacionProductosRoute: RouteOptions = {
  method: "POST",
  url: "/productos/publicacion",
  preHandler: [requireAuth, requirePermiso("crear_producto")],
  handler: async (request) => {
    const db = request.server.db;
    return cambiarPublicacionProductos({
      publicacionRepository: new DrizzleProductoRepository(db),
      categoriaRepository: new DrizzleCategoriaRepository(db)
    })(request.body, Number(request.auth?.sub) || null);
  }
};
