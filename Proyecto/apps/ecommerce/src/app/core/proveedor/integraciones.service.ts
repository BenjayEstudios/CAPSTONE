import { inject, Injectable } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../api/api.client";

// API para proveedores (KAN-228): tokens de API y webhook de aviso de venta,
// desde el panel del proveedor (GET/POST/DELETE /proveedor/integracion/...).
// Las fechas llegan como texto ISO.

export interface TokenApi {
  id: number;
  nombre: string;
  /** Primeros caracteres del token ("ctz_Ab12Cd34"): el token completo solo se ve al crearlo. */
  prefijo: string;
  creadoEn: string;
  creadoPor: string | null;
  ultimoUsoEn: string | null;
  revocadoEn: string | null;
  estado: "activo" | "revocado";
}

export interface TokenApiCreado extends TokenApi {
  token: string;
}

export interface WebhookProveedor {
  url: string;
  secreto: string;
  activo: boolean;
  actualizadoEn: string;
}

export interface EntregaWebhook {
  id: number;
  evento: "venta.pagada" | "prueba";
  ordenId: number | null;
  estado: "pendiente" | "enviando" | "entregada" | "fallida";
  intentos: number;
  proximoIntentoEn: string | null;
  ultimoCodigoHttp: number | null;
  ultimoError: string | null;
  entregadaEn: string | null;
  creadaEn: string;
}

@Injectable({ providedIn: "root" })
export class IntegracionesService {
  private readonly api = inject(ApiClient);

  tokens(): Promise<{ items: TokenApi[] }> {
    return firstValueFrom(this.api.get<{ items: TokenApi[] }>("/proveedor/integracion/tokens"));
  }

  crearToken(nombre: string): Promise<TokenApiCreado> {
    return firstValueFrom(this.api.post<TokenApiCreado>("/proveedor/integracion/tokens", { nombre }));
  }

  revocarToken(id: number): Promise<unknown> {
    return firstValueFrom(this.api.delete(`/proveedor/integracion/tokens/${id}`));
  }

  webhook(): Promise<{ webhook: WebhookProveedor | null }> {
    return firstValueFrom(this.api.get<{ webhook: WebhookProveedor | null }>("/proveedor/integracion/webhook"));
  }

  guardarWebhook(url: string, activo: boolean): Promise<{ webhook: WebhookProveedor }> {
    return firstValueFrom(this.api.put<{ webhook: WebhookProveedor }>("/proveedor/integracion/webhook", { url, activo }));
  }

  regenerarSecreto(): Promise<{ webhook: WebhookProveedor }> {
    return firstValueFrom(this.api.post<{ webhook: WebhookProveedor }>("/proveedor/integracion/webhook/secreto", {}));
  }

  enviarPrueba(): Promise<{ entrega: EntregaWebhook | null }> {
    return firstValueFrom(this.api.post<{ entrega: EntregaWebhook | null }>("/proveedor/integracion/webhook/prueba", {}));
  }

  entregas(): Promise<{ items: EntregaWebhook[] }> {
    return firstValueFrom(this.api.get<{ items: EntregaWebhook[] }>("/proveedor/integracion/webhook/entregas"));
  }
}
