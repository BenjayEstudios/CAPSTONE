import {
  aprobarProveedorSchema,
  CATALOGO_DOCUMENTOS_PROVEEDOR,
  motivoProveedorSchema,
  type ModeracionRepository,
  type ProveedorEstado,
  type ProveedorRepository,
  type RegistroAuditoria
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { validar } from "../validacion.js";
import { resolverCasoModeracion } from "./moderacion.use-cases.js";
import { documentosFaltantes, exigirProveedor } from "./proveedor-reglas.js";

type Operacion = "aprobar" | "rechazar" | "suspender";

// Transiciones: en_revision -> activa|suspendida; activa -> suspendida;
// suspendida -> activa solo via aprobar.
const PERMITIDAS: Record<Operacion, ProveedorEstado[]> = {
  aprobar: ["en_revision", "suspendida"],
  rechazar: ["en_revision"],
  suspender: ["en_revision", "activa"]
};
const ESTADO_FINAL: Record<Operacion, ProveedorEstado> = { aprobar: "activa", rechazar: "suspendida", suspender: "suspendida" };
// auditoria_log.accion: el enum no tiene "rechazar"; se usa "editar" con datosDespues.operacion = "rechazar_proveedor".
const ACCION: Record<Operacion, RegistroAuditoria["accion"]> = { aprobar: "aprobar", rechazar: "editar", suspender: "suspender" };

async function ejecutar(
  repo: ProveedorRepository,
  op: Operacion,
  id: number,
  usuarioId: number,
  motivo: string | null,
  comisionPct?: number
) {
  const p = await exigirProveedor(repo, id);
  if (!PERMITIDAS[op].includes(p.estado)) {
    throw new ErrorAplicacion(409, "TRANSICION_INVALIDA", `No se puede ${op} un proveedor en estado ${p.estado}`);
  }
  if (op === "aprobar") {
    const faltantes = documentosFaltantes(await repo.listarDocumentos(id));
    if (faltantes.length > 0) {
      throw new ErrorAplicacion(409, "REQUISITOS_INCOMPLETOS", `Faltan documentos aprobados: ${faltantes.map((t) => CATALOGO_DOCUMENTOS_PROVEEDOR[t].nombre).join(", ")}`);
    }
  }
  const final = ESTADO_FINAL[op];
  const actualizado = await repo.cambiarEstado(id, final, comisionPct, {
    usuarioId,
    entidad: "organizacion",
    entidadId: id,
    accion: ACCION[op],
    datosAntes: { estado: p.estado, comisionPct: p.comisionPct },
    datosDespues: {
      operacion: `${op}_proveedor`,
      estado: final,
      comisionPct: comisionPct ?? p.comisionPct,
      motivo
    }
  });
  return { id: actualizado.id, estado: actualizado.estado, comisionPct: actualizado.comisionPct };
}

export const NOTA_CIERRE_ALTA = "Proveedor aprobado desde su ficha: caso cerrado automaticamente.";

/**
 * Aprobar deja la organizacion activa y, si hay un caso de moderacion
 * alta_proveedor ABIERTO para ella, lo resuelve con la misma operacion que
 * POST /moderacion/casos/:id/resolver (nota + auditoria "resolver_caso" a
 * nombre de quien aprueba) para que no quede colgado en la cola (KAN-217).
 * La aprobacion ya quedo guardada: si cerrar el caso falla, se registra con
 * `log` y la respuesta sigue siendo la de la aprobacion.
 */
export function aprobarProveedor(deps: {
  proveedorRepository: ProveedorRepository;
  /** Sin el, solo se cambia el estado (comportamiento previo a KAN-217). */
  moderacionRepository?: ModeracionRepository;
  ahora?: () => Date;
  log?: (mensaje: string, error?: unknown) => void;
}) {
  return async (id: number, input: unknown, usuarioId: number) => {
    const dto = validar(aprobarProveedorSchema, input ?? {});
    const resultado = await ejecutar(deps.proveedorRepository, "aprobar", id, usuarioId, null, dto.comisionPct);
    if (deps.moderacionRepository) {
      try {
        const caso = await deps.moderacionRepository.buscarAbierto("alta_proveedor", "organizacion", id);
        if (caso) {
          await resolverCasoModeracion({ moderacionRepository: deps.moderacionRepository, ahora: deps.ahora })(
            { id: caso.id },
            { nota: NOTA_CIERRE_ALTA },
            usuarioId
          );
        }
      } catch (err) {
        deps.log?.(`No se pudo cerrar el caso de alta del proveedor ${id}`, err);
      }
    }
    return resultado;
  };
}

export function rechazarProveedor(deps: { proveedorRepository: ProveedorRepository }) {
  return async (id: number, input: unknown, usuarioId: number) =>
    ejecutar(deps.proveedorRepository, "rechazar", id, usuarioId, validar(motivoProveedorSchema, input).motivo);
}

export function suspenderProveedor(deps: { proveedorRepository: ProveedorRepository }) {
  return async (id: number, input: unknown, usuarioId: number) =>
    ejecutar(deps.proveedorRepository, "suspender", id, usuarioId, validar(motivoProveedorSchema, input).motivo);
}
