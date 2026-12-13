import { NgTemplateOutlet } from "@angular/common";
import { HttpErrorResponse } from "@angular/common/http";
import { Component, computed, DestroyRef, ElementRef, inject, signal, viewChild } from "@angular/core";
import {
  AlertasProveedor, EnvioElegibleAnticipo, EstadoSolicitudAnticipo, Liquidacion, LiquidacionDetalle, PanelProveedorService, SolicitudAnticipo, VistaPreviaAnticipada
} from "../../core/proveedor/panel-proveedor.service";
import { formatearClp } from "../../shared/formato";
import { CargandoComponent } from "../../shared/cargando/cargando.component";

const TAMANO = 20;
/** Espera tras el ultimo cambio de la seleccion antes de pedir los montos al backend. */
export const ESPERA_RECALCULO_MS = 250;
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
  SOLICITUD_PENDIENTE: "Ya tienes una solicitud de depósito anticipado esperando la aprobación de Cotizapp. Puedes cancelarla o esperar a que la revisemos.",
  SIN_PENDIENTES: "No tienes entregas pendientes de liquidar.",
  ANTICIPO_ABIERTO: "Ya tienes un depósito anticipado pendiente de pago. Puedes pedir otro cuando Cotizapp lo deposite.",
  MONTO_INSUFICIENTE: "Tu acumulado no alcanza a cubrir la comisión del depósito anticipado."
};

/** Errores de POST /liquidaciones/anticipada (409) en palabras. */
export const ERRORES_ANTICIPO: Record<string, string> = {
  SOLICITUD_PENDIENTE: "Ya tienes una solicitud de depósito anticipado esperando aprobación. Puedes cancelarla o esperar a que Cotizapp la revise.",
  ENVIO_RESERVADO: "Algunas entregas que marcaste ya están en otra solicitud pendiente. Las quitamos de tu selección y actualizamos los montos: revísalos y confirma de nuevo.",
  ENVIO_NO_ELEGIBLE: "Algunas entregas que marcaste ya no se pueden adelantar (se liquidaron o cambiaron). Las quitamos de tu selección y actualizamos los montos: revísalos y confirma de nuevo.",
  ACUMULADO_CAMBIO: "Tu acumulado cambió mientras confirmabas (entró o salió una entrega). Actualizamos los montos: revísalos y confirma de nuevo.",
  LIQUIDACION_EN_CURSO: "En este momento estamos generando las liquidaciones de la semana. Inténtalo de nuevo en unos minutos.",
  ANTICIPO_ABIERTO: "Ya tienes un depósito anticipado pendiente de pago. Puedes pedir otro cuando Cotizapp lo deposite.",
  SIN_PENDIENTES: "Ya no tienes entregas pendientes de liquidar: no hay nada que adelantar.",
  MONTO_INSUFICIENTE: "Tu acumulado no alcanza a cubrir la comisión del depósito anticipado."
};

/** Codigos tras los que conviene volver a pedir la vista previa (el acumulado o la solicitud cambio). */
const RECARGAR_VISTA_PREVIA = new Set(["ENVIO_NO_ELEGIBLE", "ACUMULADO_CAMBIO", "SOLICITUD_PENDIENTE", "ANTICIPO_ABIERTO", "SIN_PENDIENTES", "MONTO_INSUFICIENTE"]);
/** Tras estos no tiene sentido recalcular la seleccion: se recarga la vista completa (muestra la solicitud o el anticipo abierto). */
const RECARGAR_COMPLETA = new Set(["SOLICITUD_PENDIENTE", "ANTICIPO_ABIERTO"]);

/** Estado de una solicitud de anticipo, en palabras y con su tono de insignia. */
export const ESTADO_SOLICITUD: Record<EstadoSolicitudAnticipo, { texto: string; tono: "aviso" | "ok" | "error" | "neutro" }> = {
  pendiente: { texto: "Pendiente de aprobación", tono: "aviso" },
  aprobada: { texto: "Aprobada", tono: "ok" },
  rechazada: { texto: "Rechazada", tono: "error" },
  cancelada: { texto: "Cancelada", tono: "neutro" }
};

