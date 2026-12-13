import { Component, DestroyRef, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { DashboardCatalogo } from "../../core/models/dashboard.models";
import { BusquedasSinResultadoComponent } from "./busquedas-sin-resultado.component";
import { DashboardService } from "./dashboard.service";
import { etiquetaMes, formatoTasa, mensajeErrorDashboard, mesLocalActual } from "./dashboard.util";
import { SaludCatalogoComponent } from "./salud-catalogo.component";
import { SelectorMesComponent } from "../../shared/ui/selector-mes.component";
import { CargandoComponent } from "../../shared/ui/cargando.component";

// Dashboard del editor de catálogo (KAN-223): salud del catálogo y búsquedas
// sin resultado, sin órdenes ni montos (GET /dashboard/catalogo).
@Component({
  selector: "app-dashboard-catalogo",
  standalone: true,
  imports: [CargandoComponent, SaludCatalogoComponent, BusquedasSinResultadoComponent, SelectorMesComponent],
  templateUrl: "./dashboard-catalogo.component.html",
  styleUrl: "./dashboard.component.css"
})
export class DashboardCatalogoComponent {
  private readonly svc = inject(DashboardService);
  private readonly destroyRef = inject(DestroyRef);
  private solicitud = 0;

  readonly etiquetaMes = etiquetaMes;
  readonly tasa = formatoTasa;
  readonly mesMax = mesLocalActual();
  readonly datos = signal<DashboardCatalogo | null>(null);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly mes = signal<string | undefined>(undefined);

  constructor() {
    this.cargar();
  }

  cargar() {
    const id = ++this.solicitud;
    this.cargando.set(true);
    this.error.set(null);
    this.svc.catalogo(this.mes()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (d) => {
        if (id !== this.solicitud) return;
        this.datos.set(d);
        this.cargando.set(false);
      },
      error: (e) => {
        if (id !== this.solicitud) return;
        this.error.set(mensajeErrorDashboard(e));
        this.cargando.set(false);
      }
    });
  }

  onMes(valor: string) {
    if (!/^\d{4}-\d{2}$/.test(valor)) return;
    this.mes.set(valor);
    this.cargar();
  }
}
