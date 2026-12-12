import { HttpErrorResponse } from "@angular/common/http";
import { Component, computed, effect, inject, signal, untracked } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { CheckoutService, NavegadorPasarela } from "../../core/checkout/checkout.service";
import { DocumentoTributario, OrdenDetalle } from "../../core/models/checkout.models";
import { CarroState, LineaVolverAComprar, ResultadoVolverAComprar } from "../../core/state/carro.state";
import { formatearClp } from "../../shared/formato";
import { DetalleOrdenComponent } from "./detalle-orden.component";
import { estadoOrden, tonoOrden } from "./estados";
import { CargandoComponent } from "../../shared/cargando/cargando.component";

const productos = (n: number) => `${n} ${n === 1 ? "producto" : "productos"}`;

/** Las lineas de todos los envios del pedido, para "Volver a comprar". */
export function lineasDelPedido(o: OrdenDetalle): LineaVolverAComprar[] {
  return o.envios.flatMap((e) => (e.lineas ?? []).map((l) => ({ ofertaId: l.ofertaId, cantidad: l.cantidad, precioUnitario: l.precioUnitario })));
}

/** Lo que muestra el carro despues de "Volver a comprar". */
export function avisoVolverAComprar(codigo: string, r: ResultadoVolverAComprar): { texto: string; tono: "ok" | "aviso" } {
  const partes = [
    r.omitidas
      ? `Agregamos ${productos(r.agregadas)} de tu pedido ${codigo}. ${r.omitidas === 1 ? "Uno ya no está disponible y no se agregó" : `${r.omitidas} ya no están disponibles y no se agregaron`}.`
      : `Agregamos ${r.agregadas === 1 ? "el producto" : `los ${r.agregadas} productos`} de tu pedido ${codigo}. Si ya estaban en el carro, sumamos las cajas.`
  ];
  if (r.quitadasDelCarro) partes.push(`También quitamos del carro ${productos(r.quitadasDelCarro)} que ya no estaba${r.quitadasDelCarro === 1 ? "" : "n"} disponible${r.quitadasDelCarro === 1 ? "" : "s"}.`);
  return { texto: partes.join(" "), tono: r.omitidas || r.quitadasDelCarro ? "aviso" : "ok" };
}

// /pedidos/:id (KAN-98): detalle de una orden del comprador con el
// seguimiento de cada envio y la descarga de la boleta o factura. Si sigue
// pendiente de pago, se puede pagar desde aqui. "Volver a comprar" (KAN-248)
// suma sus lineas al carro y lleva a /carro.
@Component({
  selector: "app-pedido",
  standalone: true,
  imports: [CargandoComponent, RouterLink, DetalleOrdenComponent],
  templateUrl: "./pedido.component.html",
  styleUrl: "./pedidos.component.css"
})
export class PedidoComponent {
  private readonly ruta = inject(ActivatedRoute);
  private readonly checkout = inject(CheckoutService);
  private readonly pasarela = inject(NavegadorPasarela);
  private readonly carro = inject(CarroState);
  private readonly router = inject(Router);
  private readonly params = toSignal(this.ruta.paramMap, { requireSync: true });

  readonly id = computed(() => Number(this.params().get("id")));
  readonly orden = signal<OrdenDetalle | null>(null);
  readonly documentos = signal<DocumentoTributario[]>([]);
  readonly estado = signal<"cargando" | "ok" | "no-encontrada" | "error">("cargando");
  readonly pagando = signal(false);
  readonly errorPago = signal<string | null>(null);
  readonly comprando = signal(false);
  readonly errorCompra = signal<string | null>(null);
  /** Se ofrece en un pedido ya pagado (o cerrado) que trae lineas. */
  readonly puedeVolverAComprar = computed(() => {
    const o = this.orden();
    return !!o && o.estado !== "pendiente_pago" && lineasDelPedido(o).length > 0;
  });

  readonly clp = formatearClp;
  readonly estadoOrden = estadoOrden;
  readonly tonoOrden = tonoOrden;

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.cargar(id));
    });
  }

  async cargar(id = this.id()): Promise<void> {
    this.estado.set("cargando");
    try {
      const o = await this.checkout.orden(id);
      this.orden.set(o);
      this.documentos.set([]);
      this.estado.set("ok");
      // Los documentos llegan despues, sin atrasar el detalle.
      if (o.estadoPago === "pagado") this.documentos.set(await this.checkout.documentos(id).catch(() => []));
    } catch (err) {
      this.estado.set(err instanceof HttpErrorResponse && (err.status === 404 || err.status === 400) ? "no-encontrada" : "error");
    }
  }

  async volverAComprar(): Promise<void> {
    const o = this.orden();
    if (!o || this.comprando()) return;
    this.comprando.set(true);
    this.errorCompra.set(null);
    try {
      const r = await this.carro.volverAComprar(lineasDelPedido(o));
      if (!r.agregadas) {
        this.errorCompra.set("Ninguno de los productos de este pedido está disponible hoy. Busca alternativas en el catálogo.");
        return;
      }
      this.carro.avisoPendiente.set(avisoVolverAComprar(o.codigo, r));
      await this.router.navigateByUrl("/carro");
    } catch {
      this.errorCompra.set("No pudimos agregar los productos al carro. Inténtalo de nuevo.");
    } finally {
      this.comprando.set(false);
    }
  }

  async pagar(): Promise<void> {
    const o = this.orden();
    if (!o || this.pagando()) return;
    this.pagando.set(true);
    this.errorPago.set(null);
    try {
      const pago = await this.checkout.iniciarPago(o.id, "tarjeta");
      this.pasarela.ir(pago.urlPago, pago.token, pago.metodo);
    } catch {
      this.pagando.set(false);
      this.errorPago.set("No pudimos conectar con la pasarela de pago. Inténtalo en unos minutos.");
    }
  }
}
