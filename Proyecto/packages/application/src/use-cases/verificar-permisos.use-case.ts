import type { NivelPermiso, UsuarioConContexto, UsuarioRepository } from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";

export interface RequisitoPermiso {
  codigo: string;
  // Nivel minimo aceptado. Por defecto "parcial" (parcial o total).
  minimo?: Exclude<NivelPermiso, "ninguno">;
}

/**
 * KAN-259. Por defecto, un proveedor en revision NO pasa: solo las rutas que
 * lo declaran explicitamente (documentos, perfil) aceptan
 * `permiteProveedorEnRevision: true`. Asi una ruta nueva queda cerrada para
 * el proveedor en revision aunque nadie se acuerde de el.
 */
export interface OpcionesSesion {
  permiteProveedorEnRevision?: boolean;
}

const RANGO: Record<NivelPermiso, number> = { ninguno: 0, parcial: 1, total: 2 };

export function cumpleRequisito(permisos: Record<string, NivelPermiso | undefined>, req: RequisitoPermiso): boolean {
  const nivel = permisos[req.codigo] ?? "ninguno";
  return RANGO[nivel] >= RANGO[req.minimo ?? "parcial"] && RANGO[nivel] > 0;
}

export const PROVEEDOR_EN_REVISION = "PROVEEDOR_EN_REVISION";

/**
 * Regla de la organizacion del usuario (KAN-259), leida de la DB:
 * - proveedor suspendido: 403 PROVEEDOR_SUSPENDIDO en todo (antes solo lo
 *   frenaba el login; un JWT vigente seguia funcionando);
 * - proveedor en revision: 403 PROVEEDOR_EN_REVISION salvo que la ruta lo
 *   permita (subir y ver sus documentos, su perfil);
 * - clientes e internos: sin cambios.
 */
export function exigirOrganizacionOperativa(ctx: UsuarioConContexto, opciones: OpcionesSesion = {}) {
  if (ctx.organizacion.tipo !== "proveedor") return;
  if (ctx.organizacion.estado === "suspendida") {
    throw new ErrorAplicacion(403, "PROVEEDOR_SUSPENDIDO", "La cuenta de tu empresa esta suspendida");
  }
  if (ctx.organizacion.estado === "en_revision" && !opciones.permiteProveedorEnRevision) {
    throw new ErrorAplicacion(
      403,
      PROVEEDOR_EN_REVISION,
      "Tu empresa esta en revision: por ahora solo puedes subir tus documentos y editar tu perfil"
    );
  }
}

// Sesion vigente leida SIEMPRE desde la DB (no del JWT): usuario activo y la
// regla de la organizacion. 401 si el usuario no existe o no esta activo.
export function verificarSesion(deps: { usuarioRepository: UsuarioRepository }) {
  return async (usuarioId: number, opciones: OpcionesSesion = {}): Promise<UsuarioConContexto> => {
    const ctx = Number.isInteger(usuarioId) ? await deps.usuarioRepository.buscarPorId(usuarioId) : null;
    if (!ctx || ctx.usuario.estado !== "activo") {
      throw new ErrorAplicacion(401, "UNAUTHORIZED", "Sesion invalida");
    }
    exigirOrganizacionOperativa(ctx, opciones);
    return ctx;
  };
}

// Autoriza a un usuario leyendo SIEMPRE rol y estado desde la DB (no del
// JWT): los cambios de la matriz rol.permisos y las suspensiones aplican de
// inmediato. Basta cumplir UNO de los requisitos (OR).
// 401: usuario inexistente o no activo. 403: organizacion no operativa
// (KAN-259) o ningun requisito cumplido.
export function verificarPermisos(deps: { usuarioRepository: UsuarioRepository }) {
  return async (usuarioId: number, requisitos: RequisitoPermiso[], opciones: OpcionesSesion = {}) => {
    const ctx = await verificarSesion(deps)(usuarioId, opciones);
    if (!requisitos.some((r) => cumpleRequisito(ctx.rol.permisos, r))) {
      throw new ErrorAplicacion(403, "FORBIDDEN", "No tienes permiso para esto");
    }
    return ctx;
  };
}
