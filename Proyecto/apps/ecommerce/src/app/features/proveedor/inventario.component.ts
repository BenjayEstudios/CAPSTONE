import { HttpErrorResponse } from "@angular/common/http";
import { AfterViewInit, Component, computed, ElementRef, HostListener, inject, signal, viewChild } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { ActivatedRoute, Router } from "@angular/router";
import { map } from "rxjs";
import {
  InventarioService,
  MovimientoInventario,
  StockInventario,
  TipoMovimiento,
  TipoMovimientoManual
} from "../../core/proveedor/inventario.service";
import { CargandoComponent } from "../../shared/cargando/cargando.component";
import { OfertaProveedor, OfertasProveedorService } from "../../core/proveedor/ofertas-proveedor.service";
import { escribirFiltros, filtrosActivos, leerFiltros, normalizar } from "../../shared/filtros/filtros-url";

/** Filtros del inventario en la URL (2026-12-12): busqueda y cupo para el stock, tipo para los movimientos. */
export const CLAVES_FILTRO_INVENTARIO = ["q", "cupo", "tipo"] as const;
export type FiltroCupo = "igualado" | "sobre" | "bajo" | "sin_oferta" | "sin_cifra";

/** Categoria del cupo de una fila (la misma cuenta que estadoCupo). */
export function categoriaCupo(s: StockInventario): FiltroCupo {
  if (!s.oferta) return "sin_oferta";
  if (s.oferta.cajasDisponibles === null) return "sin_cifra";
  if (s.diferencia === null || s.diferencia === 0) return "igualado";
  return s.diferencia > 0 ? "sobre" : "bajo";
}

export function filtrarStock(lista: StockInventario[], f: { q: string | null; cupo: string | null }): StockInventario[] {
  const q = normalizar(f.q);
  return lista.filter(
    (s) =>
      (!f.cupo || categoriaCupo(s) === f.cupo) &&
      (!q || normalizar([s.producto.nombre, s.producto.sku, s.producto.ean, s.producto.formato].filter(Boolean).join(" ")).includes(q))
  );
}

export const ETIQUETA_TIPO: Record<TipoMovimiento, string> = {
  entrada: "Entrada",
  venta_local: "Venta en local",
  venta_cotizapp: "Venta Cotizapp",
  ajuste: "Ajuste (conteo)"
};
export const TIPOS_MANUALES: TipoMovimientoManual[] = ["entrada", "venta_local", "ajuste"];
/** Atajos de cantidad, en cajas. */
export const ATAJOS = [1, 2, 5, 10, 24];

const FECHA = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Santiago" });

const ERRORES: Record<string, string> = {
  STOCK_INSUFICIENTE: "No tienes tantas cajas en el inventario. Si el conteo real es otro, registra un ajuste.",
  CUPO_SOBRE_STOCK: "El cupo no puede superar tu stock libre (stock menos lo reservado por órdenes por pagar).",
  SIN_INVENTARIO: "Este producto no está en tu inventario: registra primero una entrada o un conteo.",
  OFERTA_NO_ENCONTRADA: "No tienes una oferta para este producto: créala en «Asignarme un producto».",
  PRODUCTO_NO_DISPONIBLE: "El producto está archivado en el catálogo maestro.",
  STOCK_FUERA_DE_RANGO: "La cantidad supera el máximo permitido.",
  VALIDACION: "Revisa la cantidad ingresada."
};

const codigoError = (err: unknown) =>
  err instanceof HttpErrorResponse ? (err.error as { error?: { code?: string } } | null)?.error?.code : undefined;

/** "+5" / "−3" / "0", para el historial. */
export function cantidadConSigno(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0";
}

/** Resultados de "Buscar por nombre" (KAN-251). */
export const MAX_RESULTADOS_NOMBRE = 8;

/**
 * La fila de inventario de un producto elegido por nombre (KAN-251) que
 * todavia no esta en el inventario: lo mismo que devuelve el lector para un
 * producto sin stock (cajas null), con el cupo de la oferta propia. La API
 * revalida el producto al registrar el movimiento.
 */
export function filaDesdeOferta(o: OfertaProveedor): StockInventario {
  return {
    producto: { id: o.producto.id, sku: o.producto.sku, ean: null, nombre: o.producto.nombre, marca: null, formato: o.producto.formato, unidad: o.producto.unidad, estado: "publicado" },
    cajas: null,
    reservadas: 0,
    cupoLibre: null,
    actualizadoEn: null,
    oferta: { id: o.id, estado: o.estado, cajasDisponibles: o.cajasDisponibles, unidadesPorCaja: o.unidadesPorCaja },
    diferencia: null
  };
}

