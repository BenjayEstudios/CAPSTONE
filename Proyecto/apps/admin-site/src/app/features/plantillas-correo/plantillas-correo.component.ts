import { DatePipe } from "@angular/common";
import { Component, computed, ElementRef, inject, OnDestroy, OnInit, signal, ViewChild } from "@angular/core";
import { DomSanitizer, SafeHtml } from "@angular/platform-browser";
import { BorradorPlantilla, PlantillaCorreo, VistaPreviaCorreo } from "../../core/models/plantillas-correo.models";
import { SessionState } from "../../core/state/session.state";
import { PlantillasCorreoService } from "./plantillas-correo.service";
import {
  ANCHOS_VISTA, AnchoVista, borradorDe, CampoPlantilla, contenidoDe, hayCambios, insertarEnTexto, leerDestinatarios, marcaVariable,
  MAXIMO_DESTINATARIOS_PRUEBA, mensajeErrorPlantillas, paraEnviar, filtrarPlantillas, FiltroEstadoPlantilla
} from "./plantillas-correo.util";
import { CargandoComponent } from "../../shared/ui/cargando.component";

// Plantillas de correo (KAN-234): lista de los correos del sistema, editor de
// asunto y cuerpo con las variables del evento, vista previa con datos de
// ejemplo (la arma el backend, mismo render que el envio real: el correo
// completo con el diseno de Cotizapp, en un iframe con sandbox, a ancho de
// escritorio o de movil), activar o desactivar y correo de prueba.
@Component({
  selector: "app-plantillas-correo",
  standalone: true,
  imports: [CargandoComponent, DatePipe],
  templateUrl: "./plantillas-correo.component.html",
  styleUrl: "./plantillas-correo.component.css"
})
export class PlantillasCorreoComponent implements OnInit, OnDestroy {
  private readonly svc = inject(PlantillasCorreoService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly session = inject(SessionState);

  @ViewChild("campoAsunto") campoAsunto?: ElementRef<HTMLInputElement>;
  @ViewChild("campoHtml") campoHtml?: ElementRef<HTMLTextAreaElement>;
  @ViewChild("campoTexto") campoTexto?: ElementRef<HTMLTextAreaElement>;

  readonly marcaVariable = marcaVariable;
  readonly anchos = ANCHOS_VISTA;
  readonly opcionesAncho: AnchoVista[] = ["escritorio", "movil"];

  readonly plantillas = signal<PlantillaCorreo[]>([]);
  // Filtros de la lista (2026-12-12): texto y estado, en el cliente (son pocos correos).
  readonly filtroTexto = signal("");
  readonly filtroEstado = signal<FiltroEstadoPlantilla>("");
  readonly visibles = computed(() => filtrarPlantillas(this.plantillas(), this.filtroTexto(), this.filtroEstado()));
  readonly seleccion = signal<string | null>(null);
  readonly borrador = signal<BorradorPlantilla | null>(null);
  readonly campoActivo = signal<CampoPlantilla>("cuerpoHtml");
  readonly vista = signal<VistaPreviaCorreo | null>(null);
  readonly verTexto = signal(false);
  readonly anchoVista = signal<AnchoVista>("escritorio");
  /** Destinatarios de la prueba, separados por coma; parte con el correo del admin conectado. */
  readonly paraPrueba = signal(this.session.usuario()?.email ?? "");
  readonly destinatariosPrueba = computed(() => leerDestinatarios(this.paraPrueba()));
  readonly maximoDestinatarios = MAXIMO_DESTINATARIOS_PRUEBA;

  readonly cargando = signal(false);
  readonly guardando = signal(false);
  readonly enviando = signal(false);
  readonly error = signal<string | null>(null);
  readonly errorAccion = signal<string | null>(null);
  readonly ok = signal<string | null>(null);
  readonly confirmandoRestaurar = signal(false);
  /** Clave a la que se quiere cambiar con cambios sin guardar. */
  readonly cambioPendiente = signal<string | null>(null);

  readonly actual = computed(() => this.plantillas().find((p) => p.clave === this.seleccion()) ?? null);
  readonly sucio = computed(() => hayCambios(this.actual(), this.borrador()));
  readonly htmlVista = computed<SafeHtml | null>(() => {
    const v = this.vista();
    // Se muestra dentro de un iframe con sandbox vacio (sin scripts ni mismo origen).
    return v ? this.sanitizer.bypassSecurityTrustHtml(v.html) : null;
  });

  private temporizador: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    this.cargar();
  }

  ngOnDestroy(): void {
    if (this.temporizador) clearTimeout(this.temporizador);
  }

  cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.svc.listar().subscribe({
      next: (r) => {
        this.plantillas.set(r.plantillas);
        this.cargando.set(false);
        const clave = this.seleccion() ?? r.plantillas[0]?.clave ?? null;
        if (clave) this.abrir(clave);
      },
      error: (e) => {
        this.error.set(mensajeErrorPlantillas(e));
        this.cargando.set(false);
      }
    });
  }

  elegir(clave: string): void {
    if (clave === this.seleccion()) return;
    if (this.sucio()) {
      this.cambioPendiente.set(clave);
      return;
    }
    this.abrir(clave);
  }

  confirmarCambio(): void {
    const clave = this.cambioPendiente();
    this.cambioPendiente.set(null);
    if (clave) this.abrir(clave);
  }

  cancelarCambio(): void {
    this.cambioPendiente.set(null);
  }

  private abrir(clave: string): void {
    const p = this.plantillas().find((x) => x.clave === clave);
    if (!p) return;
    this.seleccion.set(clave);
    this.borrador.set(borradorDe(p));
    this.limpiarMensajes();
    this.confirmandoRestaurar.set(false);
    this.actualizarVistaPrevia();
  }

  editar(campo: CampoPlantilla, valor: string): void {
    this.borrador.update((b) => (b ? { ...b, [campo]: valor } : b));
    this.ok.set(null);
    this.programarVistaPrevia();
  }

  cambiarActiva(activa: boolean): void {
    this.borrador.update((b) => (b ? { ...b, activa } : b));
    this.ok.set(null);
  }

  /** Inserta {{variable}} en el ultimo campo enfocado, donde estaba el cursor. */
  insertarVariable(nombre: string): void {
    const campo = this.campoActivo();
    const b = this.borrador();
    if (!b) return;
    const el = { asunto: this.campoAsunto, cuerpoHtml: this.campoHtml, cuerpoTexto: this.campoTexto }[campo]?.nativeElement;
    const r = insertarEnTexto(b[campo] ?? "", el?.selectionStart ?? null, el?.selectionEnd ?? null, marcaVariable(nombre));
    this.editar(campo, r.texto);
    if (el) {
      el.value = r.texto;
      el.focus();
      el.setSelectionRange(r.cursor, r.cursor);
    }
  }

  descartar(): void {
    const p = this.actual();
    if (!p) return;
    this.borrador.set(borradorDe(p));
    this.limpiarMensajes();
    this.actualizarVistaPrevia();
  }

  guardar(): void {
    const clave = this.seleccion();
    const b = this.borrador();
    if (!clave || !b) return;
    this.guardando.set(true);
    this.limpiarMensajes();
    this.svc.guardar(clave, paraEnviar(b)).subscribe({
      next: (r) => {
        this.reemplazar(r.plantilla);
        this.guardando.set(false);
        this.ok.set(r.cambiado ? "Plantilla guardada. Los próximos correos usan este contenido." : "No había cambios que guardar.");
      },
      error: (e) => {
        this.guardando.set(false);
        this.errorAccion.set(mensajeErrorPlantillas(e));
      }
    });
  }

  pedirRestaurar(): void {
    this.confirmandoRestaurar.set(true);
  }

  cancelarRestaurar(): void {
    this.confirmandoRestaurar.set(false);
  }

  restaurar(): void {
    const clave = this.seleccion();
    if (!clave) return;
    this.guardando.set(true);
    this.limpiarMensajes();
    this.svc.restaurar(clave).subscribe({
      next: (r) => {
        this.reemplazar(r.plantilla);
        this.guardando.set(false);
        this.confirmandoRestaurar.set(false);
        this.ok.set("Se restauró el contenido original del sistema.");
      },
      error: (e) => {
        this.guardando.set(false);
        this.confirmandoRestaurar.set(false);
        this.errorAccion.set(mensajeErrorPlantillas(e));
      }
    });
  }

  enviarPrueba(): void {
    const clave = this.seleccion();
    const b = this.borrador();
    if (!clave || !b || !this.paraPrueba().trim()) return;
    const { correos, error } = this.destinatariosPrueba();
    this.limpiarMensajes();
    if (error) {
      this.errorAccion.set(error);
      return;
    }
    this.enviando.set(true);
    this.svc.enviarPrueba(clave, correos, contenidoDe(b)).subscribe({
      next: (r) => {
        this.enviando.set(false);
        this.ok.set(`Correo de prueba enviado a ${r.para} («${r.asunto}»).`);
      },
      error: (e) => {
        this.enviando.set(false);
        this.errorAccion.set(mensajeErrorPlantillas(e));
      }
    });
  }

  programarVistaPrevia(): void {
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.actualizarVistaPrevia(), 400);
  }

  actualizarVistaPrevia(): void {
    const clave = this.seleccion();
    const b = this.borrador();
    if (!clave || !b) return;
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = null;
    this.svc.vistaPrevia(clave, contenidoDe(b)).subscribe({
      next: (v) => {
        // Solo si sigue abierta la misma plantilla.
        if (this.seleccion() === clave) this.vista.set(v);
      },
      error: () => this.vista.set(null)
    });
  }

  private reemplazar(p: PlantillaCorreo): void {
    this.plantillas.update((ps) => ps.map((x) => (x.clave === p.clave ? p : x)));
    this.borrador.set(borradorDe(p));
    this.actualizarVistaPrevia();
  }

  private limpiarMensajes(): void {
    this.ok.set(null);
    this.errorAccion.set(null);
  }
}
