import { HttpErrorResponse } from "@angular/common/http";
import { Component, computed, effect, inject, signal, untracked } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import {
  CambioOferta,
  CambiosOferta,
  ComparacionOferta,
  EstadoOferta,
  OfertaProveedor,
  OfertasProveedorService,
  precioMaximo
} from "../../core/proveedor/ofertas-proveedor.service";
import { cajas as textoCajas, precioPorUnidad, unidadesDeCaja } from "../../shared/compra";
import { formatearClp, formatearEntero, plazo } from "../../shared/formato";
import { ImportarOfertasComponent } from "./importar-ofertas.component";
import { CargarListaIAComponent } from "./cargar-lista-ia.component";
import { CargandoComponent } from "../../shared/cargando/cargando.component";
import { escribirFiltros, leerFiltros, normalizar } from "../../shared/filtros/filtros-url";

/** Filtro de stock de Mis productos (2026-12-12). */
export type FiltroStock = "bajo" | "sin" | "con";
const ESTADOS_OFERTA: EstadoOferta[] = ["publicada", "pausada", "borrador"];
const FILTROS_STOCK: FiltroStock[] = ["bajo", "sin", "con"];

/** La oferta cumple el filtro de stock: sin stock (0), stock bajo (1 a STOCK_BAJO) o con stock (mas de 0). */
export function cumpleStock(o: Pick<OfertaProveedor, "cajasDisponibles">, f: FiltroStock | null): boolean {
  const c = o.cajasDisponibles;
  if (!f) return true;
  if (f === "sin") return c === 0;
  if (f === "bajo") return c !== null && c > 0 && c <= STOCK_BAJO;
  return c === null || c > 0;
}

/** Ofertas publicadas con este numero de cajas o menos se marcan como stock bajo (igual que el panel). */
export const STOCK_BAJO = 20;

const MODALIDAD: Record<OfertaProveedor["modalidadEntrega"], string> = { despacho: "despacho", retiro: "retiro", ambos: "despacho o retiro" };
const FECHA = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Etiqueta del estado tal como la ve el proveedor: el stock bajo se nota en las publicadas. */
export function estadoVisible(o: Pick<OfertaProveedor, "estado" | "cajasDisponibles">): { texto: string; tono: "ok" | "aviso" | "neutro" } {
  if (o.estado === "borrador") return { texto: "Borrador", tono: "neutro" };
  if (o.estado === "pausada") return { texto: "Pausada", tono: "neutro" };
  if (o.cajasDisponibles === 0) return { texto: "Sin stock", tono: "aviso" };
  if (o.cajasDisponibles !== null && o.cajasDisponibles <= STOCK_BAJO) return { texto: "Stock bajo", tono: "aviso" };
  return { texto: "Publicada", tono: "ok" };
}

/** "2.º de 5" */
export function textoPosicion(c: Pick<ComparacionOferta, "posicion" | "total">): string {
  return `${c.posicion}.º de ${c.total}`;
}

const PCT = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 1 });

/**
 * KAN-213: aviso cuando el precio por unidad supera al mas barato por mas del
 * umbral. La oferta se sigue mostrando en el comparador.
 */
export function textoAlertaPrecio(c: Pick<ComparacionOferta, "alerta" | "diferenciaPorUnidad">): string | null {
  if (!c.alerta) return null;
  return `Supera al más barato por ${formatearClp(c.diferenciaPorUnidad)} por unidad (${PCT.format(c.alerta.diferenciaPct)} %), sobre el umbral de ${formatearClp(c.alerta.umbral)}. Tu oferta se sigue mostrando, pero puede quedar atrás.`;
}

/** "eres el más bajo", "eres el único" o "+$400 por unidad sobre el más bajo" (se compara por unidad, KAN-212). */
export function textoDiferencia(c: Pick<ComparacionOferta, "total" | "diferenciaPorUnidad" | "posicion">): string {
  if (c.total === 1) return "eres el único que lo publica";
  if (c.diferenciaPorUnidad === 0) return c.posicion === 1 ? "eres el más bajo" : "empatas con el más bajo";
  return `+${formatearClp(c.diferenciaPorUnidad)} por unidad sobre el más bajo`;
}