/** Como se compara el cupo de la oferta con el stock libre. */
export function estadoCupo(s: StockInventario): { texto: string; tono: "aviso" | "ok" | "neutro" } {
  if (!s.oferta) return { texto: "Sin oferta", tono: "neutro" };
  if (s.oferta.cajasDisponibles === null) return { texto: "Cupo sin cifra", tono: "aviso" };
  if (s.diferencia === null || s.diferencia === 0) return { texto: "Igualado", tono: "ok" };
  return s.diferencia > 0
    ? { texto: `Cupo ${s.diferencia} sobre el stock`, tono: "aviso" }
    : { texto: `Cupo ${-s.diferencia} bajo el stock`, tono: "neutro" };
}

// /proveedor/inventario (KAN-230): inventario simple para el proveedor que no
// tiene sistema. Un lector de codigos USB o Bluetooth actua como teclado y
// manda el codigo + Enter: el campo de escaneo queda siempre enfocado (y
// cualquier digito tecleado fuera de un campo vuelve a el). Registra
// entradas, ventas del local y conteos, y permite igualar el cupo de la
// oferta al stock real. Plan Empresa en vista previa: sin cobro ni gating.
@Component({
  selector: "app-inventario-proveedor",
  standalone: true,
  imports: [CargandoComponent],
  templateUrl: "./inventario.component.html",
  styleUrl: "./inventario.component.css"
})
export class InventarioProveedorComponent implements AfterViewInit {
  private readonly servicio = inject(InventarioService);
  private readonly ofertas = inject(OfertasProveedorService);
  private readonly campoCodigo = viewChild<ElementRef<HTMLInputElement>>("campoCodigo");
  private readonly campoNombre = viewChild<ElementRef<HTMLInputElement>>("campoNombre");

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  /** Filtros de la URL (2026-12-12). */
  readonly f = toSignal(this.route.queryParamMap.pipe(map((p) => leerFiltros(p, CLAVES_FILTRO_INVENTARIO))), { requireSync: true });
  readonly activos = computed(() => filtrosActivos(this.f()));
  readonly stockVisible = computed(() => filtrarStock(this.stock(), this.f()));
  readonly movimientosVisibles = computed(() => {
    const t = this.f().tipo;
    return t ? this.movimientos().filter((m) => m.tipo === t) : this.movimientos();
  });
  readonly opcionesCupo: Array<{ valor: FiltroCupo; texto: string }> = [
    { valor: "sobre", texto: "Cupo sobre el stock" },
    { valor: "bajo", texto: "Cupo bajo el stock" },
    { valor: "igualado", texto: "Igualado" },
    { valor: "sin_cifra", texto: "Cupo sin cifra" },
    { valor: "sin_oferta", texto: "Sin oferta" }
  ];
  readonly todosLosTipos = Object.keys(ETIQUETA_TIPO) as TipoMovimiento[];

  cambiarFiltro(clave: (typeof CLAVES_FILTRO_INVENTARIO)[number], valor: string): void {
    void escribirFiltros(this.router, this.route, { [clave]: valor });
  }

  limpiarFiltros(): void {
    void escribirFiltros(this.router, this.route, { q: null, cupo: null, tipo: null });
  }

  readonly tipos = TIPOS_MANUALES;
  readonly atajos = ATAJOS;
  readonly etiqueta = ETIQUETA_TIPO;
  readonly signo = cantidadConSigno;
  readonly cupo = estadoCupo;
  readonly fecha = (iso: string) => FECHA.format(new Date(iso)).replace(".", "");

  readonly codigo = signal("");
  readonly buscando = signal(false);
  /** Producto leido, listo para registrar un movimiento. */
  readonly actual = signal<StockInventario | null>(null);
  readonly noEncontrado = signal<string | null>(null);
  readonly tipo = signal<TipoMovimientoManual>("entrada");
  readonly cantidad = signal(1);
  readonly nota = signal("");
  readonly registrando = signal(false);
  readonly aviso = signal<{ tono: "ok" | "error"; texto: string } | null>(null);

