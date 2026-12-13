import { DatePipe } from "@angular/common";
import { Component, DestroyRef, computed, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { Subject, debounceTime, distinctUntilChanged } from "rxjs";
import {
  EstadoDevolucion, ReembolsoFila, ReembolsoItem, ReembolsosRespuesta, ResumenReembolsos, TipoReembolso
} from "../../core/models/reembolsos.models";
import { ETIQUETA_ESTADO_ORDEN, ETIQUETA_ESTADO_PAGO, etiquetaDe, formatoClp } from "../ordenes/ordenes.util";
import { ChipEstadoComponent } from "../ordenes/chip-estado.component";
import { ReembolsosService } from "./reembolsos.service";
import {
  ETIQUETA_DEVOLUCION, ETIQUETA_TIPO_REEMBOLSO, FiltroReembolsos, FILTROS_REEMBOLSOS, ModoReembolso, filtrosReembolsosActivos,
  mensajeErrorReembolsos, normalizarFolio, textoDevolucion, validarReembolso
} from "./reembolsos.util";
import { CargandoComponent } from "../../shared/ui/cargando.component";
import { CampoFechaComponent } from "../../shared/ui/campo-fecha.component";

const TAMANO = 20;

// Reembolsos (KAN-120; rediseno 2026-12-12). Arriba, el listado de los
// reembolsos emitidos (notas de credito) con filtros en la URL; al abrir uno,
// o al buscar una orden por su folio (?folio=CM-90412), el panel muestra la
// orden, su saldo reembolsable, el historial y el formulario para emitir un
// reembolso total o parcial (mismo flujo de antes: revisar y confirmar).
@Component({
  selector: "app-reembolsos",
  standalone: true,
  imports: [CargandoComponent, CampoFechaComponent, ChipEstadoComponent, DatePipe, RouterLink],
  templateUrl: "./reembolsos.component.html",
  styleUrl: "./reembolsos.component.css"
})
export class ReembolsosComponent {
  private readonly svc = inject(ReembolsosService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly busqueda$ = new Subject<string>();
  private solicitudLista = 0;
  private solicitudOrden = 0;

  readonly clp = formatoClp;
  readonly textoDevolucion = textoDevolucion;
  readonly etiquetaDevolucion = ETIQUETA_DEVOLUCION;
  readonly etiquetaTipo = ETIQUETA_TIPO_REEMBOLSO;
  readonly etiquetaOrden = ETIQUETA_ESTADO_ORDEN as Record<string, string>;
  readonly etiquetaPago = ETIQUETA_ESTADO_PAGO;
  readonly devoluciones = Object.keys(ETIQUETA_DEVOLUCION) as EstadoDevolucion[];
  readonly tipos = Object.keys(ETIQUETA_TIPO_REEMBOLSO) as TipoReembolso[];
  readonly etiquetaDe = etiquetaDe;

  // Listado (reflejo de la URL).
  readonly lista = signal<ReembolsosRespuesta | null>(null);
  readonly cargandoLista = signal(false);
  readonly errorLista = signal<string | null>(null);
  readonly devolucion = signal("");
  readonly tipo = signal("");
  readonly desde = signal("");
  readonly hasta = signal("");
  readonly q = signal("");
  readonly pagina = signal(1);
  readonly nFiltros = computed(() =>
    filtrosReembolsosActivos({ devolucion: this.devolucion(), tipo: this.tipo(), desde: this.desde(), hasta: this.hasta(), q: this.q() })
  );

  // Orden abierta (?folio=).
  readonly folio = signal<string | null>(null);
  /** Texto del buscador por folio (no va a la URL hasta que se envia). */
  readonly codigo = signal("");
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly resumen = signal<ResumenReembolsos | null>(null);

  readonly modo = signal<ModoReembolso>("total");
  readonly montoTexto = signal("");
  readonly motivo = signal("");
  /** 1 = completar formulario; 2 = confirmar (sin alert/confirm del navegador). */
  readonly paso = signal<1 | 2>(1);
  readonly intentado = signal(false);
  readonly enviando = signal(false);
  readonly errorEnvio = signal<string | null>(null);
  readonly exito = signal<string | null>(null);
  readonly errorPdf = signal<string | null>(null);

  readonly validacion = computed(() => {
    const r = this.resumen();
    return validarReembolso(this.modo(), this.montoTexto(), this.motivo(), r?.saldo ?? 0);
  });
  readonly valido = computed(() => this.validacion().monto !== undefined && !this.validacion().error && !this.validacion().errorMotivo);

  constructor() {
    this.busqueda$
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((q) => this.navegar({ q: q.trim() || null, pagina: null }));

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((p) => {
      this.devolucion.set(p.get("devolucion") ?? "");
      this.tipo.set(p.get("tipo") ?? "");
      this.desde.set(p.get("desde") ?? "");
      this.hasta.set(p.get("hasta") ?? "");
      this.q.set(p.get("q") ?? "");
      this.pagina.set(Math.max(1, Number(p.get("pagina")) || 1));
      this.cargarLista();
      const folio = p.get("folio") ? normalizarFolio(p.get("folio")!) : null;
      if (folio !== this.folio()) {
        this.folio.set(folio);
        this.codigo.set(folio ?? "");
        this.exito.set(null);
        this.cargarOrden();
      }
    });
  }

  // ---- Listado ----
  onBusqueda(valor: string): void {
    this.q.set(valor);
    this.busqueda$.next(valor);
  }
  onFiltro(campo: Exclude<FiltroReembolsos, "q">, valor: string): void {
    this.navegar({ [campo]: valor || null, pagina: null });
  }
  limpiarFiltros(): void {
    this.q.set("");
    this.navegar(Object.fromEntries([...FILTROS_REEMBOLSOS, "pagina"].map((k) => [k, null])));
  }
  irAPagina(n: number): void {
    const total = this.lista()?.totalPaginas ?? 1;
    if (n < 1 || n > total || n === this.pagina()) return;
    this.navegar({ pagina: n === 1 ? null : n });
  }
  abrir(fila: ReembolsoFila): void {
    this.navegar({ folio: fila.orden.codigo });
  }
  reintentarLista(): void {
    this.cargarLista();
  }

  // ---- Orden ----
  buscar(): void {
    const c = normalizarFolio(this.codigo());
    if (!c || this.cargando()) return;
    if (c === this.folio()) {
      this.cargarOrden();
      return;
    }
    this.navegar({ folio: c });
  }
  cerrarOrden(): void {
    this.navegar({ folio: null });
  }

  elegirModo(m: ModoReembolso): void {
    this.modo.set(m);
    this.paso.set(1);
  }

  revisar(): void {
    this.intentado.set(true);
    this.errorEnvio.set(null);
    if (this.valido()) this.paso.set(2);
  }

  volver(): void {
    this.paso.set(1);
  }

  confirmar(): void {
    const r = this.resumen();
    const monto = this.validacion().monto;
    if (!r || monto === undefined || !this.valido() || this.enviando()) return;
    this.enviando.set(true);
    this.errorEnvio.set(null);
    this.svc.crear(r.orden.id, { ...(this.modo() === "parcial" ? { monto } : {}), motivo: this.motivo().trim() }).subscribe({
      next: (res) => {
        this.enviando.set(false);
        this.resumen.set(res);
        const item = res.items.find((i) => i.id === res.notaCredito.id);
        const devolucion = textoDevolucion(item?.devolucion ?? { resultado: res.devolucionPasarela, referencia: null, error: null });
        this.exito.set(
          `Reembolso registrado: nota de crédito N° ${res.notaCredito.folio} por ${formatoClp(res.notaCredito.total)}. Devolución: ${devolucion}.`
        );
        this.reiniciarFormulario();
        // El nuevo reembolso entra al listado.
        this.cargarLista();
      },
      error: (e) => {
        this.enviando.set(false);
        this.paso.set(1);
        this.errorEnvio.set(mensajeErrorReembolsos(e));
      }
    });
  }

  verPdf(item: Pick<ReembolsoItem, "pdfUrl">): void {
    this.errorPdf.set(null);
    this.svc.pdf(item.pdfUrl).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, "_blank", "noopener");
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (e) => this.errorPdf.set(mensajeErrorReembolsos(e))
    });
  }

  private navegar(params: Record<string, string | number | null>): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: params, queryParamsHandling: "merge" });
  }

  private cargarLista(): void {
    const id = ++this.solicitudLista;
    this.cargandoLista.set(true);
    this.errorLista.set(null);
    this.svc
      .listar({ devolucion: this.devolucion(), tipo: this.tipo(), desde: this.desde(), hasta: this.hasta(), q: this.q(), pagina: this.pagina(), tamano: TAMANO })
      .subscribe({
        next: (r) => {
          if (id !== this.solicitudLista) return;
          this.lista.set(r);
          this.cargandoLista.set(false);
        },
        error: (e) => {
          if (id !== this.solicitudLista) return;
          this.lista.set(null);
          this.errorLista.set(mensajeErrorReembolsos(e));
          this.cargandoLista.set(false);
        }
      });
  }

  private cargarOrden(): void {
    const folio = this.folio();
    const id = ++this.solicitudOrden;
    this.error.set(null);
    this.reiniciarFormulario();
    if (!folio) {
      this.resumen.set(null);
      this.cargando.set(false);
      return;
    }
    this.cargando.set(true);
    this.svc.buscar(folio).subscribe({
      next: (r) => {
        if (id !== this.solicitudOrden) return;
        this.cargando.set(false);
        this.resumen.set(r);
        setTimeout(() => document.getElementById("detalle-reembolso-titulo")?.focus());
      },
      error: (e) => {
        if (id !== this.solicitudOrden) return;
        this.cargando.set(false);
        this.resumen.set(null);
        this.error.set(mensajeErrorReembolsos(e));
      }
    });
  }

  private reiniciarFormulario(): void {
    this.modo.set("total");
    this.montoTexto.set("");
    this.motivo.set("");
    this.paso.set(1);
    this.intentado.set(false);
    this.errorEnvio.set(null);
  }
}