/** "Precio $12.990 → $12.490 · Cajas 40 → 34" */
export function textoCambio(c: CambioOferta): string {
  const partes: string[] = [];
  if (c.precioAnterior === null && c.cajasAnteriores === null) {
    partes.push(`Alta a ${c.precioNuevo !== null ? formatearClp(c.precioNuevo) : "—"}${c.cajasNuevas !== null ? `, ${c.cajasNuevas} cajas` : ""}`);
  } else {
    if (c.precioNuevo !== c.precioAnterior) partes.push(`Precio ${formatearClp(c.precioAnterior ?? 0)} → ${formatearClp(c.precioNuevo ?? 0)}`);
    if (c.cajasNuevas !== c.cajasAnteriores) partes.push(`Cajas ${c.cajasAnteriores ?? "—"} → ${c.cajasNuevas ?? "—"}`);
  }
  return partes.join(" · ") || "Sin cambios de precio ni stock";
}

const ERRORES: Record<string, string> = {
  PRECIO_SOBRE_TOPE: "Ese precio supera el tope de publicación de la ficha.",
  PROVEEDOR_NO_ACTIVO: "Tu empresa todavía no está aprobada para publicar.",
  OFERTA_NO_ELIMINABLE: "Solo se borran borradores sin ventas; una oferta publicada se pausa."
};

// /proveedor/productos (KAN-103): las ofertas del proveedor en una tabla
// (producto, formato, precio, unitario, cajas, unidades, despacho, minimo,
// estado), con filtros. Editar precio y stock (con motivo), pausar y
// reactivar, publicar un borrador o borrarlo. Cada cambio de precio o stock
// queda en oferta_precio_historial (lo hace el backend en la misma
// transaccion) y se ve en "Historial" de la oferta. "Importar desde Excel"
// (KAN-227) y "Cargar lista con IA" (KAN-236) crean o actualizan ofertas en
// masa y al aplicar recargan la tabla.
@Component({
  selector: "app-mis-productos",
  standalone: true,
  imports: [CargandoComponent, FormsModule, RouterLink, ImportarOfertasComponent, CargarListaIAComponent],
  templateUrl: "./productos.component.html",
  styleUrl: "./productos.component.css"
})
export class MisProductosComponent {
  private readonly servicio = inject(OfertasProveedorService);

  readonly ofertas = signal<OfertaProveedor[]>([]);
  /** Como se compara cada oferta publicada (KAN-104). */
  readonly comparacion = signal<ComparacionOferta[] | null>(null);
  readonly estado = signal<"cargando" | "ok" | "error">("cargando");
  readonly filtro = signal<EstadoOferta | null>(null);
  readonly q = signal("");
  /** 2026-12-12: stock (bajo, sin, con) y entrega; con estado y busqueda viven en la URL. */
  readonly stock = signal<FiltroStock | null>(null);
  readonly entrega = signal<OfertaProveedor["modalidadEntrega"] | null>(null);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  // Edicion (una oferta a la vez).
  readonly editando = signal<number | null>(null);
  /** Precio de la caja y unidades que trae (KAN-212). */
  readonly precio = signal<number | null>(null);
  readonly porCaja = signal<number | null>(null);
  readonly cajas = signal<number | null>(null);
  readonly motivo = signal("");
  readonly historial = signal<CambioOferta[] | null>(null);
  readonly guardando = signal<number | null>(null);
  readonly error = signal<{ ofertaId: number; texto: string } | null>(null);
  readonly aviso = signal<string | null>(null);
  /** Panel "Importar desde Excel" abierto (KAN-227). */
  readonly importando = signal(false);
  /** Panel "Cargar lista con IA" abierto (KAN-236). */
  readonly cargandoIA = signal(false);

  readonly clp = formatearClp;
  readonly entero = formatearEntero;
  readonly plazo = plazo;
  readonly stockBajo = STOCK_BAJO;
  readonly estadoVisible = estadoVisible;
  readonly textoCambio = textoCambio;
  readonly textoPosicion = textoPosicion;
  readonly textoDiferencia = textoDiferencia;
  readonly textoAlertaPrecio = textoAlertaPrecio;
  readonly fecha = (iso: string) => FECHA.format(new Date(iso));

  readonly filtros: Array<{ estado: EstadoOferta | null; etiqueta: string }> = [
    { estado: null, etiqueta: "Todas" },
    { estado: "publicada", etiqueta: "Publicadas" },
    { estado: "pausada", etiqueta: "Pausadas" },
    { estado: "borrador", etiqueta: "Borradores" }
  ];

