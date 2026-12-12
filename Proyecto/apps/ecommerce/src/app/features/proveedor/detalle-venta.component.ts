import { HttpErrorResponse } from "@angular/common/http";
import { DOCUMENT } from "@angular/common";
import { Component, computed, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { ActivatedRoute, RouterLink } from "@angular/router";
import { CheckoutService } from "../../core/checkout/checkout.service";
import { AvisosVentasService } from "../../core/proveedor/avisos-ventas.service";
import {
  DetalleVenta,
  EventoVenta,
  LineaVenta,
  MotivoAnulacion,
  ResultadoAnulacion,
  VentasProveedorService
} from "../../core/proveedor/ventas-proveedor.service";
import { CargandoComponent } from "../../shared/cargando/cargando.component";
import { formatearClp, formatearEntero, plazo } from "../../shared/formato";
import { textoDireccion } from "../pedidos/detalle-orden.component";
import { avisoAvance, ERRORES_ESTADO, ESTADOS_ENVIO, textoAccion } from "./ventas.component";

const PORCENTAJE = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 2 });
const FECHA_HORA = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** "8.00" -> "8 %"; "7.5" -> "7,5 %"; sin dato -> null. */
export function textoComision(pct: string | number | null | undefined): string | null {
  if (pct === null || pct === undefined || pct === "") return null;
  const n = Number(pct);
  return Number.isFinite(n) ? `${PORCENTAJE.format(n)} %` : null;
}

export const MOTIVOS_ANULACION: Array<{ valor: MotivoAnulacion; texto: string; ayuda: string }> = [
  { valor: "sin_stock", texto: "Sin stock", ayuda: "No te queda el producto para esta orden." },
  { valor: "producto_danado", texto: "Producto dañado", ayuda: "Lo que tienes no está en condiciones de entregarse." },
  { valor: "error_precio", texto: "Error de precio", ayuda: "El precio publicado estaba mal." },
  { valor: "otro", texto: "Otro motivo", ayuda: "Cuéntale al comprador qué pasó." }
];

const ERRORES_ANULACION: Record<string, string> = {
  ENVIO_NO_ANULABLE: "Esta orden ya salió: solo se anulan productos antes de despachar o dejar listo el retiro.",
  LINEA_YA_ANULADA: "Alguno de esos productos ya estaba anulado. Actualizamos el detalle.",
  LINEA_INVALIDA: "Alguno de esos productos no es de esta orden.",
  ORDEN_REEMBOLSADA: "La orden ya fue reembolsada.",
  ORDEN_NO_PAGADA: "La orden todavía no está pagada."
};

/** Monto que se devuelve al anular `ids`: sus lineas + el despacho si no queda ninguna vigente. */
export function montoAnulacion(d: Pick<DetalleVenta, "lineas" | "montos">, ids: ReadonlySet<number>): { lineas: number; despacho: number; total: number; todo: boolean } {
  const vigentes = d.lineas.filter((l) => !l.anulada);
  const elegidas = vigentes.filter((l) => ids.has(l.id));
  const lineas = elegidas.reduce((t, l) => t + l.totalLinea, 0);
  const todo = elegidas.length > 0 && elegidas.length === vigentes.length;
  const despacho = todo ? d.montos.despacho : 0;
  return { lineas, despacho, total: lineas + despacho, todo };
}

/** Texto del resultado de una anulacion (reembolso y correo) para el aviso. */
export function avisoAnulacion(r: ResultadoAnulacion): { texto: string; tono: "ok" | "error" } {
  const n = r.lineasAnuladas.length;
  const base = `Anulaste ${n} ${n === 1 ? "producto" : "productos"} de ${r.folio}.`;
  if (r.reembolso.resultado === "error") {
    return { tono: "error", texto: `${base} No pudimos emitir el reembolso de ${formatearClp(r.monto)}: el equipo de Cotizapp lo hará desde el admin.` };
  }
  const devolucion =
    r.reembolso.resultado === "ok"
      ? ` Devolvemos ${formatearClp(r.monto)} al comprador (nota de crédito N° ${r.reembolso.notaCredito?.folio})${r.reembolso.devolucionPasarela === "error" ? ", la devolución en la pasarela quedó pendiente" : ""}.`
      : "";
  const correo = r.correo === "ok" ? " Le avisamos por correo." : r.correo === "error" ? " No pudimos enviarle el correo." : "";
  return { tono: r.reembolso.devolucionPasarela === "error" ? "error" : "ok", texto: `${base}${devolucion}${correo}${r.estado === "cancelado" ? " Tu parte de la orden quedó cancelada." : ""}` };
}

