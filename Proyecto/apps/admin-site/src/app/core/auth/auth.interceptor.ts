import { HttpErrorResponse, HttpInterceptorFn } from "@angular/common/http";
import { inject } from "@angular/core";
import { Router } from "@angular/router";
import { catchError, throwError } from "rxjs";
import { environment } from "../../../environments/environment";
import { SessionState } from "../state/session.state";

// Rutas publicas del backend: no llevan token y su 401 no significa "sesion
// expirada" (credenciales invalidas en el login; recuperar/restablecer la
// contrasena se usan sin sesion). Lo maneja la pagina.
export const RUTAS_API_PUBLICAS = ["/auth/admin/login", "/auth/recuperar", "/auth/restablecer"];

function esRutaPublica(url: string): boolean {
  const ruta = url.slice(environment.apiUrl.length).split("?")[0];
  return RUTAS_API_PUBLICAS.includes(ruta ?? "");
}

// Agrega `Authorization: Bearer <token>` a las llamadas al backend. Ante un
// 401 (sesion expirada/invalida) limpia la sesion y redirige a /login, salvo
// en las rutas publicas.
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const session = inject(SessionState);
  const router = inject(Router);

  const esApi = req.url.startsWith(environment.apiUrl);
  const publica = esApi && esRutaPublica(req.url);
  const token = session.token();
  const request = esApi && !publica && token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(request).pipe(
    catchError((err: unknown) => {
      if (esApi && err instanceof HttpErrorResponse && err.status === 401 && !publica) {
        session.limpiar();
        void router.navigate(["/login"], { queryParams: { motivo: "expirada" } });
      }
      return throwError(() => err);
    })
  );
};
