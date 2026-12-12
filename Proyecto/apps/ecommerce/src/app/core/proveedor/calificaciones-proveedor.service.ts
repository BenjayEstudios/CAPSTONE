import { inject, Injectable } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../api/api.client";

// Calificaciones que recibio el proveedor de la sesion (KAN-246). Misma forma
// que usa la app movil en "Reseñas": apps/mobile/API_CONTRACT.md, seccion
// GET /calificaciones/recibidas (API de KAN-200).

export type Puntaje = "1" | "2" | "3" | "4" | "5";

export interface CalificacionRecibida {
  id: number;
  ordenEnvioId: number;
  ordenCodigo: string;
  /** Organizacion compradora. */
  cliente: string;
  puntaje: number;
  comentario: string | null;
  creadaEn: string;
}

export interface CalificacionesRecibidas {
  /** promedio es null si todavia no tiene calificaciones. */
  resumen: { promedio: number | null; cantidad: number; distribucion: Record<Puntaje, number> };
  entregasATiempoPct: number | null;
  items: CalificacionRecibida[];
  total: number;
  pagina: number;
  tamano: number;
}

@Injectable({ providedIn: "root" })
export class CalificacionesProveedorService {
  private readonly api = inject(ApiClient);

  /** GET /calificaciones/recibidas, de la mas nueva a la mas antigua. */
  recibidas(pagina = 1, tamano = 20): Promise<CalificacionesRecibidas> {
    return firstValueFrom(this.api.get<CalificacionesRecibidas>(`/calificaciones/recibidas?pagina=${pagina}&tamano=${tamano}`));
  }
}
