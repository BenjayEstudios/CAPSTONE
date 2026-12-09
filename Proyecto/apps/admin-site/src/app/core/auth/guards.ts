import { inject } from "@angular/core";
import { CanActivateFn, Router } from "@angular/router";
import { RUTA_INICIO } from "../navigation/modulos.config";
import { SessionState } from "../state/session.state";
import { AuthService } from "./auth.service";

// Entra quien tenga sesion valida: el backend ya valida organizacion interna
// y estado al hacer login; que ve cada rol lo deciden permisoGuard y el menu.
// Al arrancar con un
// token guardado, espera a que GET /auth/me confirme la sesion.
export const sesionInternaGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (await auth.restaurar()) return true;
  const queryParams = state.url && state.url !== "/" ? { returnUrl: state.url } : {};
  return router.createUrlTree(["/login"], { queryParams });
};

// /login: si ya hay sesion valida, redirige al inicio.
export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return (await auth.restaurar()) ? router.createUrlTree([RUTA_INICIO]) : true;
};

/** Query param con la seccion que se intento abrir sin permiso: el shell muestra el aviso. */
export const PARAM_SIN_PERMISO = "sinPermiso";

// Habilita una ruta segun el permiso asociado al modulo (parcial o total).
// Sin permiso vuelve al inicio con ?sinPermiso=<seccion>, para que el shell
// avise en vez de redirigir en silencio.
export const permisoGuard =
  (permiso: string): CanActivateFn =>
  (_route, state) => {
    const session = inject(SessionState);
    const router = inject(Router);
    if (session.tienePermiso(permiso)) return true;
    const seccion = (state?.url ?? "").split(/[/?#]/).filter(Boolean)[0];
    return router.createUrlTree([RUTA_INICIO], seccion ? { queryParams: { [PARAM_SIN_PERMISO]: seccion } } : {});
  };