  readonly stock = signal<StockInventario[]>([]);
  readonly movimientos = signal<MovimientoInventario[]>([]);
  readonly estado = signal<"cargando" | "ok" | "error">("cargando");
  /** Fila de la tabla con el editor de cupo abierto (productoId) y la cifra propuesta. */
  readonly editandoCupo = signal<number | null>(null);
  readonly cupoPropuesto = signal(0);
  readonly igualando = signal(false);

  /** "Buscar por nombre" (KAN-251): para productos sin EAN o si no hay lector. */
  readonly porNombre = signal(false);
  readonly consulta = signal("");
  readonly resultados = signal<OfertaProveedor[] | null>(null);
  readonly buscandoNombre = signal(false);
  readonly errorNombre = signal(false);

  constructor() {
    void this.cargar();
  }

  ngAfterViewInit(): void {
    this.enfocar();
  }

  enfocar(): void {
    this.campoCodigo()?.nativeElement.focus();
  }

  // El lector escribe donde este el foco: si no hay un campo enfocado, un
  // digito vuelve al campo de escaneo para no perder la lectura.
  @HostListener("document:keydown", ["$event"])
  alTeclear(e: KeyboardEvent): void {
    if (!/^\d$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
    const activo = document.activeElement as HTMLElement | null;
    if (activo && ["INPUT", "TEXTAREA", "SELECT"].includes(activo.tagName)) return;
    this.enfocar();
  }

  async cargar(): Promise<void> {
    try {
      const [s, m] = await Promise.all([this.servicio.listar(), this.servicio.movimientos()]);
      this.stock.set(s.items);
      this.movimientos.set(m.items);
      this.estado.set("ok");
    } catch {
      this.estado.set("error");
    }
  }

  async escanear(): Promise<void> {
    const codigo = this.codigo().trim();
    if (!codigo || this.buscando()) return;
    this.aviso.set(null);
    // El mismo producto otra vez: suma una caja (contar escaneando caja por caja).
    const a = this.actual();
    if (a && a.producto.ean && (a.producto.ean === codigo || a.producto.ean.replace(/^0/, "") === codigo.replace(/^0/, ""))) {
      this.cantidad.update((c) => c + 1);
      this.codigo.set("");
      return;
    }
    if (!/^\d{8,14}$/.test(codigo)) {
      this.actual.set(null);
      this.noEncontrado.set(null);
      this.aviso.set({ tono: "error", texto: "Ese código no parece un EAN: deben ser de 8 a 14 dígitos." });
      this.codigo.set("");
      return;
    }
    this.buscando.set(true);
    try {
      this.seleccionar(await this.servicio.porCodigo(codigo));
    } catch (err) {
      this.actual.set(null);
      if (err instanceof HttpErrorResponse && err.status === 404) this.noEncontrado.set(codigo);
      else this.aviso.set({ tono: "error", texto: "No pudimos buscar el código. Inténtalo de nuevo." });
    } finally {
      this.buscando.set(false);
      this.codigo.set("");
      this.enfocar();
    }
  }

  alternarBusqueda(): void {
    const abrir = !this.porNombre();
    this.porNombre.set(abrir);
    this.resultados.set(null);
    this.errorNombre.set(false);
    if (abrir) setTimeout(() => this.campoNombre()?.nativeElement.focus());
    else this.enfocar();
  }

  /** Busca en las ofertas propias por nombre o SKU (GET /ofertas?q=). */
  async buscarPorNombre(): Promise<void> {
    const q = this.consulta().trim();
    if (!q || this.buscandoNombre()) return;
    // Si el lector escribio en este campo, es un codigo: va al escaneo de siempre.
    if (/^\d{8,14}$/.test(q)) {
      this.cerrarBusqueda();
      this.codigo.set(q);
      await this.escanear();
      return;
    }
    this.buscandoNombre.set(true);
    this.errorNombre.set(false);
    try {
      const r = await this.ofertas.listar({ q, pagina: 1, tamano: MAX_RESULTADOS_NOMBRE });
      this.resultados.set(r.items);
    } catch {
      this.resultados.set(null);
      this.errorNombre.set(true);
    } finally {
      this.buscandoNombre.set(false);
    }
  }

  /** Carga el producto elegido como si se hubiera escaneado. */
  elegirOferta(o: OfertaProveedor): void {
    this.aviso.set(null);
    const fila = this.stock().find((s) => s.producto.id === o.producto.id) ?? filaDesdeOferta(o);
    this.cerrarBusqueda();
    this.seleccionar(fila);
  }

  private cerrarBusqueda(): void {
    this.porNombre.set(false);
    this.consulta.set("");
    this.resultados.set(null);
    this.errorNombre.set(false);
  }

  /** Deja un producto listo para registrar (desde el lector, la tabla o la busqueda por nombre). */
  seleccionar(s: StockInventario): void {
    this.noEncontrado.set(null);
    this.actual.set(s);
    this.cantidad.set(1);
    this.nota.set("");
    if (this.tipo() === "ajuste") this.cantidad.set(s.cajas ?? 0);
    this.enfocar();
  }

  elegirTipo(t: TipoMovimientoManual): void {
    this.tipo.set(t);
    // En un ajuste la cantidad es lo contado: parte desde el stock actual.
    if (t === "ajuste") this.cantidad.set(this.actual()?.cajas ?? 0);
    else if (this.cantidad() < 1) this.cantidad.set(1);
  }

  fijarCantidad(valor: string | number): void {
    const n = Math.floor(Number(valor));
    this.cantidad.set(Number.isFinite(n) && n >= 0 ? n : 0);
  }

  cancelar(): void {
    this.actual.set(null);
    this.enfocar();
  }

  /** Lo que quedaria en bodega, para confirmar antes de registrar. */
  stockResultante(): number | null {
    const a = this.actual();
    if (!a) return null;
    const antes = a.cajas ?? 0;
    const c = this.cantidad();
    return this.tipo() === "entrada" ? antes + c : this.tipo() === "venta_local" ? antes - c : c;
  }

  puedeRegistrar(): boolean {
    const r = this.stockResultante();
    const minimo = this.tipo() === "ajuste" ? 0 : 1;
    return !!this.actual() && !this.registrando() && this.cantidad() >= minimo && r !== null && r >= 0;
  }

  async registrar(): Promise<void> {
    const a = this.actual();
    if (!a || !this.puedeRegistrar()) return;
    this.registrando.set(true);
    this.aviso.set(null);
    try {
      const nota = this.nota().trim();
      const r = await this.servicio.registrar({ productoId: a.producto.id, tipo: this.tipo(), cantidad: this.cantidad(), ...(nota ? { nota } : {}) });
      this.aviso.set({
        tono: "ok",
        texto: `${ETIQUETA_TIPO[r.movimiento.tipo]} de ${a.producto.nombre} registrada: ${cantidadConSigno(r.movimiento.cantidad)} cajas, quedan ${r.movimiento.cajasResultantes}.`
      });
      this.actual.set(null);
      this.reemplazarFila(r.stock);
      this.movimientos.update((l) => [r.movimiento, ...l].slice(0, 30));
    } catch (err) {
      const code = codigoError(err);
      this.aviso.set({ tono: "error", texto: (code && ERRORES[code]) ?? "No pudimos registrar el movimiento. Inténtalo de nuevo." });
    } finally {
      this.registrando.set(false);
      this.enfocar();
    }
  }

  private reemplazarFila(s: StockInventario): void {
    this.stock.update((l) => {
      const resto = l.filter((x) => x.producto.id !== s.producto.id);
      return [...resto, s].sort((x, y) => x.producto.nombre.localeCompare(y.producto.nombre, "es"));
    });
  }

  abrirCupo(s: StockInventario): void {
    this.editandoCupo.set(s.producto.id);
    this.cupoPropuesto.set(s.cupoLibre ?? 0);
  }

  fijarCupoPropuesto(valor: string | number): void {
    const n = Math.floor(Number(valor));
    this.cupoPropuesto.set(Number.isFinite(n) && n >= 0 ? n : 0);
  }

  async igualarCupo(s: StockInventario): Promise<void> {
    if (this.igualando()) return;
    this.igualando.set(true);
    this.aviso.set(null);
    try {
      const cajas = this.cupoPropuesto();
      const r = await this.servicio.igualarCupo(s.producto.id, cajas === s.cupoLibre ? undefined : cajas);
      this.reemplazarFila(r.stock);
      this.editandoCupo.set(null);
      this.aviso.set({ tono: "ok", texto: `Cupo de ${s.producto.nombre} en Cotizapp: ${r.stock.oferta?.cajasDisponibles ?? cajas} cajas.` });
    } catch (err) {
      const code = codigoError(err);
      this.aviso.set({ tono: "error", texto: (code && ERRORES[code]) ?? "No pudimos igualar el cupo. Inténtalo de nuevo." });
    } finally {
      this.igualando.set(false);
      this.enfocar();
    }
  }
}
