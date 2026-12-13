import { HttpErrorResponse } from "@angular/common/http";
import { Component, computed, effect, inject, signal, untracked } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { AnaliticaService } from "../../core/analitica/analitica.service";
import { CatalogoService } from "../../core/catalogo/catalogo.service";
import { FichaProducto, OfertaFicha, OrigenVisita } from "../../core/models/catalogo.models";
import { CarroDrawerState } from "../../core/state/carro-drawer.state";
import { CarroState } from "../../core/state/carro.state";
import { SessionState } from "../../core/state/session.state";
import { cajas as textoCajas, cajasMinimas, textoMinimo, unidades, unidadesDeCaja } from "../../shared/compra";
import { AtribucionImagenComponent } from "../../shared/atribucion-imagen/atribucion-imagen.component";
import { FotoProductoComponent } from "./foto-producto.component";
import { formatearClp, plazo } from "../../shared/formato";
import { CargandoComponent } from "../../shared/cargando/cargando.component";
import { IconoComponent } from "../../shared/icono/icono.component";

/** Una forma de entrega de la oferta, para los chips de la ficha. */
export interface ChipEntrega {
  tipo: "despacho" | "retiro" | "sin-despacho";
  texto: string;
  /** Detalle chico bajo el chip ("Gratis sobre $150.000"). */
  nota?: string;
}

/**
 * Oferta que se puede comprar hoy: sin cifra de stock no hay tope; con cifra
 * tiene que alcanzar para el minimo de compra (la misma regla que el catalogo
 * del backend, que ya no lista productos sin stock).
 */
export function conStock(o: Pick<OfertaFicha, "cajasDisponibles" | "minimoCompra">): boolean {
  return o.cajasDisponibles === null || o.cajasDisponibles >= cajasMinimas(o);
}

export interface Aviso {
  tipo: "ok" | "error";
  texto: string;
  conEnlaceCarro?: boolean;
}

// /producto/:id (KAN-92 y KAN-93): ficha unica del producto con el
// comparador de distribuidores, en tabla (todos, por precio por unidad) o lado
// a lado (los 3 mas baratos). El precio de la oferta es el de la caja; se
// compara por unidad porque las cajas pueden ser de distinto tamano (KAN-212). "Comprar" agrega esa oferta al carro. Registra
// vista_producto al abrir y click_oferta al comprar.
@Component({
  selector: "app-producto",
  standalone: true,
  imports: [CargandoComponent, IconoComponent, RouterLink, AtribucionImagenComponent, FotoProductoComponent],
  templateUrl: "./producto.component.html",
  styleUrl: "./producto.component.css"
})
export class ProductoComponent {
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly catalogo = inject(CatalogoService);
  private readonly analitica = inject(AnaliticaService);
  private readonly carro = inject(CarroState);
  readonly drawer = inject(CarroDrawerState);
  readonly session = inject(SessionState);
  private readonly params = toSignal(this.ruta.paramMap, { requireSync: true });
  private readonly query = toSignal(this.ruta.queryParamMap, { requireSync: true });

  readonly id = computed(() => Number(this.params().get("id")));
  readonly vista = computed(() => (this.query().get("vista") === "lado" ? "lado" : "tabla"));
  readonly ficha = signal<FichaProducto | null>(null);
  readonly estado = signal<"cargando" | "ok" | "no-encontrado" | "error">("cargando");
  readonly comprando = signal<number | null>(null);
  readonly aviso = signal<Aviso | null>(null);

  /**
   * Ofertas para la tabla: primero las que tienen stock (en el orden del
   * backend, por precio por unidad) y al final las agotadas, marcadas "Sin
   * stock" y sin boton Comprar. Precio mas bajo, diferencia y "lado a lado"
   * usan solo las que tienen stock.
   */
  readonly ofertas = computed(() => {
    const todas = this.ficha()?.ofertas ?? [];
    return [...todas.filter(conStock), ...todas.filter((o) => !conStock(o))];
  });
  readonly disponibles = computed(() => (this.ficha()?.ofertas ?? []).filter(conStock));
  readonly masBarata = computed<OfertaFicha | null>(() => this.disponibles()[0] ?? null);
  readonly masCara = computed(() => this.disponibles().at(-1) ?? null);
  /** Diferencia POR UNIDAD entre el mas barato y el mas caro (las ofertas vienen ordenadas por unidad). */
  readonly diferencia = computed(() => (this.masCara()?.precioPorUnidad ?? 0) - (this.masBarata()?.precioPorUnidad ?? 0));
  readonly tresMasBaratas = computed(() => this.disponibles().slice(0, 3));
  readonly conStock = conStock;

