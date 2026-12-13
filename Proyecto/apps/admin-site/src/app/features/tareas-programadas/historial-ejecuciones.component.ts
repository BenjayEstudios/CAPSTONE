import { DatePipe } from "@angular/common";
import { Component, DestroyRef, inject, input, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { Ejecucion, TareaProgramada } from "../../core/models/tareas-programadas.models";
import { TareasProgramadasService } from "./tareas-programadas.service";
import { ETIQUETA_ESTADO_EJECUCION, ETIQUETA_ORIGEN, duracionLegible, mensajeErrorTareas } from "./tareas-programadas.util";
import { CargandoComponent } from "../../shared/ui/cargando.component";

const TAMANO = 20;

// Historial de ejecuciones (GET /tareas-programadas/ejecuciones), paginado y
// filtrable por tarea. El componente padre llama a cargar() despues de
// ejecutar una tarea a mano.
@Component({
  selector: "app-historial-ejecuciones",
  standalone: true,
  imports: [CargandoComponent, DatePipe],
  templateUrl: "./historial-ejecuciones.component.html",
  styleUrl: "./tareas-programadas.component.css"
})
export class HistorialEjecucionesComponent {
  private readonly svc = inject(TareasProgramadasService);
  private readonly destroyRef = inject(DestroyRef);
  private solicitud = 0;

  /** Opciones del filtro "Tarea". */
  readonly tareas = input<Pick<TareaProgramada, "clave" | "nombre">[]>([]);

  // Indexadas por string: si el backend agrega un valor nuevo se muestra tal cual.
  readonly etiquetaOrigen: Record<string, string | undefined> = ETIQUETA_ORIGEN;
  readonly etiquetaEstado: Record<string, string | undefined> = ETIQUETA_ESTADO_EJECUCION;
  readonly duracion = duracionLegible;

  readonly items = signal<Ejecucion[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly clave = signal("");
  readonly estado = signal("");
  readonly pagina = signal(1);
  readonly total = signal(0);
  readonly totalPaginas = signal(0);

  constructor() {
    this.cargar();
  }

  onTarea(v: string): void {
    this.clave.set(v);
    this.pagina.set(1);
    this.cargar();
  }

  onEstado(v: string): void {
    this.estado.set(v);
    this.pagina.set(1);
    this.cargar();
  }

  irAPagina(n: number): void {
    if (n < 1 || n > this.totalPaginas() || n === this.pagina()) return;
    this.pagina.set(n);
    this.cargar();
  }

  cargar(): void {
    const id = ++this.solicitud;
    this.cargando.set(true);
    this.error.set(null);
    this.svc
      .ejecuciones({ clave: this.clave(), estado: this.estado(), pagina: this.pagina(), tamano: TAMANO })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          if (id !== this.solicitud) return;
          this.items.set(r.items);
          this.total.set(r.total);
          this.totalPaginas.set(r.totalPaginas);
          this.cargando.set(false);
        },
        error: (e) => {
          if (id !== this.solicitud) return;
          this.items.set([]);
          this.error.set(mensajeErrorTareas(e));
          this.cargando.set(false);
        }
      });
  }
}