/** Errores de POST /liquidaciones/anticipada/solicitudes/:id/cancelar. */
export const ERRORES_CANCELAR: Record<string, string> = {
  SOLICITUD_NO_PENDIENTE: "Esta solicitud ya se resolvió (Cotizapp la aprobó o la rechazó) y no se puede cancelar. Actualizamos su estado.",
  SOLICITUD_NO_ENCONTRADA: "No encontramos esa solicitud. Actualizamos la información."
};

const codigoError = (err: unknown): string | undefined =>
  err instanceof HttpErrorResponse ? (err.error as { error?: { code?: string } } | null)?.error?.code : undefined;

/**
 * Ids de un 409 ENVIO_NO_ELEGIBLE (`error.detalle.envios[].envioId`). `null` si
 * el error es otro; `[]` si es ese codigo pero no trae el detalle.
 */
export function enviosNoElegibles(err: unknown): number[] | null {
  return detalleNoElegibles(err)?.map((e) => e.envioId) ?? null;
}

/** Como enviosNoElegibles, con el motivo de cada uno (NO_ENCONTRADO, NO_ENTREGADO, YA_LIQUIDADO o RESERVADO). */
export function detalleNoElegibles(err: unknown): Array<{ envioId: number; motivo?: string }> | null {
  if (codigoError(err) !== "ENVIO_NO_ELEGIBLE") return null;
  const detalle = ((err as HttpErrorResponse).error as { error?: { detalle?: { envios?: Array<{ envioId?: unknown; motivo?: unknown }> } } }).error?.detalle;
  return (detalle?.envios ?? [])
    .filter((e) => typeof e.envioId === "number")
    .map((e) => ({ envioId: e.envioId as number, motivo: typeof e.motivo === "string" ? e.motivo : undefined }));
}

