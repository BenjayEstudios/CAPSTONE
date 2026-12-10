import type { UsuarioRepository, UsuarioSesionConOrgDto } from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { aSesionConOrganizacion } from "./login.use-case.js";

// GET /auth/me: relee usuario, rol y permisos desde la DB para que el
// frontend refresque permisos sin volver a loguearse. Devuelve la misma forma
// que el `usuario` de POST /auth/login, con `organizacion: { id, nombre, tipo }`
// (mobile decide el perfil por organizacion.tipo al restaurar la sesion).
export function obtenerSesionUsuario(deps: { usuarioRepository: UsuarioRepository }) {
  return async (usuarioId: number): Promise<UsuarioSesionConOrgDto> => {
    const ctx = Number.isInteger(usuarioId) ? await deps.usuarioRepository.buscarPorId(usuarioId) : null;
    if (!ctx || ctx.usuario.estado !== "activo") {
      throw new ErrorAplicacion(401, "UNAUTHORIZED", "Sesion invalida");
    }
    return aSesionConOrganizacion(ctx);
  };
}
