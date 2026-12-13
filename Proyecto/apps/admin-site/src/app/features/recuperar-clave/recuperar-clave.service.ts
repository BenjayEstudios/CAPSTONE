import { inject, Injectable } from "@angular/core";
import { ApiClient } from "../../core/api/api.client";

/** Rutas publicas de recuperacion de contrasena (sin sesion). */
export const RUTA_API_RECUPERAR = "/auth/recuperar";
export const RUTA_API_RESTABLECER = "/auth/restablecer";

@Injectable({ providedIn: "root" })
export class RecuperarClaveService {
  private readonly api = inject(ApiClient);

  /** 202 siempre que el correo tenga formato valido, exista o no la cuenta. */
  solicitar(email: string) {
    return this.api.post<{ ok: boolean }>(RUTA_API_RECUPERAR, { email });
  }

  /** Cambia la contrasena con el token del enlace del correo (un solo uso, 30 min). */
  restablecer(token: string, clave: string) {
    return this.api.post<{ ok: boolean }>(RUTA_API_RESTABLECER, { token, clave });
  }
}
