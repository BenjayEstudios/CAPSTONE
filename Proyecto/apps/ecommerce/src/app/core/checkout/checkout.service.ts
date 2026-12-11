import { DOCUMENT } from "@angular/common";
import { inject, Injectable } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../api/api.client";
import {
  CalificacionEnvio,
  CodigoPasarela,
  Comuna,
  ConfirmarCarroRequest,
  DocumentoTributario,
  MedioPago,
  MetodosPago,
  OpcionesEntrega,
  OrdenCreada,
  OrdenDetalle,
  PagoIniciado
} from "../models/checkout.models";

// Llamadas del checkout (KAN-95, KAN-148, KAN-233). El backend crea la
// transaccion en la pasarela elegida (o la por defecto) y dice como llevar al
// comprador: Webpay pide un formulario POST con token_ws; PayPal, una
// redireccion GET a su URL de aprobacion.
@Injectable({ providedIn: "root" })
export class CheckoutService {
  private readonly api = inject(ApiClient);
  private comunasCache: Promise<Comuna[]> | null = null;

  opcionesEntrega(): Promise<OpcionesEntrega> {
    return firstValueFrom(this.api.get<OpcionesEntrega>("/carro/opciones-entrega"));
  }

  comunas(): Promise<Comuna[]> {
    this.comunasCache ??= firstValueFrom(this.api.get<Comuna[]>("/comunas")).catch((e) => {
      this.comunasCache = null;
      throw e;
    });
    return this.comunasCache;
  }

  confirmar(body: ConfirmarCarroRequest): Promise<OrdenCreada> {
    return firstValueFrom(this.api.post<OrdenCreada>("/carro/confirmar", body));
  }

  /** Pasarelas habilitadas para pagar con tarjeta (KAN-233). Publico. */
  metodosPago(): Promise<MetodosPago> {
    return firstValueFrom(this.api.get<MetodosPago>("/pagos/metodos"));
  }

  /**
   * Inicia el pago de la orden. `pasarela` solo viaja si el comprador eligio
   * una (KAN-233); sin ella el backend usa la pasarela por defecto.
   */
  iniciarPago(ordenId: number, medioPago: MedioPago = "tarjeta", pasarela?: CodigoPasarela): Promise<PagoIniciado> {
    const body = pasarela ? { medioPago, pasarela } : { medioPago };
    return firstValueFrom(this.api.post<PagoIniciado>(`/ordenes/${ordenId}/pago`, body));
  }

  orden(id: number): Promise<OrdenDetalle> {
    return firstValueFrom(this.api.get<OrdenDetalle>(`/ordenes/${id}`));
  }

  /** Boleta o factura y guias de la orden (existen cuando la orden esta pagada). */
  async documentos(ordenId: number): Promise<DocumentoTributario[]> {
    const r = await firstValueFrom(this.api.get<{ items: DocumentoTributario[] }>(`/documentos-tributarios?ordenId=${ordenId}&tamano=50`));
    return r.items;
  }

  /** Califica al proveedor de un envio entregado (KAN-99). */
  calificar(ordenEnvioId: number, puntaje: number, comentario: string | null): Promise<CalificacionEnvio> {
    return firstValueFrom(this.api.post<CalificacionEnvio>(`/ordenes/envios/${ordenEnvioId}/calificacion`, { puntaje, comentario }));
  }

  /** PDF del documento. El endpoint pide el token, por eso no sirve un enlace directo. */
  pdf(documentoId: number): Promise<Blob> {
    return firstValueFrom(this.api.getBlob(`/documentos-tributarios/${documentoId}/pdf`));
  }
}

// Envia al comprador a la pasarela. Aparte para poder reemplazarlo en los tests.
@Injectable({ providedIn: "root" })
export class NavegadorPasarela {
  private readonly document = inject(DOCUMENT);

  ir(url: string, token: string, metodo: "POST" | "GET" = "POST"): void {
    if (metodo === "GET") {
      this.document.location.assign(url);
      return;
    }
    const form = this.document.createElement("form");
    form.method = "POST";
    form.action = url;
    const input = this.document.createElement("input");
    input.type = "hidden";
    input.name = "token_ws";
    input.value = token;
    form.appendChild(input);
    this.document.body.appendChild(form);
    form.submit();
  }
}
