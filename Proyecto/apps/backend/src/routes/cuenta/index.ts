import type { RouteOptions } from "fastify";
import { actualizarPerfilCuentaRoute } from "./actualizar-perfil.js";
import { cambiarContrasenaRoute } from "./cambiar-contrasena.js";
import { obtenerPerfilCuentaRoute } from "./obtener-perfil.js";

// "Mi perfil" (2026-12-12): /cuenta/perfil y /cuenta/contrasena.
export const cuentaRoutes: RouteOptions[] = [obtenerPerfilCuentaRoute, actualizarPerfilCuentaRoute, cambiarContrasenaRoute];