  readonly clp = formatearClp;
  readonly plazo = plazo;
  readonly cajasMinimas = cajasMinimas;
  readonly textoMinimo = textoMinimo;
  private vistaRegistrada: number | null = null;

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.cargar(id));
    });
  }

  async cargar(id = this.id()): Promise<void> {
    this.estado.set("cargando");
    this.aviso.set(null);
    try {
      const f = await this.catalogo.ficha(id);
      this.ficha.set(f);
      this.estado.set("ok");
      if (this.vistaRegistrada !== id) {
        this.vistaRegistrada = id;
        const origen = this.query().get("origen");
        this.analitica.vistaProducto(id, (["catalogo", "busqueda"].includes(origen ?? "") ? origen : "directo") as OrigenVisita);
      }
    } catch (err) {
      this.estado.set(err instanceof HttpErrorResponse && (err.status === 404 || err.status === 400) ? "no-encontrado" : "error");
    }
  }

  cambiarVista(v: "tabla" | "lado"): void {
    void this.router.navigate([], { queryParams: { vista: v === "lado" ? "lado" : null }, queryParamsHandling: "merge", replaceUrl: true });
  }

  /** "4 unidades" (la caja sin dato de unidades se vende de a 1). */
  unidadesCaja(o: OfertaFicha): string {
    return unidades(unidadesDeCaja(o.unidadesPorCaja));
  }

  /** Precio por kg/L de la oferta, a partir del precio por unidad: "$2.498/L". */
  porMedida(o: OfertaFicha): string {
    return o.precioNormalizado ? `${this.clp(o.precioNormalizado.valor)}/${o.precioNormalizado.por === "unidad" ? "u" : o.precioNormalizado.por}` : "—";
  }

  /**
   * Como llega (2026-12-12): un chip por forma de entrega. "Despacho $4.990 ·
   * 24 h" (con "Gratis sobre $X" si el distribuidor lo ofrece), "Retiro en
   * tienda · gratis", o "No despacha a tu zona" si no cubre la comuna del
   * comprador (sin sesion, la Region Metropolitana).
   */
  entregas(o: OfertaFicha): ChipEntrega[] {
    const chips: ChipEntrega[] = [];
    if (o.modalidadEntrega !== "retiro") {
      const costo = o.proveedor.costoDespacho;
      if (costo === null) chips.push({ tipo: "sin-despacho", texto: "No despacha a tu zona" });
      else
        chips.push({
          tipo: "despacho",
          texto: `Despacho ${costo === 0 ? "gratis" : this.clp(costo)} · ${plazo(o.plazoHoras)}`,
          nota: costo > 0 && o.proveedor.despachoGratisDesde !== null ? `Gratis sobre ${this.clp(o.proveedor.despachoGratisDesde)}` : undefined
        });
    }
    if (o.modalidadEntrega !== "despacho")
      chips.push({ tipo: "retiro", texto: "Retiro en tienda · gratis", nota: o.modalidadEntrega === "retiro" ? `Listo en ${plazo(o.plazoHoras)}` : undefined });
    return chips;
  }

  async comprar(o: OfertaFicha): Promise<void> {
    const ficha = this.ficha();
    if (!ficha || this.comprando() || !conStock(o)) return;
    this.analitica.clickOferta(ficha.id, o.id);
    if (!this.session.autenticado()) {
      void this.router.navigate(["/ingresar"], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    if (!this.session.esComprador()) {
      this.aviso.set({ tipo: "error", texto: "Las compras se hacen con una cuenta de comprador." });
      return;
    }
    const cajas = cajasMinimas(o);
    this.comprando.set(o.id);
    this.aviso.set(null);
    try {
      await this.carro.agregar(o.id, cajas, o.precioUnitario);
      this.aviso.set({
        tipo: "ok",
        texto: `Agregaste ${textoCajas(cajas)} de ${ficha.nombre} de ${o.proveedor.nombre}.`,
        conEnlaceCarro: true
      });
    } catch (err) {
      const code = err instanceof HttpErrorResponse ? (err.error as { error?: { code?: string } } | null)?.error?.code : undefined;
      this.aviso.set({
        tipo: "error",
        texto: code === "OFERTA_NO_DISPONIBLE" || code === "OFERTA_NO_ENCONTRADA"
          ? "Esa oferta ya no está disponible. Recarga la página para ver los precios de hoy."
          : "No pudimos agregarlo al carro. Inténtalo de nuevo."
      });
    } finally {
      this.comprando.set(null);
    }
  }
}
