import { HttpErrorResponse } from "@angular/common/http";
import { Component, ElementRef, inject, signal, viewChild } from "@angular/core";
import { AlertasProveedor, Liquidacion, LiquidacionDetalle, PanelProveedorService, VistaPreviaAnticipada } from "../../core/proveedor/panel-proveedor.service";
import { formatearClp } from "../../shared/formato";
import { CargandoComponent } from "../../shared/cargando/cargando.component";

const TAMANO = 20;
const DIA_MES = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", timeZone: "UTC" });
const DIA_SEMANA = new Intl.DateTimeFormat("es-CL", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const sinPunto = (s: string) => s.replace(".", "");
const ymd = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);

/** "12 al 18 oct" o "28 sept al 4 oct". */
export function textoPeriodo(desde: string, hasta: string): string {
  const a = ymd(desde);
  const b = ymd(hasta);
  const inicio = a.getUTCMonth() === b.getUTCMonth() ? String(a.getUTCDate()) : sinPunto(DIA_MES.format(a));
  return `${inicio} al ${sinPunto(DIA_MES.format(b))}`;
}

/** Fecha de pago: el dia calendario en Chile (se registra a mediodia UTC). */
export function textoFechaPago(pagadaEn: string | null): string {
  return pagadaEn ? sinPunto(DIA_MES.format(new Date(pagadaEn))) : "—";
}

/** Respaldo si la vista previa no trae `mensaje` (el backend lo manda). */
const MOTIVO_NO_DISPONIBLE: Record<string, string> = {
  SIN_PENDIENTES: "No tienes entregas pendientes de liquidar.",
  ANTICIPO_ABIERTO: "Ya tienes un depósito anticipado pendiente de pago. Puedes pedir otro cuando Cotizapp lo deposite.",
  MONTO_INSUFICIENTE: "Tu acumulado no alcanza a cubrir la comisión del depósito anticipado."
};

/** Errores de POST /liquidaciones/anticipada (409) en palabras. */
export const ERRORES_ANTICIPO: Record<string, string> = {
  ACUMULADO_CAMBIO: "Tu acumulado cambió mientras confirmabas (entró o salió una entrega). Actualizamos los montos: revísalos y confirma de nuevo.",
  LIQUIDACION_EN_CURSO: "En este momento estamos generando las liquidaciones de la semana. Inténtalo de nuevo en unos minutos.",
  ANTICIPO_ABIERTO: "Ya tienes un depósito anticipado pendiente de pago. Puedes pedir otro cuando Cotizapp lo deposite.",
  SIN_PENDIENTES: "Ya no tienes entregas pendientes de liquidar: no hay nada que adelantar.",
  MONTO_INSUFICIENTE: "Tu acumulado no alcanza a cubrir la comisión del depósito anticipado."
};

/** Codigos tras los que conviene volver a pedir la vista previa (el acumulado o la solicitud cambio). */
const RECARGAR_VISTA_PREVIA = new Set(["ACUMULADO_CAMBIO", "ANTICIPO_ABIERTO", "SIN_PENDIENTES", "MONTO_INSUFICIENTE"]);

export function textoMotivoAnticipo(v: Pick<VistaPreviaAnticipada, "mensaje" | "motivo">): string {
  return v.mensaje ?? (v.motivo ? MOTIVO_NO_DISPONIBLE[v.motivo] : undefined) ?? "Por ahora no puedes pedir un depósito anticipado.";
}

// /proveedor/liquidaciones (KAN-111): lo que Cotizapp le debe al proveedor y
// sus cortes semanales. Arriba, "Por cobrar": lo entregado que aun no entra
// en una liquidacion mas las liquidaciones sin pagar (GET /alertas/proveedor).
// Abajo, la lista (periodo, bruto, comision, neto, estado, fecha de pago) y,
// al abrir una, los envios que incluye (GET /liquidaciones/mias/:id).
// 2026-12-12: "Pedir deposito anticipado" muestra la vista previa (GET
// /liquidaciones/anticipada: acumulado, comision por tramo y neto a recibir) y
// la confirma con POST y el neto que el proveedor vio; las anticipadas llevan
// su insignia y su comision de anticipo en la lista.
@Component({
  selector: "app-liquidaciones-proveedor",
  standalone: true,
  imports: [CargandoComponent],
  templateUrl: "./liquidaciones.component.html",
  styleUrl: "./liquidaciones.component.css"
})
export class LiquidacionesProveedorComponent {
  private readonly panel = inject(PanelProveedorService);

  readonly porCobrar = signal<AlertasProveedor["porCobrar"] | null>(null);
  readonly liquidaciones = signal<Liquidacion[]>([]);
  readonly total = signal(0);
  readonly pagina = signal(1);
  readonly estado = signal<"cargando" | "ok" | "error">("cargando");
  readonly cargandoMas = signal(false);
  readonly abierta = signal<number | null>(null);
  readonly detalle = signal<LiquidacionDetalle | null>(null);
  readonly estadoDetalle = signal<"cargando" | "ok" | "error">("cargando");

