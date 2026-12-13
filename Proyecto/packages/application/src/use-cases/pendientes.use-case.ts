import type { ModuloPendiente, PendientesRepository, ResumenPendientes, UsuarioRepository } from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { cumpleRequisito, verificarSesion } from "./verificar-permisos.use-case.js";

// Que permiso hace visible cada contador: el mismo que muestra el modulo en el
// menu del admin (core/navigation/modulos.config.ts).
export const PERMISO_PENDIENTE: Record<ModuloPendiente, string> = {
  moderacion: "aprobar_proveedor",
  proveedores: "aprobar_proveedor",
  ordenes: "ver_todas_ordenes",
  reembolsos: "emitir_reembolso",
  liquidaciones: "liquidar_proveedor",
  anticipos: "liquidar_proveedor"
};

/** Una orden pagada que lleva mas de esto sin despacharse cuenta como "con problema". */
export const HORAS_ATRASO_DESPACHO = 48;

/**
 * GET /admin/pendientes (2026-12-12): los numeros del menu lateral del admin.
 * Lee la sesion desde la DB (usuario activo), solo para el equipo interno, y
 * cuenta solo los modulos que el usuario puede ver.
 */
export function resumenPendientes(deps: { usuarioRepository: UsuarioRepository; pendientesRepository: PendientesRepository }) {
  return async (usuarioId: number, ahora = new Date()): Promise<ResumenPendientes> => {
    const ctx = await verificarSesion(deps)(usuarioId);
    if (ctx.organizacion.tipo !== "interna") {
      throw new ErrorAplicacion(403, "FORBIDDEN", "Solo para el equipo de Cotizapp");
    }
    const modulos = (Object.keys(PERMISO_PENDIENTE) as ModuloPendiente[]).filter((m) =>
      cumpleRequisito(ctx.rol.permisos, { codigo: PERMISO_PENDIENTE[m] })
    );
    if (modulos.length === 0) return {};
    return deps.pendientesRepository.contar(modulos, { horasAtraso: HORAS_ATRASO_DESPACHO, ahora });
  };
}