// /proveedor/ventas/:envioId (2026-12-12; antes KAN-245 lo desplegaba bajo la
// fila): todo lo que el proveedor necesita para preparar y entregar su parte
// de una orden. Que preparar (con la anulacion de productos y su reembolso),
// cliente y contacto, entrega, montos hasta lo que recibe, documentos,
// historial de estados y la calificacion del comprador. El boton de estado
// avanza igual que en la lista.
@Component({
  selector: "app-detalle-venta",
  standalone: true,
  imports: [RouterLink, CargandoComponent],
  templateUrl: "./detalle-venta.component.html",
  styleUrl: "./detalle-venta.component.css"
})
export class DetalleVentaComponent {
  private readonly servicio = inject(VentasProveedorService);
  private readonly checkout = inject(CheckoutService);
  private readonly avisos = inject(AvisosVentasService);
  private readonly document = inject(DOCUMENT);

  readonly envioId = signal<number | null>(null);
  readonly detalle = signal<DetalleVenta | null>(null);
  readonly estado = signal<"cargando" | "ok" | "no_existe" | "error">("cargando");
  readonly moviendo = signal(false);
  readonly aviso = signal<{ texto: string; tono: "ok" | "error" } | null>(null);
  readonly descargando = signal<number | null>(null);

  // Anulacion
  readonly anulando = signal(false);
  readonly elegidas = signal<ReadonlySet<number>>(new Set());
  readonly motivo = signal<MotivoAnulacion | null>(null);
  readonly detalleMotivo = signal("");
  readonly enviandoAnulacion = signal(false);
  readonly errorAnulacion = signal<string | null>(null);

  readonly clp = formatearClp;
  readonly entero = formatearEntero;
  readonly plazo = plazo;
  readonly textoDireccion = textoDireccion;
  readonly textoComision = textoComision;
  readonly estados = ESTADOS_ENVIO;
  readonly textoAccion = textoAccion;
  readonly motivos = MOTIVOS_ANULACION;
  readonly fechaHora = (iso: string) => FECHA_HORA.format(new Date(iso)).replace(".", "");

  readonly vigentes = computed(() => (this.detalle()?.lineas ?? []).filter((l) => !l.anulada));
  readonly anuladas = computed(() => (this.detalle()?.lineas ?? []).filter((l) => !!l.anulada));
  readonly cajas = computed(() => this.vigentes().reduce((t, l) => t + l.cantidad, 0));
  readonly aDevolver = computed(() => {
    const d = this.detalle();
    return d ? montoAnulacion(d, this.elegidas()) : { lineas: 0, despacho: 0, total: 0, todo: false };
  });
  readonly puedeConfirmar = computed(
    () => this.elegidas().size > 0 && !!this.motivo() && (this.motivo() !== "otro" || this.detalleMotivo().trim().length > 0) && !this.enviandoAnulacion()
  );

