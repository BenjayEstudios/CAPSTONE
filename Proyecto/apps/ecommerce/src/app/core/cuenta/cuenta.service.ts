import { inject, Injectable } from "@angular/core";
import { ApiClient } from "../api/api.client";
import { firstValueFrom, Observable } from "rxjs";
import { AuthService, traducirError } from "../auth/auth.service";
import { CambiosPerfilCuenta, PerfilCuenta } from "../models/cuenta.models";

// "Mi perfil" (2026-12-12). Los errores salen como AuthError con el texto
// para la persona (traducirError); un 400 de validacion trae el detalle del
// backend, que ya viene en espanol.
@Injectable({ providedIn: "root" })
export class CuentaService {
  private readonly api = inject(ApiClient);
  private readonly auth = inject(AuthService);

  perfil(): Promise<PerfilCuenta> {
    return this.llamar(() => this.api.get<PerfilCuenta>("/cuenta/perfil"));
  }

  /** Guarda y, si cambio el nombre, refresca la sesion (saludo del encabezado). */
  async actualizar(cambios: CambiosPerfilCuenta): Promise<PerfilCuenta> {
    const perfil = await this.llamar(() => this.api.patch<PerfilCuenta>("/cuenta/perfil", cambios));
    if (cambios.nombre !== undefined) void this.auth.refrescarSesion();
    return perfil;
  }

  async cambiarClave(claveActual: string, claveNueva: string): Promise<void> {
    await this.llamar(() => this.api.post<{ ok: true }>("/cuenta/contrasena", { claveActual, claveNueva }));
  }

  private async llamar<T>(fn: () => Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(fn());
    } catch (err) {
      throw traducirError(err);
    }
  }
}
