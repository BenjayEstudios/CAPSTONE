import { DatePipe } from "@angular/common";
import { Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { EstadoSolicitudAnticipo, MontosSolicitud, SolicitudAnticipo } from "../../core/models/liquidaciones.models";
import { ProveedorListadoItem } from "../../core/models/proveedores.models";
import { PendientesService } from "../../core/navigation/pendientes.service";
import { SessionState } from "../../core/state/session.state";
import { CampoFechaComponent } from "../../shared/ui/campo-fecha.component";
import { CargandoComponent } from "../../shared/ui/cargando.component";
import { ProveedoresService } from "../proveedores/proveedores.service";
import { LiquidacionesPestanasComponent } from "./liquidaciones-pestanas.component";
import { LiquidacionesService } from "./liquidaciones.service";
import { ETIQUETA_ESTADO_SOLICITUD, MOTIVO_MAX, clp, fechaCorta, mensajeErrorSolicitud, validarMotivoRechazo } from "./liquidaciones.util";

const TAMANO = 20;
/** Sin `?estado=` en la URL se muestran las pendientes (lo que hay que resolver); "todas" quita el filtro. */
export const ESTADO_POR_DEFECTO: EstadoSolicitudAnticipo = "pendiente";

type ErrorHttp = { status?: number; error?: { error?: { code?: string; message?: string; detalle?: unknown } } };
const codigo = (e: ErrorHttp) => e?.error?.error?.code;

// /liquidaciones/solicitudes (2026-12-12, contrato v2): solicitudes de deposito
// anticipado de los proveedores. Filtros en la URL (estado, proveedor,
// desde/hasta sobre la fecha de solicitud, pagina) y el detalle de la elegida
// (?solicitud=id): envios con sus montos, totales y tramo. Con
// liquidar_proveedor "total":
// - Aprobar (en dos pasos) envia netoConfirmado = el neto en pantalla. Ante 409
//   ACUMULADO_CAMBIO muestra "El monto cambio de $X a $Y" con el detalle y deja
//   aprobar con el monto nuevo o rechazar; LIQUIDACION_EN_CURSO ofrece reintentar.
// - Rechazar pide un motivo de 5 a 300 caracteres (le llega al proveedor por correo).
// Tras resolver, recarga la lista y el contador del menu.
@Component({
  selector: "app-solicitudes-anticipo",
  standalone: true,
  imports: [CargandoComponent, DatePipe, CampoFechaComponent, RouterLink, LiquidacionesPestanasComponent],
  templateUrl: "./solicitudes-anticipo.component.html",
  // Reusa los estilos de la lista (filtros, tabla, panel de detalle) y agrega los propios.
  styleUrls: ["./liquidaciones-lista.component.css", "./solicitudes-anticipo.component.css"]
})
export class SolicitudesAnticipoComponent {
  private readonly svc = inject(LiquidacionesService);
  private readonly proveedoresSvc = inject(ProveedoresService);
  private readonly pendientes = inject(PendientesService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly sesion = inject(SessionState);
  private turnoLista = 0;
  private turnoDetalle = 0;

  readonly estados = Object.keys(ETIQUETA_ESTADO_SOLICITUD) as EstadoSolicitudAnticipo[];
  readonly etiquetaEstado = ETIQUETA_ESTADO_SOLICITUD;
  readonly clp = clp;
  readonly fechaCorta = fechaCorta;
  readonly motivoMax = MOTIVO_MAX;

  // lista y filtros (reflejo de la URL)
  readonly items = signal<SolicitudAnticipo[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly total = signal(0);
  readonly totalPaginas = signal(0);
  readonly pagina = signal(1);
  /** "" = todas. */
  readonly estado = signal<EstadoSolicitudAnticipo | "">(ESTADO_POR_DEFECTO);
  readonly proveedor = signal("");
  readonly desde = signal("");
  readonly hasta = signal("");
  readonly seleccionadoId = signal<number | null>(null);
  readonly proveedores = signal<ProveedorListadoItem[]>([]);

  /** Aprobar y rechazar exigen nivel total, como "Generar liquidaciones". */
  readonly puedeEscribir = computed(() => this.sesion.usuario()?.permisos?.["liquidar_proveedor"] === "total");

  // detalle
  readonly detalle = signal<SolicitudAnticipo | null>(null);
  readonly cargandoDetalle = signal(false);
  readonly errorDetalle = signal<string | null>(null);

  // acciones
  readonly accion = signal<"ninguna" | "aprobar" | "rechazar">("ninguna");
  /** Neto que se envia como netoConfirmado (el de la solicitud, o el nuevo tras ACUMULADO_CAMBIO). */
  readonly netoAprobar = signal<number | null>(null);
  /** 409 ACUMULADO_CAMBIO: montos al solicitar vs. los de ahora. */
  readonly cambio = signal<{ antes: MontosSolicitud; ahora: MontosSolicitud } | null>(null);
  readonly motivo = signal("");
  readonly errorMotivo = signal<string | null>(null);
  readonly enCurso = signal(false);
  readonly errorAccion = signal<{ texto: string; reintentar: boolean } | null>(null);
  readonly aviso = signal<{ texto: string; liquidacionId: number | null } | null>(null);
  private readonly campoMotivo = viewChild<ElementRef<HTMLTextAreaElement>>("campoMotivo");
  private readonly botonConfirmarAprobar = viewChild<ElementRef<HTMLButtonElement>>("botonConfirmarAprobar");

  readonly largoMotivo = computed(() => this.motivo().trim().length);

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((p) => {
      const est = p.get("estado");
      this.estado.set(est === "todas" ? "" : this.estados.includes(est as EstadoSolicitudAnticipo) ? (est as EstadoSolicitudAnticipo) : ESTADO_POR_DEFECTO);
      this.proveedor.set(p.get("proveedor") ?? "");
      this.desde.set(p.get("desde") ?? "");
      this.hasta.set(p.get("hasta") ?? "");
      this.pagina.set(Math.max(1, Number(p.get("pagina")) || 1));
      const sel = Number(p.get("solicitud")) || null;
      const cambio = sel !== this.seleccionadoId();
      this.seleccionadoId.set(sel);
      this.cargar();
      if (cambio) this.cargarDetalle();
    });
    this.proveedoresSvc.listar({ tamano: 100 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (r) => this.proveedores.set(r.items),
      error: () => this.proveedores.set([])
    });
  }

  onEstado(v: string): void { this.navegar({ estado: v === ESTADO_POR_DEFECTO ? null : v || "todas", pagina: null }); }
  onProveedor(v: string): void { this.navegar({ proveedor: v || null, pagina: null }); }
  onDesde(v: string): void { this.navegar({ desde: v || null, pagina: null }); }
  onHasta(v: string): void { this.navegar({ hasta: v || null, pagina: null }); }
  irAPagina(n: number): void {
    if (n < 1 || n > this.totalPaginas() || n === this.pagina()) return;
    this.navegar({ pagina: n === 1 ? null : n });
  }
  seleccionar(id: number): void {
    this.aviso.set(null);
    this.navegar({ solicitud: id });
  }
  cerrarDetalle(): void { this.navegar({ solicitud: null }); }
  reintentar(): void { this.cargar(); }
  reintentarDetalle(): void { this.cargarDetalle(); }

  // --- aprobar ---
  iniciarAprobar(): void {
    const d = this.detalle();
    if (!d) return;
    this.accion.set("aprobar");
    this.netoAprobar.set(d.montoNeto);
    this.cambio.set(null);
    this.errorAccion.set(null);
    this.aviso.set(null);
    setTimeout(() => this.botonConfirmarAprobar()?.nativeElement.focus());
  }

  confirmarAprobar(): void {
    const d = this.detalle();
    const neto = this.netoAprobar();
    if (!d || neto === null || this.enCurso()) return;
    this.enCurso.set(true);
    this.errorAccion.set(null);
    this.svc.aprobarSolicitud(d.id, neto).subscribe({
      next: (r) => {
        this.enCurso.set(false);
        this.cancelarAccion();
        const nomina = r.corridaId ? ` (nómina N° ${r.corridaId})` : "";
        this.aviso.set({
          texto: `Solicitud aprobada: se creó la liquidación anticipada #${r.liquidacion.id} por ${clp(r.liquidacion.montoNeto)}${nomina}. Le avisamos al proveedor por correo.`,
          liquidacionId: r.liquidacion.id
        });
        this.detalle.set(r.solicitud);
        this.trasResolver();
      },
      error: (e: ErrorHttp) => {
        this.enCurso.set(false);
        const code = codigo(e);
        if (code === "ACUMULADO_CAMBIO") {
          const ahora = e.error?.error?.detalle as MontosSolicitud | undefined;
          if (ahora && typeof ahora.montoNeto === "number") {
            const previo = this.cambio()?.ahora ?? d;
            this.cambio.set({ antes: montos(previo), ahora: montos(ahora) });
            this.netoAprobar.set(ahora.montoNeto);
            this.errorAccion.set(null);
            setTimeout(() => this.botonConfirmarAprobar()?.nativeElement.focus());
            return;
          }
          // Sin el detalle no sabemos el monto nuevo: recargar la solicitud.
          this.errorAccion.set({ texto: "El monto de la solicitud cambió. Revisa el detalle actualizado antes de aprobar.", reintentar: false });
          this.cargarDetalle(false);
          return;
        }
        this.errorAccion.set({ texto: mensajeErrorSolicitud(e), reintentar: code === "LIQUIDACION_EN_CURSO" });
        if (code === "SOLICITUD_NO_PENDIENTE" || code === "SOLICITUD_NO_ENCONTRADA") {
          this.accion.set("ninguna");
          this.trasResolver(false);
        }
      }
    });
  }

  // --- rechazar ---
  iniciarRechazar(): void {
    this.accion.set("rechazar");
    this.motivo.set("");
    this.errorMotivo.set(null);
    this.errorAccion.set(null);
    this.aviso.set(null);
    setTimeout(() => this.campoMotivo()?.nativeElement.focus());
  }

  confirmarRechazar(): void {
    const d = this.detalle();
    if (!d || this.enCurso()) return;
    const err = validarMotivoRechazo(this.motivo());
    this.errorMotivo.set(err);
    if (err) {
      this.campoMotivo()?.nativeElement.focus();
      return;
    }
    this.enCurso.set(true);
    this.errorAccion.set(null);
    this.svc.rechazarSolicitud(d.id, this.motivo().trim()).subscribe({
      next: (r) => {
        this.enCurso.set(false);
        this.cancelarAccion();
        this.aviso.set({ texto: "Solicitud rechazada: los envíos quedan para la liquidación del martes. Le avisamos al proveedor por correo, con el motivo.", liquidacionId: null });
        this.detalle.set(r.solicitud);
        this.trasResolver();
      },
      error: (e: ErrorHttp) => {
        this.enCurso.set(false);
        this.errorAccion.set({ texto: mensajeErrorSolicitud(e), reintentar: false });
        if (codigo(e) === "SOLICITUD_NO_PENDIENTE") {
          this.accion.set("ninguna");
          this.trasResolver(false);
        }
      }
    });
  }

  cancelarAccion(): void {
    this.accion.set("ninguna");
    this.cambio.set(null);
    this.netoAprobar.set(null);
    this.motivo.set("");
    this.errorMotivo.set(null);
  }

  private trasResolver(conservarDetalle = true): void {
    this.cargar();
    if (!conservarDetalle) this.cargarDetalle(false);
    this.pendientes.refrescar();
  }

  private navegar(params: Record<string, string | number | null>): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: params, queryParamsHandling: "merge" });
  }

  private cargar(): void {
    const turno = ++this.turnoLista;
    this.cargando.set(true);
    this.error.set(null);
    this.svc
      .solicitudes({
        estado: this.estado(),
        proveedorId: this.proveedor() ? Number(this.proveedor()) : "",
        desde: this.desde(),
        hasta: this.hasta(),
        pagina: this.pagina(),
        tamano: TAMANO
      })
      .subscribe({
        next: (r) => {
          if (turno !== this.turnoLista) return;
          this.items.set(r.items);
          this.total.set(r.total);
          this.totalPaginas.set(r.totalPaginas);
          this.cargando.set(false);
        },
        error: (e) => {
          if (turno !== this.turnoLista) return;
          this.items.set([]);
          this.error.set(mensajeErrorSolicitud(e));
          this.cargando.set(false);
        }
      });
  }

  /** Con `limpiar = false` conserva el aviso y el error de la accion (se recarga tras un 409). */
  private cargarDetalle(limpiar = true): void {
    const sel = this.seleccionadoId();
    const turno = ++this.turnoDetalle;
    if (limpiar) {
      this.cancelarAccion();
      this.errorAccion.set(null);
    }
    if (sel === null) {
      this.detalle.set(null);
      this.errorDetalle.set(null);
      return;
    }
    this.cargandoDetalle.set(true);
    this.errorDetalle.set(null);
    this.svc.solicitud(sel).subscribe({
      next: (d) => {
        if (turno !== this.turnoDetalle) return;
        this.detalle.set(d);
        this.cargandoDetalle.set(false);
      },
      error: (e) => {
        if (turno !== this.turnoDetalle) return;
        this.detalle.set(null);
        this.errorDetalle.set(mensajeErrorSolicitud(e));
        this.cargandoDetalle.set(false);
      }
    });
  }
}

function montos(m: MontosSolicitud): MontosSolicitud {
  return { montoBruto: m.montoBruto, comision: m.comision, comisionAnticipo: m.comisionAnticipo, montoNeto: m.montoNeto, tramo: m.tramo ?? null };
}
