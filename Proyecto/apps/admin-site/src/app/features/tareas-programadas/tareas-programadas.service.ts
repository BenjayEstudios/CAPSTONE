import { HttpParams } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { ApiClient } from "../../core/api/api.client";
import {
  CambiosTarea, EjecucionesRespuesta, FiltrosEjecuciones, Previsualizacion, ResultadoEjecutar, TareaProgramada,
  TareasProgramadasRespuesta
} from "../../core/models/tareas-programadas.models";

export function construirParamsEjecuciones(f: FiltrosEjecuciones): HttpParams {
  let p = new HttpParams();
  if (f.clave) p = p.set("clave", f.clave);
  if (f.estado) p = p.set("estado", f.estado);
  return p.set("pagina", String(f.pagina ?? 1)).set("tamano", String(f.tamano ?? 20));
}

@Injectable({ providedIn: "root" })
export class TareasProgramadasService {
  private readonly api = inject(ApiClient);

  listar() {
    return this.api.get<TareasProgramadasRespuesta>("/tareas-programadas");
  }
  previsualizar(expresion: string, zona: string) {
    const p = new HttpParams().set("expresion", expresion).set("zona", zona);
    return this.api.get<Previsualizacion>(`/tareas-programadas/previsualizar?${p.toString()}`);
  }
  actualizar(clave: string, cambios: CambiosTarea) {
    return this.api.patch<TareaProgramada>(`/tareas-programadas/${encodeURIComponent(clave)}`, cambios);
  }
  ejecutar(clave: string) {
    return this.api.post<ResultadoEjecutar>(`/tareas-programadas/${encodeURIComponent(clave)}/ejecutar`, {});
  }
  ejecuciones(f: FiltrosEjecuciones) {
    return this.api.get<EjecucionesRespuesta>(`/tareas-programadas/ejecuciones?${construirParamsEjecuciones(f).toString()}`);
  }
}
