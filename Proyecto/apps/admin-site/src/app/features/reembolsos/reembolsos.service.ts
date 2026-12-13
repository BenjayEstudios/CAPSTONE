import { HttpParams } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { ApiClient } from "../../core/api/api.client";
import {
  CrearReembolsoBody, FiltrosReembolsos, ReembolsoCreado, ReembolsosRespuesta, ResumenReembolsos
} from "../../core/models/reembolsos.models";

/** Query de GET /reembolsos: solo los filtros con valor, mas pagina y tamano. */
export function construirParamsReembolsos(f: FiltrosReembolsos): HttpParams {
  let p = new HttpParams();
  for (const k of ["devolucion", "tipo", "desde", "hasta"] as const) {
    const v = f[k];
    if (v) p = p.set(k, v);
  }
  const q = f.q?.trim();
  if (q) p = p.set("q", q);
  return p.set("pagina", String(f.pagina ?? 1)).set("tamano", String(f.tamano ?? 20));
}

@Injectable({ providedIn: "root" })
export class ReembolsosService {
  private readonly api = inject(ApiClient);

  /** Reembolsos emitidos (notas de credito) con filtros (2026-12-12). */
  listar(f: FiltrosReembolsos) {
    return this.api.get<ReembolsosRespuesta>(`/reembolsos?${construirParamsReembolsos(f).toString()}`);
  }
  buscar(codigo: string) {
    return this.api.get<ResumenReembolsos>(`/reembolsos/buscar?${new HttpParams().set("codigo", codigo.trim()).toString()}`);
  }
  crear(ordenId: number, body: CrearReembolsoBody) {
    return this.api.post<ReembolsoCreado>(`/ordenes/${ordenId}/reembolsos`, body);
  }
  /** Descarga el PDF (requiere el token Bearer, por eso no es un enlace directo). */
  pdf(pdfUrl: string) {
    return this.api.getBlob(pdfUrl);
  }
}