/** Aviso de un ENVIO_NO_ELEGIBLE: si alguna entrega esta en otra solicitud pendiente, lo dice. */
function textoNoElegibles(err: unknown): string {
  const reservada = detalleNoElegibles(err)?.some((e) => e.motivo === "RESERVADO");
  return ERRORES_ANTICIPO[reservada ? "ENVIO_RESERVADO" : "ENVIO_NO_ELEGIBLE"]!;
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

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
// 2026-12-12 (tarde): el proveedor ELIGE que entregas adelantar. Si la vista
// previa trae `elegibles`, se muestran en una tabla con casillas (todas
// marcadas al abrir). Cada cambio de la seleccion pide de nuevo la vista previa
// con `?envios=` (espera ESPERA_RECALCULO_MS y descarta respuestas viejas): los
// montos y el tramo los calcula siempre el backend. "Continuar" lleva a un
// resumen y ahi se confirma con POST { envios, netoConfirmado }. Sin
// `elegibles` (backend anterior) queda el flujo de antes: adelanta todo.
// Contrato v2 (aprobacion del admin): el POST crea una SOLICITUD pendiente
// (no liquida) y reserva esas entregas. El panel muestra la solicitud
// pendiente con "Cancelar solicitud" (con confirmacion) y el historial corto
// de solicitudes (aprobada, rechazada con motivo, cancelada). Ese estado se
// pide al entrar a la pestana (GET /liquidaciones/anticipada, sin bloquear la
// lista; si falla se ignora) y se muestra fuera del panel de seleccion; con
// una solicitud pendiente no se ofrece "Pedir deposito anticipado".
@Component({
  selector: "app-liquidaciones-proveedor",
  standalone: true,
  imports: [CargandoComponent, NgTemplateOutlet],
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

  /** Seleccion de entregas (solo si la vista previa trae `elegibles`). */
  readonly seleccion = signal<ReadonlySet<number>>(new Set());
  readonly recalculando = signal(false);
  readonly errorRecalculo = signal(false);
  readonly paso = signal<"elegir" | "confirmar">("elegir");
  private readonly tituloConfirmar = viewChild<ElementRef<HTMLElement>>("tituloConfirmar");
  private readonly botonContinuar = viewChild<ElementRef<HTMLButtonElement>>("botonContinuar");
  private temporizador: ReturnType<typeof setTimeout> | null = null;
  /** Sube con cada pedido de vista previa: una respuesta con un turno viejo se descarta. */
  private turno = 0;

  /** Cancelar la solicitud pendiente: pide confirmacion y luego la envia. */
  readonly confirmandoCancelar = signal(false);
  readonly cancelandoSolicitud = signal(false);
  /** Aviso de cancelar la solicitud (va fuera del panel, junto a la tarjeta). */
  readonly avisoSolicitud = signal<{ tono: "aviso" | "error"; texto: string } | null>(null);
  readonly solicitudPendiente = computed(() => this.vistaPrevia()?.solicitudPendiente ?? null);
  readonly solicitudesAnticipo = computed(() => this.vistaPrevia()?.solicitudes ?? []);
  private readonly botonAnticipo = viewChild<ElementRef<HTMLButtonElement>>("botonAnticipo");
  private readonly botonCancelarSolicitud = viewChild<ElementRef<HTMLButtonElement>>("botonCancelarSolicitud");
  private readonly botonConfirmarCancelar = viewChild<ElementRef<HTMLButtonElement>>("botonConfirmarCancelar");
  readonly estadoSolicitud = (s: SolicitudAnticipo) => ESTADO_SOLICITUD[s.estado] ?? { texto: s.estado, tono: "neutro" as const };
  /** Contrato v2: el POST deja una solicitud por aprobar (los textos dicen "solicitar", no "depositar"). */
  readonly conAprobacion = computed(() => {
    const v = this.vistaPrevia();
    return !!v && (v.solicitudes !== undefined || v.solicitudPendiente !== undefined);
  });

  readonly elegibles = computed<EnvioElegibleAnticipo[]>(() => this.vistaPrevia()?.elegibles ?? []);
  /** Tabla con casillas: hay elegibles y no hay otro anticipo abierto. Sin `elegibles` (backend anterior), flujo de antes. */
  readonly modoSeleccion = computed(() => {
    const v = this.vistaPrevia();
    return !!v?.elegibles?.length && v.motivo !== "ANTICIPO_ABIERTO" && v.motivo !== "SOLICITUD_PENDIENTE" && !v.solicitudAbierta && !v.solicitudPendiente;
  });
  readonly cantidadMarcadas = computed(() => this.seleccion().size);
  readonly todasMarcadas = computed(() => this.elegibles().length > 0 && this.elegibles().every((e) => this.seleccion().has(e.envioId)));
  readonly algunasMarcadas = computed(() => this.cantidadMarcadas() > 0 && !this.todasMarcadas());
  readonly noMarcadas = computed(() => this.elegibles().filter((e) => !this.seleccion().has(e.envioId)).length);
  /** Los montos en pantalla son de la seleccion actual (el backend devuelve con que ids calculo). */
  readonly montosAlDia = computed(() => {
    const v = this.vistaPrevia();
    const s = this.seleccion();
    if (!v || this.recalculando() || this.errorRecalculo()) return false;
    if (!v.seleccion) return true;
    return v.seleccion.length === s.size && v.seleccion.every((id) => s.has(id));
  });
  readonly puedeContinuar = computed(() => !!this.vistaPrevia()?.disponible && this.cantidadMarcadas() > 0 && this.montosAlDia() && !this.confirmando());
  /** Por que "Continuar" esta deshabilitado (null si no lo esta). */
  readonly motivoSinContinuar = computed(() => {
    const v = this.vistaPrevia();
    if (!this.cantidadMarcadas()) return "Marca al menos una entrega para continuar.";
    if (this.errorRecalculo()) return "No pudimos calcular los montos de tu selección.";
    if (!this.montosAlDia()) return "Recalculando los montos de tu selección…";
    if (v && !v.disponible) return textoMotivoAnticipo(v);
    return null;
  });
  /** Para lectores de pantalla: un resumen corto cada vez que cambian los montos. */
  readonly anuncioTotales = computed(() => {
    const v = this.vistaPrevia();
    const n = this.cantidadMarcadas();
    if (!this.modoSeleccion() || !v) return "";
    if (!n) return "No marcaste entregas.";
    // Mientras recalcula lo anuncia el indicador (role="status"); con error, el role="alert".
    if (!this.montosAlDia()) return "";
    return `${plural(n, "entrega marcada", "entregas marcadas")}. Monto elegido ${formatearClp(v.acumulado.montoNeto)}, comisión de anticipo ${formatearClp(v.comisionAnticipo)}, recibes ${formatearClp(v.netoARecibir)}.`;
  });

  readonly clp = formatearClp;
  readonly motivoAnticipo = textoMotivoAnticipo;
  readonly esAnticipada = (l: Liquidacion) => l.tipo === "anticipada";
  readonly comisionAnticipo = (l: Liquidacion) => l.comisionAnticipo ?? 0;
  readonly periodo = textoPeriodo;
  readonly fechaPago = textoFechaPago;
  readonly corta = (iso: string) => sinPunto(DIA_MES.format(new Date(iso)));
  readonly diaSemana = (iso: string) => DIA_SEMANA.format(ymd(iso));
  readonly plural = plural;
  /** "CM-10006, CM-10007" (hasta 4, luego "y N mas"). */
  readonly folios = (s: SolicitudAnticipo) => {
    const f = s.envios.map((e) => e.ordenCodigo);
    return f.length > 4 ? `${f.slice(0, 4).join(", ")} y ${f.length - 4} más` : f.join(", ");
  };

  constructor() {
    void this.cargar();
    inject(DestroyRef).onDestroy(() => this.cancelarRecalculo());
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
    void this.cargarResumenAnticipo();
  }

  /**
   * Estado de la solicitud de anticipo al entrar (contrato v2). No bloquea la
   * lista y un error se ignora: la tarjeta y el historial simplemente no salen.
   * Con el panel abierto no pisa su vista previa.
   */
  private async cargarResumenAnticipo(): Promise<void> {
    if (this.anticipoAbierto()) return;
    try {
      const v = await this.panel.anticipada();
      if (!this.anticipoAbierto()) this.vistaPrevia.set(v);
    } catch {
      // silencio: es informativo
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
    this.avisoSolicitud.set(null);
    setTimeout(() => this.tituloAnticipo()?.nativeElement.focus());
    await this.cargarVistaPrevia();
  }

  cerrarAnticipo(): void {
    this.cancelarRecalculo();
    this.anticipoAbierto.set(false);
    this.avisoAnticipo.set(null);
    this.paso.set("elegir");
    this.confirmandoCancelar.set(false);
  }

  /**
   * Vista previa de todas las entregas pendientes (sin `?envios`). Al abrir
   * quedan todas marcadas; con `marcarTodas = false` se conserva lo marcado que
   * siga siendo elegible (tras un 409 que dejo la seleccion vacia).
   */
  async cargarVistaPrevia(marcarTodas = true): Promise<void> {
    this.cancelarRecalculo();
    const turno = ++this.turno;
    this.estadoAnticipo.set("cargando");
    this.paso.set("elegir");
    this.confirmandoCancelar.set(false);
    try {
      const v = await this.panel.anticipada();
      if (turno !== this.turno) return;
      const ids = marcarTodas ? (v.seleccion ?? v.elegibles?.map((e) => e.envioId) ?? []) : [...this.seleccion()];
      this.aplicarVista(v, ids);
      this.estadoAnticipo.set("ok");
    } catch {
      if (turno === this.turno) this.estadoAnticipo.set("error");
    }
  }

  alternarEnvio(envioId: number): void {
    const s = new Set(this.seleccion());
    if (s.has(envioId)) s.delete(envioId);
    else s.add(envioId);
    this.seleccion.set(s);
    this.programarRecalculo();
  }

  alternarTodas(): void {
    this.seleccion.set(this.todasMarcadas() ? new Set() : new Set(this.elegibles().map((e) => e.envioId)));
    this.programarRecalculo();
  }

  /** Espera a que el proveedor deje de marcar y recien ahi pide los montos. */
  private programarRecalculo(): void {
    this.cancelarRecalculo();
    this.paso.set("elegir");
    this.errorRecalculo.set(false);
    if (!this.seleccion().size) return;
    this.recalculando.set(true);
    this.temporizador = setTimeout(() => {
      this.temporizador = null;
      void this.recalcular();
    }, ESPERA_RECALCULO_MS);
  }

  /** Invalida la espera y cualquier respuesta en vuelo. */
  private cancelarRecalculo(): void {
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = null;
    this.turno++;
    this.recalculando.set(false);
  }

  /** GET /liquidaciones/anticipada?envios= con la seleccion actual. Un 409 ENVIO_NO_ELEGIBLE quita esos ids y vuelve a pedir. */
  async recalcular(): Promise<void> {
    const turno = ++this.turno;
    const ids = this.idsMarcados();
    if (!ids.length) {
      this.recalculando.set(false);
      return;
    }
    this.recalculando.set(true);
    this.errorRecalculo.set(false);
    try {
      const v = await this.panel.anticipada(ids);
      if (turno !== this.turno) return;
      this.recalculando.set(false);
      this.aplicarVista(v, ids);
    } catch (err) {
      if (turno !== this.turno) return;
      this.recalculando.set(false);
      const fuera = enviosNoElegibles(err);
      if (fuera) {
        this.avisoAnticipo.set({ tono: "aviso", texto: textoNoElegibles(err) });
        await this.quitarYRecalcular(fuera);
      } else {
        this.errorRecalculo.set(true);
      }
    }
  }

  /** Paso 2: resumen antes de enviar. El foco va al titulo del resumen. */
  revisarAnticipo(): void {
    if (!this.puedeContinuar()) return;
    this.avisoAnticipo.set(null);
    this.paso.set("confirmar");
    setTimeout(() => this.tituloConfirmar()?.nativeElement.focus());
  }

  volverAElegir(): void {
    this.paso.set("elegir");
    setTimeout(() => this.botonContinuar()?.nativeElement.focus());
  }

  /** Confirma con el neto que el proveedor vio (y su seleccion); un 409 explica que paso y, si corresponde, recalcula. */
  async confirmarAnticipo(): Promise<void> {
    const v = this.vistaPrevia();
    if (!v?.disponible || this.confirmando()) return;
    const conSeleccion = this.modoSeleccion();
    if (conSeleccion && !this.puedeContinuar()) return;
    const ids = conSeleccion ? this.idsMarcados() : undefined;
    this.confirmando.set(true);
    this.avisoAnticipo.set(null);
    try {
      const r = await this.panel.solicitarAnticipada(v.netoARecibir, ids);
      this.paso.set("elegir");
      if (r.solicitud) {
        // Contrato v2: queda pendiente de aprobacion. Se cierra el panel: la tarjeta de la solicitud va fuera de el.
        const s = r.solicitud;
        this.anticipoAbierto.set(false);
        this.anticipoPedido.set(
          `Enviamos tu solicitud de depósito anticipado por ${formatearClp(s.montoNeto)} (${plural(s.cantidadEnvios, "entrega", "entregas")}). Cotizapp la revisa y te avisamos por correo.`
        );
        await this.cargarVistaPrevia();
        return;
      }
      this.anticipoAbierto.set(false);
      const cuantas = r.envios?.length ?? ids?.length;
      const entregas = conSeleccion && cuantas ? ` (${plural(cuantas, "entrega", "entregas")})` : "";
      this.anticipoPedido.set(
        `Pedimos tu depósito anticipado por ${formatearClp(r.liquidacion?.montoNeto ?? v.netoARecibir)}${entregas}. Cotizapp lo deposita en tu cuenta en los próximos días hábiles; lo verás como "Por pagar" hasta que se pague.`
      );
      await this.cargar();
    } catch (err) {
      const code = codigoError(err);
      const texto = code === "ENVIO_NO_ELEGIBLE" ? textoNoElegibles(err) : ((code && ERRORES_ANTICIPO[code]) ?? "No pudimos pedir el depósito anticipado. Inténtalo de nuevo.");
      if (code && RECARGAR_VISTA_PREVIA.has(code)) {
        this.paso.set("elegir");
        const fuera = enviosNoElegibles(err);
        if (fuera) await this.quitarYRecalcular(fuera);
        else if (conSeleccion && this.seleccion().size && !RECARGAR_COMPLETA.has(code)) await this.recalcular();
        else await this.cargarVistaPrevia();
      }
      this.avisoAnticipo.set({ tono: code === "ACUMULADO_CAMBIO" || code === "ENVIO_NO_ELEGIBLE" ? "aviso" : "error", texto });
    } finally {
      this.confirmando.set(false);
    }
  }

  pedirCancelarSolicitud(): void {
    this.confirmandoCancelar.set(true);
    setTimeout(() => this.botonConfirmarCancelar()?.nativeElement.focus());
  }

  mantenerSolicitud(): void {
    this.confirmandoCancelar.set(false);
    setTimeout(() => this.botonCancelarSolicitud()?.nativeElement.focus());
  }

  /** POST .../solicitudes/:id/cancelar: libera las entregas y recarga la vista previa. */
  async cancelarSolicitud(): Promise<void> {
    const s = this.vistaPrevia()?.solicitudPendiente;
    if (!s || this.cancelandoSolicitud()) return;
    this.cancelandoSolicitud.set(true);
    this.avisoSolicitud.set(null);
    this.anticipoPedido.set(null);
    try {
      await this.panel.cancelarSolicitudAnticipo(s.id);
      await this.cargarVistaPrevia();
      this.avisoSolicitud.set({ tono: "aviso", texto: "Cancelaste tu solicitud. Esas entregas vuelven a quedar para el pago del martes, sin comisión." });
      setTimeout(() => this.botonAnticipo()?.nativeElement.focus());
    } catch (err) {
      const code = codigoError(err);
      const texto = (code && ERRORES_CANCELAR[code]) ?? "No pudimos cancelar la solicitud. Inténtalo de nuevo.";
      if (code && ERRORES_CANCELAR[code]) await this.cargarVistaPrevia();
      this.avisoSolicitud.set({ tono: "error", texto });
    } finally {
      this.cancelandoSolicitud.set(false);
      this.confirmandoCancelar.set(false);
    }
  }

  private idsMarcados(): number[] {
    return [...this.seleccion()].sort((a, b) => a - b);
  }

  /** Deja la vista previa nueva y la seleccion pedida, sin los ids que ya no son elegibles. */
  private aplicarVista(v: VistaPreviaAnticipada, ids: readonly number[]): void {
    this.vistaPrevia.set(v);
    if (!v.elegibles) {
      this.seleccion.set(new Set());
      return;
    }
    const validos = new Set(v.elegibles.map((e) => e.envioId));
    const quedan = new Set(ids.filter((id) => validos.has(id)));
    this.seleccion.set(quedan);
    // Si los montos no son de lo que quedo marcado (salio algo de la lista, o
    // se recargo la lista completa conservando la seleccion), recalcular.
    const calculada = v.seleccion;
    if (quedan.size && calculada && !(calculada.length === quedan.size && calculada.every((id) => quedan.has(id)))) this.programarRecalculo();
  }

  /** Tras un ENVIO_NO_ELEGIBLE: quita esos ids y pide de nuevo; sin detalle o sin nada marcado, recarga la lista completa. */
  private async quitarYRecalcular(fuera: number[]): Promise<void> {
    const s = new Set(this.seleccion());
    for (const id of fuera) s.delete(id);
    this.seleccion.set(s);
    if (fuera.length && s.size) await this.recalcular();
    else await this.cargarVistaPrevia(false);
  }
}
