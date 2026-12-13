import type { FastifyReply } from "fastify";
import type { ArchivoDocumento } from "@cotizapp/application";

// KAN-259: respuesta comun de las dos descargas de documentos del proveedor
// (GET /proveedor/documentos/:id/archivo y
// GET /proveedores/:id/documentos/:documentoId/archivo).
// - Content-Type: el detectado por firma binaria (PDF, JPG o PNG).
// - Content-Disposition inline con un nombre armado por el servidor (solo
//   letras, numeros y guiones: no hace falta escapar nada).
// - Cache-Control no-store: son documentos tributarios, que no queden en la
//   cache del navegador ni de un proxy.
// helmet ya agrega nosniff y la CSP "default-src 'none'" de la API.
export function enviarArchivoDocumento(reply: FastifyReply, archivo: ArchivoDocumento) {
  const nombre = archivo.nombreArchivo.replace(/[^A-Za-z0-9._-]/g, "_");
  return reply
    .header("Content-Type", archivo.mime)
    .header("Content-Disposition", `inline; filename="${nombre}"`)
    .header("Cache-Control", "no-store")
    .header("Content-Length", String(archivo.contenido.length))
    .send(Buffer.from(archivo.contenido));
}
