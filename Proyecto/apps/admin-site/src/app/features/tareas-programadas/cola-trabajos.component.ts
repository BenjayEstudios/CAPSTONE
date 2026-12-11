import { DatePipe } from "@angular/common";
import { Component, DestroyRef, computed, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { EstadoColaTrabajos, EstadoTrabajoFallido, TrabajoFallido } from "../../core/models/cola-trabajos.models";
import { SessionState } from "../../core/state/session.state";
import { ColaTrabajosService } from "./cola-trabajos.service";

const TAMANO = 20;

export const ETIQUETA_ESTADO_FALLIDO: Record<EstadoTrabajoFallido, string> = {
  pendiente: "Pendiente",
  reencolado: "En la cola",
  resuelto: "Resuelto",
  descartado: "Descartado"
};

/** Clase del badge (reusa las de Tareas programadas). */
export const CLASE_ESTADO_FALLIDO: Record<EstadoTrabajoFallido, string> = {
  pendiente: "error",
  reencolado: "en-curso",
  resuelto: "ok",
  descartado: "pausada"
};

export function megas(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return "sin tope";
  return `${(bytes / (1024 * 1024)).toLocaleString("es-CL", { maximumFractionDigits: 1 })} MB`;
}

/** Descripcion corta del trabajo: para un correo, destinatario y asunto. */
export function describirTrabajo(t: Pick<TrabajoFallido, "cola" | "nombre" | "datos">): string {
  const c = t.datos?.correo;
  if (t.cola === "correos" && c) return `${c.asunto ?? "(sin asunto)"} → ${c.para ?? "?"}`;
  return `${t.cola}:${t.nombre}`;
}

interface ErrorHttp {
  status?: number;
  error?: { error?: { code?: string; message?: string } } | null;
}

export function mensajeErrorCola(e: ErrorHttp): string {
  const message = e?.error?.error?.message;
  if (e?.status === 0) return "No se pudo conectar con el servidor. Revisa tu conexión e intenta de nuevo.";
  if (e?.status === 401) return "Tu sesión expiró. Vuelve a ingresar.";
  if (e?.status === 403) return "No tienes permiso para esta acción.";
  if (e?.status === 503) return message || "La cola no está disponible (Redis no responde). Intenta en un momento.";
  return message || "No se pudo completar la operación. Intenta de nuevo.";
}

// Cola de trabajos (KAN-237), dentro de Tareas programadas: si hay Redis,
// cuantos trabajos esperan o se reintentan; y los que agotaron sus intentos,
// para reintentarlos o descartarlos (gestionar_tareas en total).
@Component({
  selector: "app-cola-trabajos",
  standalone: true,
  imports: [DatePipe],
  templateUrl: "./cola-trabajos.component.html",
  styleUrl: "./tareas-programadas.component.css"
})
export class ColaTrabajosComponent {
  private readonly svc = inject(ColaTrabajosService);
  private readonly sesion = inject(SessionState);
  private readonly destroyRef = inject(DestroyRef);
  private solicitud = 0;

  readonly etiqueta = ETIQUETA_ESTADO_FALLIDO;
  readonly clase = CLASE_ESTADO_FALLIDO;
  readonly megas = megas;
  readonly describir = describirTrabajo;

  readonly puedeEscribir = computed(() => this.sesion.usuario()?.permisos?.["gestionar_tareas"] === "total");
  readonly estado = signal<EstadoColaTrabajos | null>(null);
  readonly items = signal<TrabajoFallido[]>([]);
  readonly filtro = signal<EstadoTrabajoFallido | "">("pendiente");
  readonly pagina = signal(1);
  readonly total = signal(0);
  readonly totalPaginas = signal(1);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  /** id del trabajo con una accion en curso. */
  readonly ocupado = signal<number | null>(null);

  constructor() {
    this.cargar();
  }

  onFiltro(v: string): void {
    this.filtro.set(v as EstadoTrabajoFallido | "");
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
      .estado()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (e) => id === this.solicitud && this.estado.set(e), error: () => id === this.solicitud && this.estado.set(null) });
    this.svc
      .fallidos({ estado: this.filtro(), pagina: this.pagina(), tamano: TAMANO })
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
          this.error.set(mensajeErrorCola(e));
          this.cargando.set(false);
        }
      });
  }

  reintentar(t: TrabajoFallido): void {
    this.accion(t, this.svc.reintentar(t.id), (r) =>
      r.estado === "reencolado" ? "Trabajo enviado de nuevo a la cola." : r.estado === "resuelto" ? "Listo: el trabajo se completó." : "Volvió a fallar."
    );
  }

  descartar(t: TrabajoFallido): void {
    this.accion(t, this.svc.descartar(t.id), () => "Trabajo descartado.");
  }

  private accion(t: TrabajoFallido, obs: ReturnType<ColaTrabajosService["reintentar"]>, texto: (r: TrabajoFallido) => string): void {
    this.ocupado.set(t.id);
    this.aviso.set(null);
    this.error.set(null);
    obs.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (r) => {
        this.ocupado.set(null);
        this.aviso.set(texto(r));
        this.cargar();
      },
      error: (e) => {
        this.ocupado.set(null);
        this.error.set(mensajeErrorCola(e));
      }
    });
  }
}