  constructor() {
    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed())
      .subscribe((p) => {
        const id = Number(p.get("envioId"));
        this.envioId.set(Number.isInteger(id) && id > 0 ? id : null);
        this.aviso.set(null);
        this.cerrarAnulacion();
        void this.cargar();
      });
  }

  async cargar(sinParpadeo = false): Promise<void> {
    const id = this.envioId();
    if (id === null) {
      this.estado.set("no_existe");
      return;
    }
    if (!sinParpadeo) this.estado.set("cargando");
    try {
      this.detalle.set(await this.servicio.detalleVenta(id));
      this.estado.set("ok");
    } catch (err) {
      if (sinParpadeo && this.detalle()) return;
      this.estado.set(err instanceof HttpErrorResponse && (err.status === 404 || err.status === 400) ? "no_existe" : "error");
    }
  }

  async avanzar(): Promise<void> {
    const d = this.detalle();
    if (!d?.siguiente || this.moviendo()) return;
    const destino = d.siguiente;
    this.moviendo.set(true);
    this.aviso.set(null);
    try {
      const r = await this.servicio.cambiarEstado(d.envioId, destino);
      this.aviso.set({ tono: "ok", texto: avisoAvance({ folio: d.folio, cliente: d.cliente.nombre }, ESTADOS_ENVIO[destino].texto, r.envioCourier?.codigoSeguimiento ?? null) + " El comprador recibe un correo con el cambio." });
      void this.avisos.refrescar();
      await this.cargar(true);
    } catch (err) {
      const code = codigoError(err);
      this.aviso.set({ tono: "error", texto: (code && ERRORES_ESTADO[code]) ?? "No pudimos cambiar el estado. Inténtalo de nuevo." });
      if (code === "TRANSICION_INVALIDA") await this.cargar(true);
    } finally {
      this.moviendo.set(false);
    }
  }

  // ---- Anulacion ----
  abrirAnulacion(): void {
    this.anulando.set(true);
    this.aviso.set(null);
    this.errorAnulacion.set(null);
  }

  cerrarAnulacion(): void {
    this.anulando.set(false);
    this.elegidas.set(new Set());
    this.motivo.set(null);
    this.detalleMotivo.set("");
    this.errorAnulacion.set(null);
  }

  alternarLinea(l: LineaVenta): void {
    if (l.anulada) return;
    this.elegidas.update((s) => {
      const n = new Set(s);
      if (!n.delete(l.id)) n.add(l.id);
      return n;
    });
  }

  async confirmarAnulacion(): Promise<void> {
    const d = this.detalle();
    const motivo = this.motivo();
    if (!d || !motivo || !this.puedeConfirmar()) return;
    this.enviandoAnulacion.set(true);
    this.errorAnulacion.set(null);
    try {
      const detalle = this.detalleMotivo().trim();
      const r = await this.servicio.anular(d.envioId, { lineas: [...this.elegidas()], motivo, ...(detalle ? { detalle } : {}) });
      this.cerrarAnulacion();
      this.aviso.set(avisoAnulacion(r));
      void this.avisos.refrescar();
      await this.cargar(true);
    } catch (err) {
      const code = codigoError(err);
      this.errorAnulacion.set((code && ERRORES_ANULACION[code]) ?? "No pudimos anular los productos. Inténtalo de nuevo.");
      if (code === "LINEA_YA_ANULADA" || code === "ENVIO_NO_ANULABLE") await this.cargar(true);
    } finally {
      this.enviandoAnulacion.set(false);
    }
  }

  async abrirPdf(doc: { id: number }): Promise<void> {
    if (this.descargando() !== null) return;
    this.descargando.set(doc.id);
    try {
      const blob = await this.checkout.pdf(doc.id);
      const url = URL.createObjectURL(blob);
      this.document.defaultView?.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      this.aviso.set({ tono: "error", texto: "No pudimos abrir el documento. Inténtalo de nuevo." });
    } finally {
      this.descargando.set(null);
    }
  }

  estrellas(n: number): string {
    return "★".repeat(n) + "☆".repeat(Math.max(0, 5 - n));
  }

  iconoEvento(e: EventoVenta): string {
    switch (e.tipo) {
      case "anulacion":
        return "×";
      case "correo":
        return "@";
      case "calificacion":
        return "★";
      default:
        return "•";
    }
  }
}

function codigoError(err: unknown): string | undefined {
  return err instanceof HttpErrorResponse ? (err.error as { error?: { code?: string } } | null)?.error?.code : undefined;
}
