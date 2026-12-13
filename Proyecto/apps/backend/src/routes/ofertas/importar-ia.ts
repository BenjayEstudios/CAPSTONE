import type { FastifyReply, FastifyRequest, RouteOptions } from "fastify";
import { ErrorAplicacion, importarOfertasIA, tipoDeArchivoLista, type EntradaImportacionIA } from "@cotizapp/application";
import { importarOfertasIACuerpoSchema, importarOfertasIAQuerySchema, filaConfirmadaIASchema } from "@cotizapp/domain";
import {
  DrizzleModeracionRepository,
  DrizzleOfertaRepository,
  DrizzleProductoRepository,
  DrizzleUsoListaIARepository,
  DrizzleUsuarioRepository
} from "@cotizapp/infrastructure";
import { crearLimitadorTasa } from "../../lib/rate-limit.js";
import { requireAuth, requirePermiso } from "../../plugins/auth.js";

// Cargar la lista de precios con IA (KAN-236). Mismo permiso que importar
// desde Excel. Entradas:
//  - multipart: "archivo" (JPG, PNG, PDF, .txt o .csv) o el campo "texto";
//  - JSON: { texto } o { filas } (las filas confirmadas de la simulacion:
//    aplica sin volver a llamar a la IA).
// ?simular=true (por defecto) solo valida; false aplica. El archivo se lee en
// memoria y no se guarda.

const num = (v: string | undefined, def: number) => (v && Number(v) > 0 ? Number(v) : def);
// Limite por usuario, solo para las solicitudes que llaman a la IA (aplicar filas confirmadas no cuenta).
const limitarIA = crearLimitadorTasa({
  max: num(process.env.IA_RATE_LIMIT_MAX, 10),
  ventanaMs: num(process.env.IA_RATE_LIMIT_WINDOW_SEC, 600) * 1000,
  clave: (request) => `ia:${request.auth?.sub}`
});
async function limitarLecturasIA(request: FastifyRequest, reply: FastifyReply) {
  const cuerpo = request.body as { filas?: unknown } | undefined;
  if (!request.isMultipart() && cuerpo?.filas !== undefined) return;
  return limitarIA(request, reply);
}

const ARCHIVO_INVALIDO = "Sube una foto (JPG o PNG), un PDF, o la lista como .txt o .csv";

async function leerEntrada(request: FastifyRequest): Promise<EntradaImportacionIA> {
  if (!request.isMultipart()) {
    // Un ZodError sale como 400 VALIDACION (lib/error-handler.ts).
    const c = importarOfertasIACuerpoSchema.parse(request.body ?? {});
    return c.filas ? { filas: c.filas } : { archivo: { tipo: "text/plain", texto: c.texto ?? "" } };
  }
  let entrada: EntradaImportacionIA | null = null;
  for await (const parte of request.parts()) {
    if (parte.type === "file") {
      // toBuffer lanza 413 FST_REQ_FILE_TOO_LARGE si supera UPLOADS_MAX_MB.
      const datos = new Uint8Array(await parte.toBuffer());
      const tipo = tipoDeArchivoLista(datos, parte.filename);
      if (!tipo) throw new ErrorAplicacion(400, "ARCHIVO_INVALIDO", ARCHIVO_INVALIDO);
      entrada = {
        archivo:
          tipo === "text/plain"
            ? { tipo, texto: new TextDecoder("utf-8").decode(datos), nombre: parte.filename }
            : { tipo, datos, nombre: parte.filename }
      };
    } else if (parte.fieldname === "texto" && typeof parte.value === "string" && entrada === null) {
      entrada = { archivo: { tipo: "text/plain", texto: parte.value } };
    } else if (parte.fieldname === "filas" && typeof parte.value === "string") {
      let json: unknown;
      try {
        json = JSON.parse(parte.value);
      } catch {
        throw new ErrorAplicacion(400, "VALIDACION", "filas: no es JSON valido");
      }
      entrada = { filas: filaConfirmadaIASchema.array().parse(json) };
    }
  }
  if (!entrada) throw new ErrorAplicacion(400, "ARCHIVO_REQUERIDO", `Falta la lista. ${ARCHIVO_INVALIDO}, o pega el texto.`);
  return entrada;
}

export const importarOfertasIARoute: RouteOptions = {
  method: "POST",
  url: "/ofertas/importar-ia",
  preHandler: [requireAuth, requirePermiso("publicar_precio_stock"), limitarLecturasIA],
  handler: async (request) => {
    const { simular } = importarOfertasIAQuerySchema.parse(request.query);
    const entrada = await leerEntrada(request);
    const db = request.server.db;
    return importarOfertasIA({
      ofertaRepository: new DrizzleOfertaRepository(db),
      usuarioRepository: new DrizzleUsuarioRepository(db),
      moderacionRepository: new DrizzleModeracionRepository(db),
      productoRepository: new DrizzleProductoRepository(db),
      extractor: request.server.extractorListaPrecios,
      // Uso para el BI del admin (una fila en auditoria_log; si falla, no afecta la carga).
      usoListaIA: new DrizzleUsoListaIARepository(db)
    })(entrada, Number(request.auth?.sub), { simular: simular === "true" });
  }
};
