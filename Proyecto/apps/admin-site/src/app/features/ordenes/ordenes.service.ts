import { HttpParams } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { ApiClient } from "../../core/api/api.client";
import {
  DocumentosRespuesta, EmisionDocumentosRespuesta, FiltrosOrdenes, OrdenDetalle, OrdenesAdminRespuesta
} from "../../core/models/ordenes.models";

/** Query de GET /admin/ordenes: solo los filtros con valor, mas pagina y tamano. */
export function construirParams(f: FiltrosOrdenes): HttpParams {
  let p = new HttpParams();
  for (const k of ["estado", "medioPago", "comunaId", "desde", "hasta", "problema"] as const) {
    const v = f[k];
    if (v) p = p.set(k, v);
  }
  const q = f.q?.trim();
  if (q) p = p.set("q", q);
  return p.set("pagina", String(f.pagina ?? 1)).set("tamano", String(f.tamano ?? 20));
}

@Injectable({ providedIn: "root" })
export class OrdenesService {
  private readonly api = inject(ApiClient);

  /** Listado del panel con filtros (2026-12-12); el detalle sigue en GET /ordenes/:id. */
  listar(f: FiltrosOrdenes) {
    return this.api.get<OrdenesAdminRespuesta>(`/admin/ordenes?${construirParams(f).toString()}`);
  }
  obtener(id: number) {
    return this.api.get<OrdenDetalle>(`/ordenes/${id}`);
  }
  documentos(ordenId: number) {
    return this.api.get<DocumentosRespuesta>(`/documentos-tributarios?ordenId=${ordenId}&tamano=100`);
  }
  /** Idempotente: emite boleta/factura y una guia por envio; solo para ordenes pagadas. */
  emitirDocumentos(ordenId: number) {
    return this.api.post<EmisionDocumentosRespuesta>(`/ordenes/${ordenId}/documentos`, {});
  }
  /** Descarga el PDF (requiere el token Bearer, por eso no es un enlace directo). */
  pdf(pdfUrl: string) {
    return this.api.getBlob(pdfUrl);
  }
}