  readonly visibles = computed(() => {
    const f = this.filtro();
    const q = normalizar(this.q());
    const stock = this.stock();
    const entrega = this.entrega();
    return this.ofertas()
      .filter((o) => !f || o.estado === f)
      .filter((o) => cumpleStock(o, stock))
      .filter((o) => !entrega || o.modalidadEntrega === entrega || (entrega !== "ambos" && o.modalidadEntrega === "ambos"))
      .filter((o) => !q || normalizar(o.producto.nombre).includes(q) || normalizar(o.producto.sku).includes(q))
      .sort((a, b) => a.producto.nombre.localeCompare(b.producto.nombre, "es"));
  });
  /** Total que informa la API; si no se alcanzo a cargar todo, se avisa "N de M". */
  readonly totalServidor = signal(0);
  readonly incompleto = computed(() => this.ofertas().length < this.totalServidor());
  readonly conteo = computed(() => {
    const t = { publicada: 0, pausada: 0, borrador: 0 };
    for (const o of this.ofertas()) t[o.estado]++;
    return t;
  });

  readonly filtrosExtra = computed(() => (this.q().trim() ? 1 : 0) + (this.stock() ? 1 : 0) + (this.entrega() ? 1 : 0));

  constructor() {
    // Filtros <-> URL (2026-12-12): la URL manda al entrar o con Atras/Adelante; cada cambio se escribe.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const v = leerFiltros(params, ["estado", "q", "stock", "entrega"] as const);
      this.filtro.set(v.estado && (ESTADOS_OFERTA as string[]).includes(v.estado) ? (v.estado as EstadoOferta) : null);
      this.q.set(v.q ?? "");
      this.stock.set(v.stock && (FILTROS_STOCK as string[]).includes(v.stock) ? (v.stock as FiltroStock) : null);
      this.entrega.set(v.entrega === "despacho" || v.entrega === "retiro" || v.entrega === "ambos" ? v.entrega : null);
    });
    effect(() => {
      const valores = { estado: this.filtro(), q: this.q(), stock: this.stock(), entrega: this.entrega() };
      untracked(() => void escribirFiltros(this.router, this.route, valores));
    });
    void this.cargar();
  }

  limpiarFiltros(): void {
    this.q.set("");
    this.stock.set(null);
    this.entrega.set(null);
  }

  async cargar(): Promise<void> {
    this.estado.set("cargando");
    try {
      // KAN-250: todas las paginas; los filtros y contadores son del lado del cliente.
      const r = await this.servicio.listarTodas();
      this.ofertas.set(r.items);
      this.totalServidor.set(r.total);
      this.estado.set("ok");
      void this.compararPrecios();
    } catch {
      this.estado.set("error");
    }
  }

  async compararPrecios(): Promise<void> {
    try {
      this.comparacion.set(await this.servicio.comparacion());
    } catch {
      this.comparacion.set([]);
    }
  }

  /** "$12.490 c/u · $2.498/L": el precio de la caja dividido por sus unidades (y por el contenido). */
  unitario(o: OfertaProveedor): string {
    const porUnidad = precioPorUnidad(o.precioUnitario, o.unidadesPorCaja);
    const c = o.producto.contenido;
    const medida = c ? ` · ${formatearClp(Math.round(o.precioUnitario / unidadesDeCaja(o.unidadesPorCaja) / c))}/${o.producto.unidad === "unidad" ? "u" : o.producto.unidad}` : "";
    return `${formatearClp(porUnidad)} c/u${medida}`;
  }

  /** "4 un." por caja. */
  porCajaTexto(o: OfertaProveedor): string {
    return `${unidadesDeCaja(o.unidadesPorCaja)} un.`;
  }

  minimo(o: OfertaProveedor): string {
    return o.minimoCompra ? textoCajas(o.minimoCompra) : "—";
  }

  /** Precio por unidad de lo que se esta editando. */
  precioUnidadEditado(): string {
    const p = this.precio();
    return p ? `${formatearClp(precioPorUnidad(p, this.porCaja()))} c/u` : "—";
  }

  unidades(o: OfertaProveedor): string {
    if (o.cajasDisponibles === null) return "—";
    return `${formatearEntero(o.cajasDisponibles * (o.unidadesPorCaja ?? 1))} un.`;
  }

  despacho(o: OfertaProveedor): string {
    return `${plazo(o.plazoHoras)} · ${MODALIDAD[o.modalidadEntrega]}`;
  }

  /** Tope por unidad de la ficha. */
  tope(o: OfertaProveedor): number | null {
    return precioMaximo(o.producto);
  }

  /** El tope llevado a la caja que se esta editando. */
  topeCaja(o: OfertaProveedor): number | null {
    const t = this.tope(o);
    return t === null ? null : t * unidadesDeCaja(this.porCaja());
  }

  async editar(o: OfertaProveedor): Promise<void> {
    if (this.editando() === o.id) return this.cerrar();
    this.editando.set(o.id);
    this.precio.set(o.precioUnitario);
    this.porCaja.set(o.unidadesPorCaja);
    this.cajas.set(o.cajasDisponibles);
    this.motivo.set("");
    this.error.set(null);
    this.historial.set(null);
    try {
      const h = await this.servicio.historial(o.id);
      if (this.editando() === o.id) this.historial.set(h);
    } catch {
      if (this.editando() === o.id) this.historial.set([]);
    }
  }

  cerrar(): void {
    this.editando.set(null);
    this.historial.set(null);
    this.error.set(null);
  }

  /** Se publica (o queda publicada) con el precio por unidad sobre el tope: el backend lo rechazaria. */
  sobreTope(o: OfertaProveedor): boolean {
    const t = this.tope(o);
    return t !== null && (this.precio() ?? 0) / unidadesDeCaja(this.porCaja()) > t && o.estado === "publicada";
  }

  async guardar(o: OfertaProveedor): Promise<void> {
    const cambios: CambiosOferta = {};
    if (this.precio() !== null && this.precio() !== o.precioUnitario) cambios.precioUnitario = this.precio()!;
    if (this.porCaja() && this.porCaja() !== o.unidadesPorCaja) cambios.unidadesPorCaja = this.porCaja()!;
    if (this.cajas() !== null && this.cajas() !== o.cajasDisponibles) cambios.cajasDisponibles = this.cajas()!;
    if (!Object.keys(cambios).length) return this.cerrar();
    if (this.motivo().trim()) cambios.motivo = this.motivo().trim();
    await this.aplicar(o, cambios, "Guardado. El cambio quedó en el historial de la oferta.");
  }

  pausar(o: OfertaProveedor): Promise<void> {
    return this.aplicar(o, { estado: "pausada" }, `${o.producto.nombre} quedó pausada: ya no se muestra a los compradores.`);
  }

  reactivar(o: OfertaProveedor): Promise<void> {
    return this.aplicar(o, { estado: "publicada" }, `${o.producto.nombre} está publicada otra vez.`);
  }

  publicar(o: OfertaProveedor): Promise<void> {
    return this.aplicar(o, { estado: "publicada" }, `${o.producto.nombre} está publicada.`);
  }

  async eliminar(o: OfertaProveedor): Promise<void> {
    if (this.guardando() !== null) return;
    this.guardando.set(o.id);
    this.error.set(null);
    try {
      await this.servicio.eliminar(o.id);
      this.ofertas.update((l) => l.filter((x) => x.id !== o.id));
      this.aviso.set(`Borraste el borrador de ${o.producto.nombre}.`);
      this.cerrar();
    } catch (err) {
      this.error.set({ ofertaId: o.id, texto: this.mensaje(err) });
    } finally {
      this.guardando.set(null);
    }
  }

  private async aplicar(o: OfertaProveedor, cambios: CambiosOferta, ok: string): Promise<void> {
    if (this.guardando() !== null) return;
    this.guardando.set(o.id);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const r = await this.servicio.actualizar(o.id, cambios);
      this.ofertas.update((l) => l.map((x) => (x.id === o.id ? { ...x, ...r.oferta, producto: x.producto } : x)));
      this.aviso.set(r.revisionPrecio ? `${ok} El precio por unidad supera el tope: el equipo de Cotizapp lo revisará.` : ok);
      // Un cambio de precio, de unidades por caja o de estado mueve la posicion frente a los demas.
      if (cambios.precioUnitario !== undefined || cambios.unidadesPorCaja !== undefined || cambios.estado !== undefined) void this.compararPrecios();
      if (this.editando() === o.id) {
        if (cambios.precioUnitario !== undefined || cambios.cajasDisponibles !== undefined) {
          this.historial.set(await this.servicio.historial(o.id).catch(() => this.historial()));
          this.motivo.set("");
        }
      }
    } catch (err) {
      this.error.set({ ofertaId: o.id, texto: this.mensaje(err) });
    } finally {
      this.guardando.set(null);
    }
  }

  private mensaje(err: unknown): string {
    const code = err instanceof HttpErrorResponse ? (err.error as { error?: { code?: string } } | null)?.error?.code : undefined;
    return (code && ERRORES[code]) ?? "No pudimos guardar el cambio. Inténtalo de nuevo.";
  }
}