  /** Deposito anticipado (2026-12-12). */
  readonly anticipoAbierto = signal(false);
  readonly vistaPrevia = signal<VistaPreviaAnticipada | null>(null);
  readonly estadoAnticipo = signal<"cargando" | "ok" | "error">("cargando");
  readonly confirmando = signal(false);
  readonly avisoAnticipo = signal<{ tono: "aviso" | "error"; texto: string } | null>(null);
  readonly anticipoPedido = signal<string | null>(null);
  private readonly tituloAnticipo = viewChild<ElementRef<HTMLElement>>("tituloAnticipo");

  readonly clp = formatearClp;
  readonly motivoAnticipo = textoMotivoAnticipo;
  readonly esAnticipada = (l: Liquidacion) => l.tipo === "anticipada";
  readonly comisionAnticipo = (l: Liquidacion) => l.comisionAnticipo ?? 0;
  readonly periodo = textoPeriodo;
  readonly fechaPago = textoFechaPago;
  readonly corta = (iso: string) => sinPunto(DIA_MES.format(new Date(iso)));
  readonly diaSemana = (iso: string) => DIA_SEMANA.format(ymd(iso));

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.estado.set("cargando");
    try {
      const [alertas, lista] = await Promise.all([this.panel.alertas().catch(() => null), this.panel.liquidaciones(1, TAMANO)]);
      this.porCobrar.set(alertas?.porCobrar ?? null);
      this.liquidaciones.set(lista.items);
      this.total.set(lista.total);
      this.pagina.set(1);
      this.estado.set("ok");
    } catch {
      this.estado.set("error");
    }
  }

  async verMas(): Promise<void> {
    if (this.cargandoMas()) return;
    this.cargandoMas.set(true);
    try {
      const r = await this.panel.liquidaciones(this.pagina() + 1, TAMANO);
      const vistas = new Set(this.liquidaciones().map((l) => l.id));
      this.liquidaciones.update((l) => [...l, ...r.items.filter((x) => !vistas.has(x.id))]);
      this.total.set(r.total);
      this.pagina.update((p) => p + 1);
    } finally {
      this.cargandoMas.set(false);
    }
  }

  async alternar(l: Liquidacion): Promise<void> {
    if (this.abierta() === l.id) {
      this.abierta.set(null);
      return;
    }
    this.abierta.set(l.id);
    this.detalle.set(null);
    this.estadoDetalle.set("cargando");
    try {
      const d = await this.panel.liquidacion(l.id);
      if (this.abierta() === l.id) {
        this.detalle.set(d);
        this.estadoDetalle.set("ok");
      }
    } catch {
      if (this.abierta() === l.id) this.estadoDetalle.set("error");
    }
  }

  async abrirAnticipo(): Promise<void> {
    this.anticipoAbierto.set(true);
    this.anticipoPedido.set(null);
    this.avisoAnticipo.set(null);
    setTimeout(() => this.tituloAnticipo()?.nativeElement.focus());
    await this.cargarVistaPrevia();
  }

  cerrarAnticipo(): void {
    this.anticipoAbierto.set(false);
    this.avisoAnticipo.set(null);
  }

  async cargarVistaPrevia(): Promise<void> {
    this.estadoAnticipo.set("cargando");
    try {
      this.vistaPrevia.set(await this.panel.anticipada());
      this.estadoAnticipo.set("ok");
    } catch {
      this.estadoAnticipo.set("error");
    }
  }

  /** Confirma con el neto que el proveedor vio; un 409 explica que paso y, si corresponde, recalcula. */
  async confirmarAnticipo(): Promise<void> {
    const v = this.vistaPrevia();
    if (!v?.disponible || this.confirmando()) return;
    this.confirmando.set(true);
    this.avisoAnticipo.set(null);
    try {
      const r = await this.panel.pedirAnticipada(v.netoARecibir);
      this.anticipoAbierto.set(false);
      this.anticipoPedido.set(
        `Pedimos tu depósito anticipado por ${formatearClp(r.liquidacion.montoNeto)}. Cotizapp lo deposita en tu cuenta en los próximos días hábiles; lo verás como "Por pagar" hasta que se pague.`
      );
      await this.cargar();
    } catch (err) {
      const code = err instanceof HttpErrorResponse ? (err.error as { error?: { code?: string } } | null)?.error?.code : undefined;
      const texto = (code && ERRORES_ANTICIPO[code]) ?? "No pudimos pedir el depósito anticipado. Inténtalo de nuevo.";
      if (code && RECARGAR_VISTA_PREVIA.has(code)) await this.cargarVistaPrevia();
      this.avisoAnticipo.set({ tono: code === "ACUMULADO_CAMBIO" ? "aviso" : "error", texto });
    } finally {
      this.confirmando.set(false);
    }
  }
}
