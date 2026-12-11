import { HttpParams } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { ApiClient } from "../../core/api/api.client";
import { EstadoColaTrabajos, EstadoTrabajoFallido, TrabajoFallido, TrabajosFallidosRespuesta } from "../../core/models/cola-trabajos.models";

// Cola de trabajos (KAN-237): estado de Redis y de la cola, y los trabajos
// que agotaron sus reintentos. Mismo permiso que Tareas programadas.
@Injectable({ providedIn: "root" })
export class ColaTrabajosService {
  private readonly api = inject(ApiClient);

  estado() {
    return this.api.get<EstadoColaTrabajos>("/cola-trabajos");
  }
  fallidos(f: { estado?: EstadoTrabajoFallido | ""; pagina?: number; tamano?: number }) {
    let p = new HttpParams().set("pagina", String(f.pagina ?? 1)).set("tamano", String(f.tamano ?? 20));
    if (f.estado) p = p.set("estado", f.estado);
    return this.api.get<TrabajosFallidosRespuesta>(`/cola-trabajos/fallidos?${p.toString()}`);
  }
  reintentar(id: number) {
    return this.api.post<TrabajoFallido>(`/cola-trabajos/fallidos/${id}/reintentar`, {});
  }
  descartar(id: number) {
    return this.api.post<TrabajoFallido>(`/cola-trabajos/fallidos/${id}/descartar`, {});
  }
}
