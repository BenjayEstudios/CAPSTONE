import { HttpClient, HttpParams } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { map } from "rxjs";
import { ApiClient } from "../../core/api/api.client";
import {
  CorridasRespuesta, FiltrosLiquidaciones, Liquidacion, LiquidacionDetalle, LiquidacionesRespuesta, ResultadoGeneracion
} from "../../core/models/liquidaciones.models";
import { nombreArchivoNomina, normalizarLiquidacion } from "./liquidaciones.util";

export function construirParams(f: FiltrosLiquidaciones): HttpParams {
  let p = new HttpParams();
  if (f.proveedorId !== undefined && f.proveedorId !== "") p = p.set("proveedorId", String(f.proveedorId));
  if (f.estado) p = p.set("estado", f.estado);
  if (f.tipo) p = p.set("tipo", f.tipo);
  if (f.desde) p = p.set("desde", f.desde);
  if (f.hasta) p = p.set("hasta", f.hasta);
  return p.set("pagina", String(f.pagina ?? 1)).set("tamano", String(f.tamano ?? 20));
}

@Injectable({ providedIn: "root" })
export class LiquidacionesService {
  private readonly api = inject(ApiClient);
  private readonly http = inject(HttpClient);

  listar(f: FiltrosLiquidaciones) {
    return this.api
      .get<LiquidacionesRespuesta>(`/liquidaciones?${construirParams(f).toString()}`)
      .pipe(map((r) => ({ ...r, items: r.items.map(normalizarLiquidacion) })));
  }
  obtener(id: number) {
    return this.api.get<LiquidacionDetalle>(`/liquidaciones/${id}`).pipe(map(normalizarLiquidacion));
  }
  pagar(id: number, fechaPago: string) {
    return this.api.post<Liquidacion>(`/liquidaciones/${id}/pagar`, { fechaPago });
  }
  generar(desde: string, hasta: string) {
    return this.api.post<ResultadoGeneracion>("/liquidaciones/generar", { desde, hasta });
  }

  /** 2026-12-12: nominas de pago (una por corrida que genero liquidaciones). */
  corridas(pagina = 1, tamano = 10) {
    return this.api.get<CorridasRespuesta>(`/liquidaciones/corridas?pagina=${pagina}&tamano=${tamano}`);
  }

  /**
   * El Excel de la nomina de una corrida. Se pide con observe "response" (el
   * ApiClient solo entrega el cuerpo) para leer el nombre del archivo de
   * Content-Disposition; si no viene, nomina-pago-<id>.xlsx.
   */
  nomina(id: number) {
    return this.http
      .get(`${this.api.baseUrl}/liquidaciones/corridas/${id}/nomina`, { responseType: "blob", observe: "response" })
      .pipe(map((r) => ({ blob: r.body ?? new Blob(), nombre: nombreArchivoNomina(r.headers.get("Content-Disposition"), id) })));
  }
}
