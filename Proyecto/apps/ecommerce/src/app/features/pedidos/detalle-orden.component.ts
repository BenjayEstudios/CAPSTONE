import { DOCUMENT } from "@angular/common";
import { Component, computed, inject, input, signal } from "@angular/core";
import { CheckoutService } from "../../core/checkout/checkout.service";
import { DireccionEntrega, DocumentoTributario, EnvioOrden, MedioPago, OrdenDetalle } from "../../core/models/checkout.models";
import { formatearClp, plazo } from "../../shared/formato";
import { CalificarEnvioComponent } from "./calificar-envio.component";
import { SeguimientoCourierComponent } from "./seguimiento-courier.component";
import { estadoEnvio, PasoSeguimiento, pasosEnvio } from "./estados";
import { CargandoComponent } from "../../shared/cargando/cargando.component";

// Medio de pago. Con tarjeta se nombra la pasarela con la que se pago
// (campo `pasarela` de la orden, el mismo criterio que la app):
// "Tarjeta (Webpay)", "Tarjeta (PayPal)" o "Tarjeta (pago de prueba)"; sin el
// dato, "Tarjeta de crédito o débito".
const PASARELAS: Record<NonNullable<OrdenDetalle["pasarela"]>, string> = {
  webpay: "Tarjeta (Webpay)",
  paypal: "Tarjeta (PayPal)",
  simulada: "Tarjeta (pago de prueba)"
};

/** Nombre del medio de pago de una orden. */
export function nombreMedioPago(medio: MedioPago | null, pasarela: OrdenDetalle["pasarela"]): string {
  if (!medio) return "—";
  if (medio === "tarjeta" && pasarela) return PASARELAS[pasarela];
  return MEDIOS[medio];
}

const MEDIOS: Record<MedioPago, string> = {
  tarjeta: "Tarjeta de crédito o débito",
  transferencia: "Transferencia bancaria",
  linea_credito: "Línea de crédito Cotizapp"
};

const NOMBRES_DTE: Record<number, string> = {
  33: "Factura electrónica",
  39: "Boleta electrónica",
  52: "Guía de despacho",
  61: "Nota de crédito"
};

/** "Boleta electrónica N.º 1" */
export function nombreDocumento(d: Pick<DocumentoTributario, "tipoDte" | "tipoNombre" | "folio">): string {
  return `${NOMBRES_DTE[d.tipoDte] ?? d.tipoNombre} N.º ${d.folio}`;
}

const fechaCorta =new Intl.DateTimeFormat("es-CL", { weekday: "long", day: "numeric", month: "long" });
const fechaHora = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** "Av. Irarrázaval 3450, Local 2, Ñuñoa" */
export function textoDireccion(d: DireccionEntrega): string {
  return [[d.calle, d.numero].filter(Boolean).join(" "), d.complemento, d.comunaNombre].filter(Boolean).join(", ");
}

/** Fecha estimada de entrega: pago + plazo del envio. Sin pago todavia no hay fecha. */
export function entregaEstimada(o: Pick<OrdenDetalle, "pagadoEn">, e: Pick<EnvioOrden, "plazoHoras">): Date | null {
  if (e.plazoHoras === null || !o.pagadoEn) return null;
  const desde = new Date(o.pagadoEn);
  if (Number.isNaN(desde.getTime())) return null;
  return new Date(desde.getTime() + e.plazoHoras * 3600_000);
}

/** Texto del motivo con que el distribuidor anulo una linea (2026-12-12). */
export function textoMotivoAnulacion(m: string | null | undefined): string {
  return ({ sin_stock: "sin stock", producto_danado: "producto dañado", error_precio: "error de precio" } as Record<string, string>)[m ?? ""] ?? "otro motivo";
}

// Detalle consolidado de una orden (KAN-96): folio, medio de pago y totales,
// y por cada distribuidor sus lineas, modalidad (despacho o retiro, con el
// punto), plazo y estado, con los documentos tributarios. Lo usa el resultado
// del pago y lo puede usar "Mis pedidos" (KAN-98).
@Component({
  selector: "app-detalle-orden",
  standalone: true,
  imports: [CargandoComponent, CalificarEnvioComponent, SeguimientoCourierComponent],
  templateUrl: "./detalle-orden.component.html",
  styleUrl: "./detalle-orden.component.css"
})
export class DetalleOrdenComponent {
  private readonly checkout = inject(CheckoutService);
  private readonly document = inject(DOCUMENT);

  readonly orden = input.required<OrdenDetalle>();
  readonly documentos = input<DocumentoTributario[]>([]);

  readonly descargando = signal<number | null>(null);
  readonly errorPdf = signal<string | null>(null);

  readonly clp = formatearClp;
  readonly motivoAnulacion = textoMotivoAnulacion;
  readonly plazo = plazo;
  readonly textoDireccion = textoDireccion;
  readonly nombreDocumento = nombreDocumento;

  /** Boleta o factura de la orden (sin envio asociado). */
  readonly comprobantes = computed(() => this.documentos().filter((d) => d.ordenEnvioId === null && (d.tipoDte === 33 || d.tipoDte === 39)));

  medio(o: Pick<OrdenDetalle, "medioPago" | "pasarela">): string {
    return nombreMedioPago(o.medioPago, o.pasarela);
  }

  estadoEnvio(e: EnvioOrden): string {
    return estadoEnvio(e.estado);
  }

  /** Seguimiento del envio (KAN-98); solo cuando la orden ya esta pagada. */
  pasos(e: EnvioOrden): PasoSeguimiento[] {
    return this.orden().estadoPago === "pagado" ? pasosEnvio(e) : [];
  }

  /**
   * Guias del envio. El folio es correlativo por emisor (cada distribuidor
   * emite las suyas, como en el SII), asi que dos distribuidores pueden tener
   * la misma "N.º 1007": por eso la guia se nombra con su distribuidor.
   */
  guiasDe(e: EnvioOrden): DocumentoTributario[] {
    return this.documentos().filter((d) => d.ordenEnvioId === e.id);
  }

  fecha(iso: string | null): string {
    return iso ? fechaHora.format(new Date(iso)) : "—";
  }

  /** "Llega a más tardar el lunes 23 de noviembre" o plazo a convenir. */
  llegada(e: EnvioOrden): string {
    if (e.plazoHoras === null) return "Plazo a convenir con el distribuidor";
    const f = entregaEstimada(this.orden(), e);
    if (!f) return "El plazo corre desde que se confirma el pago";
    return `${e.modalidad === "retiro" ? "Listo para retirar" : "Llega"} a más tardar el ${fechaCorta.format(f)}`;
  }

  async abrirPdf(d: DocumentoTributario): Promise<void> {
    if (this.descargando() !== null) return;
    this.descargando.set(d.id);
    this.errorPdf.set(null);
    try {
      const blob = await this.checkout.pdf(d.id);
      const url = URL.createObjectURL(blob);
      this.document.defaultView?.open(url, "_blank", "noopener");
      // El navegador ya abrio el PDF; la URL se libera un rato despues.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      this.errorPdf.set("No pudimos abrir el documento. Inténtalo de nuevo.");
    } finally {
      this.descargando.set(null);
    }
  }
}
