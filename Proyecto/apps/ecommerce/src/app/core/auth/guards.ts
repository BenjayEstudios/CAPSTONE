import { inject } from "@angular/core";
import { CanActivateChildFn, CanActivateFn, Router } from "@angular/router";
import { SessionState } from "../state/session.state";
import { AuthService } from "./auth.service";

// Rutas que exigen sesion (checkout, mis pedidos...). Sin sesion lleva a
// /ingresar y vuelve a la ruta pedida despues de entrar. El catalogo NO usa
// este guard: se navega sin cuenta (KAN-97).
export const sesionGuard: CanActivateFn = async (_route, state) => {
  const router = inject(Router);
  if (await inject(AuthService).confirmarSesion()) return true;
  return router.createUrlTree(["/ingresar"], { queryParams: { returnUrl: state.url } });
};

// Panel del proveedor (KAN-101): sesion de una organizacion proveedora.
// Sin sesion va a /ingresar; un comprador vuelve al inicio.
export const proveedorGuard: CanActivateFn = async (_route, state) => {
  const router = inject(Router);
  const session = inject(SessionState);
  const auth = inject(AuthService);
  if (!(await auth.confirmarSesion())) return router.createUrlTree(["/ingresar"], { queryParams: { returnUrl: state.url } });
  return session.esProveedor() ? true : router.createUrlTree(["/"]);
};

/** KAN-259: lo unico del panel que ve un proveedor con la empresa en revision. */
export const RUTAS_PROVEEDOR_EN_REVISION = ["documentos", "perfil"];
export const INICIO_PROVEEDOR_EN_REVISION = "/proveedor/documentos";
export const INICIO_PROVEEDOR_SUSPENDIDO = "/proveedor";

/** 2026-12-12 (hd-10): proveedor cuya empresa esta suspendida (GET /auth/me: organizacion.estado). */
export function empresaSuspendida(session: SessionState): boolean {
  const org = session.usuario()?.organizacion;
  return org?.tipo === "proveedor" && org.estado === "suspendida";
}

// Hijas del panel del proveedor (KAN-259). Con la empresa en revision solo
// abren Documentos y Perfil de empresa; cualquier otra (el inicio del panel
// incluido, y las que se agreguen despues) lleva a Documentos, que es donde
// esta el banner "Cuenta en revision". Es lista blanca a proposito, igual que
// en el backend: una pestaña nueva queda cerrada sin que haya que acordarse.
// El estado sale de la sesion, que proveedorGuard ya confirmo con /auth/me.
//
// 2026-12-12 (hd-10): con la empresa suspendida (solicitud rechazada o cuenta
// suspendida) el backend responde 403 PROVEEDOR_SUSPENDIDO a todo salvo
// /auth/me. Solo se deja el inicio del panel, donde el marco muestra el aviso
// "Cuenta suspendida" sin outlet; cualquier otra hija vuelve a /proveedor.
export const proveedorEnRevisionGuard: CanActivateChildFn = (childRoute) => {
  const session = inject(SessionState);
  const ruta = childRoute.routeConfig?.path ?? "";
  if (empresaSuspendida(session)) return ruta === "" ? true : inject(Router).parseUrl(INICIO_PROVEEDOR_SUSPENDIDO);
  if (!session.enRevision()) return true;
  return RUTAS_PROVEEDOR_EN_REVISION.includes(ruta) ? true : inject(Router).parseUrl(INICIO_PROVEEDOR_EN_REVISION);
};

// /ingresar y /registro: con sesion iniciada no tiene sentido verlas.
export const invitadoGuard: CanActivateFn = async () => {
  const router = inject(Router);
  return (await inject(AuthService).confirmarSesion()) ? router.createUrlTree(["/"]) : true;
};

/** Solo rutas internas como destino tras ingresar (evita redirecciones abiertas). */
export function destinoSeguro(url: string | null | undefined): string {
  return url && url.startsWith("/") && !url.startsWith("//") && !url.startsWith("/ingresar") && !url.startsWith("/registro")
    ? url
    : "/";
}
