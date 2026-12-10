import type { RouteOptions } from "fastify";
import { ErrorAplicacion, importarOfertas } from "@cotizapp/application";
import { importarOfertasQuerySchema } from "@cotizapp/domain";
import {
  DrizzleModeracionRepository,
  DrizzleOfertaRepository,
  DrizzleProductoRepository,
  DrizzleUsuarioRepository
} from "@cotizapp/infrastructure";
import { generarPlantillaOfertas, leerPlanillaOfertas, MIME_XLSX } from "../../lib/planilla-ofertas.js";
import { requireAuth, requirePermiso } from "../../plugins/auth.js";

// Importar ofertas desde Excel (KAN-227). Mismo permiso que crear y editar
// ofertas; la organizacion sale de la sesion, asi que solo se tocan las ofertas propias.
const guardias = [requireAuth, requirePermiso("publicar_precio_stock")];

// Multipart con un .xlsx. ?simular=true (por defecto) solo valida y devuelve el
// resultado fila a fila; ?simular=false aplica. Existe oferta para el producto -> actualiza; si no, crea.
export const importarOfertasRoute: RouteOptions = {
  method: "POST",
  url: "/ofertas/importar",
  preHandler: guardias,
  handler: async (request) => {
    const { simular } = importarOfertasQuerySchema.parse(request.query);
    const parte = await request.file();
    if (!parte) throw new ErrorAplicacion(400, "ARCHIVO_REQUERIDO", "Falta la planilla (multipart/form-data)");
    if (!parte.filename.toLowerCase().endsWith(".xlsx")) {
      throw new ErrorAplicacion(400, "ARCHIVO_INVALIDO", "La planilla debe ser un archivo .xlsx");
    }
    // toBuffer lanza 413 FST_REQ_FILE_TOO_LARGE si supera limits.fileSize.
    const planilla = await leerPlanillaOfertas(await parte.toBuffer());

    const db = request.server.db;
    return importarOfertas({
      ofertaRepository: new DrizzleOfertaRepository(db),
      usuarioRepository: new DrizzleUsuarioRepository(db),
      moderacionRepository: new DrizzleModeracionRepository(db),
      productoRepository: new DrizzleProductoRepository(db)
    })(planilla, Number(request.auth?.sub), { simular: simular === "true" });
  }
};

// Plantilla: hoja Ofertas con encabezados y una fila de ejemplo, mas la hoja Instrucciones.
export const plantillaOfertasRoute: RouteOptions = {
  method: "GET",
  url: "/ofertas/importar/plantilla",
  preHandler: guardias,
  handler: async (_request, reply) =>
    reply
      .header("Content-Type", MIME_XLSX)
      .header("Content-Disposition", 'attachment; filename="plantilla-ofertas.xlsx"')
      .send(await generarPlantillaOfertas())
};
