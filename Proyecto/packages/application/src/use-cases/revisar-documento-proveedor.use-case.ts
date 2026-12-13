import { CATALOGO_DOCUMENTOS_PROVEEDOR, revisarDocumentoSchema, type ProveedorRepository, type ServicioCorreo } from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { validar } from "../validacion.js";
import { plantillaRevisionDocumento } from "./correos.js";
import { exigirProveedor } from "./proveedor-reglas.js";

export interface DepsRevisarDocumento {
  proveedorRepository: ProveedorRepository;
  ahora?: () => Date;
  /** 2026-12-12: con el, el proveedor recibe un correo con el resultado (plantilla revision_documento_proveedor). */
  servicioCorreo?: ServicioCorreo;
  /** Base del ecommerce para el boton "Ver mis documentos". */
  urlEcommerce?: string;
  log?: (mensaje: string, error?: unknown) => void;
}

// Aprueba o rechaza (con motivo) un documento. Audita en la misma transaccion.
// Despues avisa al proveedor por correo (email de contacto de la empresa): si
// el correo falla, la revision ya quedo guardada y la respuesta no cambia.
export function revisarDocumentoProveedor(deps: DepsRevisarDocumento) {
  return async (proveedorId: number, documentoId: number, input: unknown, usuarioId: number) => {
    const dto = validar(revisarDocumentoSchema, input);
    const proveedor = await exigirProveedor(deps.proveedorRepository, proveedorId);
    const doc = await deps.proveedorRepository.buscarDocumento(documentoId);
    if (!doc || doc.proveedorId !== proveedorId) {
      throw new ErrorAplicacion(404, "DOCUMENTO_NO_ENCONTRADO", "Documento no encontrado para este proveedor");
    }
    const rechazo = dto.decision === "rechazado";
    const motivo = rechazo ? (dto.motivo as string) : null;
    // auditoria_log.accion: aprobar -> "aprobar"; rechazar -> "editar" (el enum no tiene "rechazar").
    const revisado = await deps.proveedorRepository.revisarDocumento(
      documentoId,
      { revisionEstado: dto.decision, motivoRechazo: motivo, revisadoPor: usuarioId, revisadoEn: (deps.ahora ?? (() => new Date()))() },
      {
        usuarioId,
        entidad: "proveedor_documento",
        entidadId: documentoId,
        accion: rechazo ? "editar" : "aprobar",
        datosAntes: { revisionEstado: doc.revisionEstado, motivoRechazo: doc.motivoRechazo },
        datosDespues: {
          operacion: rechazo ? "rechazar_documento" : "aprobar_documento",
          proveedorId,
          tipo: doc.tipo,
          revisionEstado: dto.decision,
          motivo
        }
      }
    );

    if (deps.servicioCorreo && proveedor.emailContacto) {
      try {
        await deps.servicioCorreo.enviar(
          plantillaRevisionDocumento({
            para: proveedor.emailContacto,
            nombreProveedor: proveedor.nombreFantasia || proveedor.razonSocial,
            documento: CATALOGO_DOCUMENTOS_PROVEEDOR[doc.tipo]?.nombre ?? doc.tipo,
            aprobado: !rechazo,
            motivo,
            urlDocumentos: deps.urlEcommerce ? `${deps.urlEcommerce.replace(/\/+$/, "")}/proveedor/documentos` : undefined
          })
        );
      } catch (err) {
        deps.log?.(`No se pudo avisar por correo la revision del documento ${documentoId}`, err);
      }
    }
    return revisado;
  };
}
