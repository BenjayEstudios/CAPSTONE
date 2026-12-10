import { HttpErrorResponse } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../api/api.client";
import { SeguimientoEnvio } from "../models/seguimiento.models";

// Seguimiento del courier de un envio (KAN-215). null si el envio no se
// despacho por courier (404 SIN_ENVIO_COURIER); otros errores se propagan.
@Injectable({ providedIn: "root" })
export class SeguimientoService {
  private readonly api = inject(ApiClient);

  async obtener(envioId: number): Promise<SeguimientoEnvio | null> {
    try {
      return await firstValueFrom(this.api.get<SeguimientoEnvio>(`/ordenes/envios/${envioId}/seguimiento`));
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 404 && e.error?.error?.code === "SIN_ENVIO_COURIER") return null;
      throw e;
    }
  }
}
