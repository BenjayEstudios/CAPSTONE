import { DatePipe } from "@angular/common";
import { Component, DestroyRef, computed, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { Subject, debounceTime, distinctUntilChanged } from "rxjs";
import { ComunaFiltro, DocumentoOrden, MedioPago, OrdenAdminFila, OrdenDetalle, OrdenEstado } from "../../core/models/ordenes.models";
import { SessionState } from "../../core/state/session.state";
import { OrdenesService } from "./ordenes.service";
import {
  etiquetaDe, ETIQUETA_ESTADO_ENVIO, ETIQUETA_ESTADO_ORDEN, ETIQUETA_ESTADO_PAGO, ETIQUETA_ESTADO_SII, ETIQUETA_MEDIO_PAGO, FiltroOrdenes,
  filtrosActivos, formatoClp, formatoPct, formatoPlazo, medioPagoEtiqueta, mensajeErrorDocumentos, mensajeErrorOrdenes,
  paramsSinFiltros, textoDireccion, textoMedioPago
} from "./ordenes.util";
import { ChipEstadoComponent } from "./chip-estado.component";
import { CargandoComponent } from "../../shared/ui/cargando.component";
import { CampoFechaComponent } from "../../shared/ui/campo-fecha.component";

const TAMANO = 20;

// Ordenes de la plataforma (KAN-119; rediseno 2026-12-12). La URL es la
// fuente de verdad de los filtros (estado, medioPago, comuna, desde, hasta,
// q, pagina) y de la orden abierta (orden=<id>): se puede compartir el enlace.
@Component({
  selector: "app-ordenes-list",
  standalone: true,
  imports: [CargandoComponent, CampoFechaComponent, ChipEstadoComponent, DatePipe, RouterLink],
  templateUrl: "./ordenes-list.component.html",
  styleUrl: "./ordenes-list.component.css"
})
export class OrdenesListComponent {
  private readonly svc = inject(OrdenesService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(SessionState);
  private readonly busqueda$ = new Subject<string>();
  private solicitud = 0;
  private solicitudDetalle = 0;
  private solicitudDocs = 0;

  readonly estados = Object.keys(ETIQUETA_ESTADO_ORDEN) as OrdenEstado[];
  readonly medios = Object.keys(ETIQUETA_MEDIO_PAGO) as MedioPago[];
  readonly etiquetaOrden = ETIQUETA_ESTADO_ORDEN;
  readonly etiquetaEnvio = ETIQUETA_ESTADO_ENVIO;
  readonly etiquetaSii = ETIQUETA_ESTADO_SII;
  readonly etiquetaPago = ETIQUETA_ESTADO_PAGO;
  readonly etiquetaMedio = ETIQUETA_MEDIO_PAGO;
  readonly clp = formatoClp;
  readonly pct = formatoPct;
  readonly plazo = formatoPlazo;
  readonly medio = medioPagoEtiqueta;
  readonly medioConPasarela = textoMedioPago;
  readonly direccion = textoDireccion;
  readonly etiquetaDe = etiquetaDe;
  /** El enlace "Reembolsar" solo se muestra a quien puede entrar a Reembolsos. */
  readonly puedeReembolsar = computed(() => this.session.tienePermiso("emitir_reembolso"));

  readonly items = signal<OrdenAdminFila[]>([]);
  readonly comunas = signal<ComunaFiltro[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly total = signal(0);
  readonly totalPaginas = signal(0);
  readonly pagina = signal(1);
  readonly seleccionadoId = signal<number | null>(null);

  // Filtros (reflejo de la URL).
  readonly estado = signal("");
  readonly medioPago = signal("");
  readonly comuna = signal("");
  readonly desde = signal("");
  readonly hasta = signal("");
  readonly q = signal("");
  readonly problema = signal("");
  readonly nFiltros = computed(() =>
    filtrosActivos({ estado: this.estado(), medioPago: this.medioPago(), comuna: this.comuna(), desde: this.desde(), hasta: this.hasta(), q: this.q(), problema: this.problema() })
  );

  readonly detalle = signal<OrdenDetalle | null>(null);
  readonly cargandoDetalle = signal(false);
  readonly errorDetalle = signal<string | null>(null);
  /** La fila del listado de la orden abierta (trae RUT y correo del cliente). */
  readonly filaSeleccionada = computed(() => this.items().find((o) => o.id === this.seleccionadoId()) ?? null);

  // Documentos tributarios simulados de la orden seleccionada (KAN-153).
  readonly documentos = signal<DocumentoOrden[]>([]);
  readonly cargandoDocs = signal(false);
  readonly errorDocs = signal<string | null>(null);
  readonly emitiendo = signal(false);
  readonly avisoDocs = signal<string | null>(null);
  /** Solo una orden pagada admite emision de documentos. */
  readonly puedeEmitir = computed(() => this.detalle()?.estadoPago === "pagado");

  constructor() {
    this.busqueda$
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((q) => this.navegar({ q: q.trim() || null, pagina: null }));

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((p) => {
      this.estado.set(p.get("estado") ?? "");
      this.medioPago.set(p.get("medioPago") ?? "");
      this.comuna.set(p.get("comuna") ?? "");
      this.desde.set(p.get("desde") ?? "");
      this.hasta.set(p.get("hasta") ?? "");
      this.q.set(p.get("q") ?? "");
      this.problema.set(p.get("problema") === "1" ? "1" : "");
      this.pagina.set(Math.max(1, Number(p.get("pagina")) || 1));
      const sel = Number(p.get("orden")) || null;
      const cambioSel = sel !== this.seleccionadoId();
      this.seleccionadoId.set(sel);
      this.cargar();
      if (cambioSel) this.cargarDetalle();
    });
  }

  onBusqueda(valor: string): void {
    this.q.set(valor);
    this.busqueda$.next(valor);
  }
  onFiltro(campo: Exclude<FiltroOrdenes, "q">, valor: string): void {
    this.navegar({ [campo]: valor || null, pagina: null });
  }
  limpiarFiltros(): void {
    this.q.set("");
    this.navegar(paramsSinFiltros());
  }
  irAPagina(n: number): void {
    if (n < 1 || n > this.totalPaginas() || n === this.pagina()) return;
    this.navegar({ pagina: n === 1 ? null : n });
  }
  seleccionar(id: number): void {
    this.navegar({ orden: id });
  }
  cerrarDetalle(): void {
    this.navegar({ orden: null });
  }
  reintentar(): void {
    this.cargar();
  }
  reintentarDetalle(): void {
    this.cargarDetalle();
  }
  reintentarDocumentos(): void {
    this.cargarDocumentos();
  }

  emitirDocumentos(): void {
    const sel = this.seleccionadoId();
    if (sel === null || this.emitiendo()) return;
    this.emitiendo.set(true);
    this.errorDocs.set(null);
    this.avisoDocs.set(null);
    this.svc.emitirDocumentos(sel).subscribe({
      next: (r) => {
        if (sel !== this.seleccionadoId()) return;
        this.documentos.set(r.documentos);
        this.avisoDocs.set(r.nuevos > 0 ? `Se emitieron ${r.nuevos} documento(s) simulado(s).` : "La orden ya tenía todos sus documentos.");
        this.emitiendo.set(false);
      },
      error: (e) => {
        this.errorDocs.set(mensajeErrorDocumentos(e));
        this.emitiendo.set(false);
      }
    });
  }

  verPdf(doc: DocumentoOrden): void {
    this.errorDocs.set(null);
    this.svc.pdf(doc.pdfUrl).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, "_blank", "noopener");
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (e) => this.errorDocs.set(mensajeErrorDocumentos(e))
    });
  }

  private navegar(params: Record<string, string | number | null>): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: params, queryParamsHandling: "merge" });
  }

  private cargar(): void {
    const id = ++this.solicitud;
    this.cargando.set(true);
    this.error.set(null);
    this.svc
      .listar({
        estado: this.estado(),
        medioPago: this.medioPago(),
        comunaId: this.comuna(),
        desde: this.desde(),
        hasta: this.hasta(),
        q: this.q(),
        problema: this.problema(),
        pagina: this.pagina(),
        tamano: TAMANO
      })
      .subscribe({
        next: (r) => {
          if (id !== this.solicitud) return;
          this.items.set(r.items);
          this.comunas.set(r.comunas ?? []);
          this.total.set(r.total);
          this.totalPaginas.set(r.totalPaginas);
          this.cargando.set(false);
        },
        error: (e) => {
          if (id !== this.solicitud) return;
          this.items.set([]);
          this.error.set(mensajeErrorOrdenes(e));
          this.cargando.set(false);
        }
      });
  }

  private cargarDocumentos(): void {
    const sel = this.seleccionadoId();
    if (sel === null) return;
    const id = ++this.solicitudDocs;
    this.cargandoDocs.set(true);
    this.errorDocs.set(null);
    this.svc.documentos(sel).subscribe({
      next: (r) => {
        if (id !== this.solicitudDocs) return;
        this.documentos.set(r.items);
        this.cargandoDocs.set(false);
      },
      error: (e) => {
        if (id !== this.solicitudDocs) return;
        this.errorDocs.set(mensajeErrorDocumentos(e));
        this.cargandoDocs.set(false);
      }
    });
  }

  private cargarDetalle(): void {
    const sel = this.seleccionadoId();
    const id = ++this.solicitudDetalle;
    this.detalle.set(null);
    this.errorDetalle.set(null);
    this.documentos.set([]);
    this.errorDocs.set(null);
    this.avisoDocs.set(null);
    if (sel === null) {
      this.cargandoDetalle.set(false);
      return;
    }
    this.cargandoDetalle.set(true);
    this.cargarDocumentos();
    this.svc.obtener(sel).subscribe({
      next: (d) => {
        if (id !== this.solicitudDetalle) return;
        this.detalle.set(d);
        this.cargandoDetalle.set(false);
        // En pantallas angostas el detalle queda arriba del listado: se lleva el foco a su titulo.
        setTimeout(() => document.getElementById("detalle-orden-titulo")?.focus({ preventScroll: false }));
      },
      error: (e) => {
        if (id !== this.solicitudDetalle) return;
        this.errorDetalle.set(mensajeErrorOrdenes(e));
        this.cargandoDetalle.set(false);
      }
    });
  }
}
