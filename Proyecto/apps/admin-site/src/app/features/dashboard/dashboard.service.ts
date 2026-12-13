import { inject, Injectable } from "@angular/core";
import { ApiClient } from "../../core/api/api.client";
import { AnalisisDescriptivo, DashboardCatalogo, EstadisticasPlataforma, KpisDashboard, PeriodoAnalisis, ResumenDashboard } from "../../core/models/dashboard.models";

@Injectable({ providedIn: "root" })
export class DashboardService {
  private readonly api = inject(ApiClient);

  resumen(mes?: string) {
    return this.api.get<ResumenDashboard>(`/dashboard/resumen${mes ? `?mes=${encodeURIComponent(mes)}` : ""}`);
  }

  /** Dashboard del editor de catalogo (KAN-223): salud del catalogo y busquedas sin resultado, sin ordenes. */
  catalogo(mes?: string) {
    return this.api.get<DashboardCatalogo>(`/dashboard/catalogo${mes ? `?mes=${encodeURIComponent(mes)}` : ""}`);
  }

  /** KPIs de la plataforma (KAN-220): embudo vista -> clic -> conversion real y busquedas sin resultado. */
  kpis(mes?: string) {
    return this.api.get<KpisDashboard>(`/dashboard/kpis${mes ? `?mes=${encodeURIComponent(mes)}` : ""}`);
  }

  /** Trafico y demanda del rango [desde, hasta] (yyyy-mm-dd, inclusivos). */
  trafico(desde: string, hasta: string) {
    return this.api.get<EstadisticasPlataforma>(
      `/estadisticas/plataforma?desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}`
    );
  }

  /** BI descriptivo: ultimos 7/30/90 dias o un mes calendario, vs el periodo anterior equivalente. */
  analisis(periodo: PeriodoAnalisis, mes?: string) {
    const q = new URLSearchParams({ periodo });
    if (periodo === "mes" && mes) q.set("mes", mes);
    return this.api.get<AnalisisDescriptivo>(`/dashboard/analisis?${q.toString()}`);
  }
}
