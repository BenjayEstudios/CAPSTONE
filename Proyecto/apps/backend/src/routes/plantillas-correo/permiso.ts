import { requireAuth, requirePermiso } from "../../plugins/auth.js";

// Plantillas de correo (KAN-234): configuracion del sistema, con el mismo
// permiso que la matriz de roles (cambiar_permisos en total, hoy solo el
// administrador general). Se reutiliza para no agregar un codigo nuevo a
// rol.permisos de bases ya cargadas (QA).
export const preHandlerPlantillasCorreo = [requireAuth, requirePermiso({ codigo: "cambiar_permisos", minimo: "total" })];
