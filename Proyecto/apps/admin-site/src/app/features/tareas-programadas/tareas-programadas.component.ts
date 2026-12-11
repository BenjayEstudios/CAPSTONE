import { DatePipe } from "@angular/common";
import {
  Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { Observable, Subject, catchError, debounceTime, map, of, switchMap } from "rxjs";
import { Previsualizacion, TareaProgramada } from "../../core/models/tareas-programadas.models";
import { SessionState } from "../../core/state/session.state";
import { HistorialEjecucionesComponent } from "./historial-ejecuciones.component";
import { TareasProgramadasService } from "./tareas-programadas.service";
import {
  EJEMPLOS_CRON, ZONAS_HORARIAS, duracionLegible, estadoTarea, etiquetaResultado, fechaHoraConDia, mensajeErrorTareas,
  mensajeEjecucion, validarCronNoVacio
} from "./tareas-programadas.util";
import { CargandoComponent } from "../../shared/ui/cargando.component";

/** Lo que muestra la vista previa: respuesta del backend, error local o error HTTP. */
type EstadoPrevia = { tipo: "cargando" } | { tipo: "respuesta"; r: Previsualizacion } | { tipo: "fallo"; mensaje: string };

const DEBOUNCE_MS = 300;

// Tareas programadas (KAN-235): horario de cada job, activar/pausar,
// ejecutar a mano e historial. Escribir exige `gestionar_tareas` en total;
// con parcial la pantalla es de solo lectura.
@Component({
  selector: "app-tareas-programadas",
  standalone: true,
  imports: [CargandoComponent, DatePipe, HistorialEjecucionesComponent],
  templateUrl: "./tareas-programadas.component.html",
  styleUrl: "./tareas-programadas.component.css"
})
export class TareasProgramadasComponent {
  private readonly svc = inject(TareasProgramadasService);
  private readonly sesion = inject(SessionState);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly previa$ = new Subject<{ expresion: string; zona: string } | null>();
  private solicitud = 0;

  readonly historial = viewChild(HistorialEjecucionesComponent);
  private readonly campoExpresion = viewChild<ElementRef<HTMLInputElement>>("campoExpresion");
  private readonly avisos = viewChild<ElementRef<HTMLElement>>("avisos");

  readonly ejemplos = EJEMPLOS_CRON;
  readonly estadoTarea = estadoTarea;
  readonly etiquetaResultado = etiquetaResultado;
  readonly duracion = duracionLegible;
  readonly fechaHoraConDia = fechaHoraConDia;

  readonly tareas = signal<TareaProgramada[]>([]);
  readonly planificadorActivo = signal(true);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);

  /** Escribir (interruptor, horario, ejecutar) exige nivel total del permiso. */
  readonly puedeEscribir = computed(() => this.sesion.usuario()?.permisos?.["gestionar_tareas"] === "total");

  readonly aviso = signal<string | null>(null);
  readonly errorAccion = signal<string | null>(null);
  /** Clave de la tarea cuyo interruptor se esta guardando. */
  readonly cambiandoActiva = signal<string | null>(null);

  // ejecutar en dos pasos
  readonly confirmandoEjecutar = signal<string | null>(null);
  readonly ejecutando = signal<string | null>(null);

  // panel de horario
  readonly editando = signal<TareaProgramada | null>(null);
  readonly expresion = signal("");
  readonly zona = signal("America/Santiago");
  readonly previa = signal<EstadoPrevia | null>(null);
  readonly guardando = signal(false);
  readonly errorGuardar = signal<string | null>(null);
  readonly zonas = computed(() => {
    const actual = this.editando()?.zonaHoraria;
    return actual && !ZONAS_HORARIAS.some((z) => z.valor === actual)
      ? [...ZONAS_HORARIAS, { valor: actual, etiqueta: actual }]
      : ZONAS_HORARIAS;
  });
  readonly sinCambios = computed(() => {
    const t = this.editando();
    return !!t && t.expresionCron === this.expresion().trim() && t.zonaHoraria === this.zona();
  });
  readonly previaRespuesta = computed(() => {
    const p = this.previa();
    return p?.tipo === "respuesta" ? p.r : null;
  });
  readonly previaFallo = computed(() => {
    const p = this.previa();
    return p?.tipo === "fallo" ? p.mensaje : null;
  });
  readonly previaInvalida = computed(() => this.previaRespuesta()?.valida === false);

  constructor() {
    this.previa$
      .pipe(
        debounceTime(DEBOUNCE_MS),
        switchMap((v): Observable<EstadoPrevia | null> => {
          if (v === null) return of(null);
          const local = validarCronNoVacio(v.expresion);
          if (local) return of({ tipo: "respuesta", r: { valida: false, error: local } });
          return this.svc.previsualizar(v.expresion.trim(), v.zona).pipe(
            map((r): EstadoPrevia => ({ tipo: "respuesta", r })),
            catchError((e) => of<EstadoPrevia>({ tipo: "fallo", mensaje: mensajeErrorTareas(e) }))
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((p) => this.previa.set(p));
    this.cargar();
  }

  reintentar(): void { this.cargar(); }

  // --- interruptor ---
  alternarActiva(t: TareaProgramada): void {
    if (this.cambiandoActiva()) return;
    this.cambiandoActiva.set(t.clave);
    this.limpiarAvisos();
    this.svc.actualizar(t.clave, { activa: !t.activa }).subscribe({
      next: (act) => {
        this.cambiandoActiva.set(null);
        this.reemplazar(act);
        this.aviso.set(`${act.nombre}: ${act.activa ? "activada" : "pausada"}.`);
      },
      error: (e) => {
        this.cambiandoActiva.set(null);
        this.errorAccion.set(`${t.nombre}: ${mensajeErrorTareas(e)}`);
      }
    });
  }

  // --- ejecutar ahora ---
  pedirEjecutar(t: TareaProgramada): void {
    this.limpiarAvisos();
    this.confirmandoEjecutar.set(t.clave);
  }
  cancelarEjecutar(): void { this.confirmandoEjecutar.set(null); }
  confirmarEjecutar(t: TareaProgramada): void {
    if (this.ejecutando()) return;
    this.ejecutando.set(t.clave);
    this.limpiarAvisos();
    this.svc.ejecutar(t.clave).subscribe({
      next: (r) => {
        this.ejecutando.set(null);
        this.confirmandoEjecutar.set(null);
        const m = mensajeEjecucion(r);
        if (m.tipo === "aviso") this.aviso.set(`${t.nombre}: ${m.texto}`);
        else this.errorAccion.set(`${t.nombre}: ${m.texto}`);
        this.enfocarAvisos();
        this.recargarTodo();
      },
      error: (e) => {
        this.ejecutando.set(null);
        this.confirmandoEjecutar.set(null);
        this.errorAccion.set(`${t.nombre}: ${mensajeErrorTareas(e)}`);
        this.enfocarAvisos();
        this.recargarTodo();
      }
    });
  }

  // --- panel de horario ---
  abrirEditar(t: TareaProgramada): void {
    this.limpiarAvisos();
    this.confirmandoEjecutar.set(null);
    this.editando.set(t);
    this.expresion.set(t.expresionCron);
    this.zona.set(t.zonaHoraria);
    this.errorGuardar.set(null);
    this.pedirPrevia();
    afterNextRender(() => this.campoExpresion()?.nativeElement.focus(), { injector: this.injector });
  }
  cerrarEditar(): void {
    this.editando.set(null);
    this.previa$.next(null);
    this.previa.set(null);
    this.errorGuardar.set(null);
  }
  onExpresion(v: string): void {
    this.expresion.set(v);
    this.pedirPrevia();
  }
  onZona(v: string): void {
    this.zona.set(v);
    this.pedirPrevia();
  }
  usarEjemplo(expresion: string): void {
    this.expresion.set(expresion);
    this.pedirPrevia();
  }
  guardarHorario(): void {
    const t = this.editando();
    if (!t || this.guardando()) return;
    const local = validarCronNoVacio(this.expresion());
    if (local) {
      this.errorGuardar.set(local);
      return;
    }
    this.guardando.set(true);
    this.errorGuardar.set(null);
    this.svc.actualizar(t.clave, { expresionCron: this.expresion().trim(), zonaHoraria: this.zona() }).subscribe({
      next: (act) => {
        this.guardando.set(false);
        this.reemplazar(act);
        this.cerrarEditar();
        this.aviso.set(`${act.nombre}: horario actualizado (${act.descripcionHorario}).`);
        this.enfocarAvisos();
      },
      error: (e) => {
        this.guardando.set(false);
        this.errorGuardar.set(mensajeErrorTareas(e));
      }
    });
  }

  private pedirPrevia(): void {
    this.previa.set({ tipo: "cargando" });
    this.previa$.next({ expresion: this.expresion(), zona: this.zona() });
  }

  /** Lleva el foco (y la vista) al resultado: la fila puede estar lejos del aviso. */
  private enfocarAvisos(): void {
    afterNextRender(() => this.avisos()?.nativeElement.focus(), { injector: this.injector });
  }

  private limpiarAvisos(): void {
    this.aviso.set(null);
    this.errorAccion.set(null);
  }

  private reemplazar(act: TareaProgramada): void {
    this.tareas.update((xs) => xs.map((x) => (x.clave === act.clave ? act : x)));
  }

  private recargarTodo(): void {
    this.cargar();
    this.historial()?.cargar();
  }

  private cargar(): void {
    const id = ++this.solicitud;
    this.cargando.set(true);
    this.error.set(null);
    this.svc.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (r) => {
        if (id !== this.solicitud) return;
        this.tareas.set(r.items);
        this.planificadorActivo.set(r.planificadorActivo);
        this.cargando.set(false);
        // El panel abierto muestra la version recien cargada de su tarea.
        const ed = this.editando();
        if (ed) this.editando.set(r.items.find((x) => x.clave === ed.clave) ?? ed);
      },
      error: (e) => {
        if (id !== this.solicitud) return;
        this.error.set(mensajeErrorTareas(e));
        this.cargando.set(false);
      }
    });
  }
}
