import { HttpErrorResponse } from "@angular/common/http";
import { Component, computed, DestroyRef, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { AvisosVentasService } from "../../core/proveedor/avisos-ventas.service";
import { EstadoEnvio, FiltrosVentas, PaginaVentas, VentaProveedor, VentasProveedorService } from "../../core/proveedor/ventas-proveedor.service";
import { formatearClp, formatearEntero } from "../../shared/formato";
import { CargandoComponent } from "../../shared/cargando/cargando.component";
import { escribirFiltros, filtrosActivos, leerFiltros } from "../../shared/filtros/filtros-url";

const TAMANO = 50;
const FECHA = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short" });

export const ESTADOS_ENVIO: Record<EstadoEnvio, { texto: string; filtro: string; tono: "accion" | "curso" | "ok" | "neutro" }> = {
  por_despachar: { texto: "Por despachar", filtro: "Por despachar", tono: "accion" },
  en_preparacion: { texto: "En preparación", filtro: "En preparación", tono: "curso" },
  listo_retiro: { texto: "Listo para retiro", filtro: "Listos para retiro", tono: "curso" },
  despachado: { texto: "Despachado", filtro: "Despachados", tono: "curso" },
  entregado: { texto: "Entregado", filtro: "Entregados", tono: "ok" },
  cancelado: { texto: "Cancelado", filtro: "Cancelados", tono: "neutro" }
};

/** Texto del boton que lleva el envio a `siguiente`. */
export function textoAccion(siguiente: EstadoEnvio): string {
  switch (siguiente) {
    case "en_preparacion":
      return "Preparar";
    case "despachado":
      return "Marcar despachado";
    case "listo_retiro":
      return "Marcar listo para retiro";
    case "entregado":
      return "Marcar entregado";
    default:
      return ESTADOS_ENVIO[siguiente].texto;
  }
}

export const ERRORES_ESTADO: Record<string, string> = {
  TRANSICION_INVALIDA: "Ese envío ya cambió de estado. Actualizamos la lista.",
  ORDEN_REEMBOLSADA: "La orden fue reembolsada: el envío ya no se mueve.",
  ORDEN_NO_PAGADA: "La orden todavía no está pagada.",
  ENVIO_NO_ENCONTRADO: "No encontramos ese envío."
};

/**
 * Aviso despues de avanzar un envio. Al despachar por courier suma el codigo
 * de seguimiento que devolvio la API (envioCourier, KAN-215), igual que la app
 * del distribuidor.
 */
export function avisoAvance(v: Pick<VentaProveedor, "folio" | "cliente">, estadoTexto: string, codigoSeguimiento: string | null): string {
  const base = `${v.folio} · ${v.cliente}: ${estadoTexto.toLowerCase()}`;
  return codigoSeguimiento ? `${base}. Código de seguimiento del courier: ${codigoSeguimiento}.` : `${base}.`;
}

/** Parametros de la URL de /proveedor/ventas (2026-12-12). */
export const CLAVES_FILTRO_VENTAS = ["estado", "desde", "hasta", "cliente", "comuna", "folio", "q"] as const;
const ESTADOS_VALIDOS = Object.keys(ESTADOS_ENVIO) as EstadoEnvio[];
const ESPERA_TEXTO_MS = 400;

/** Filtros de la URL, validados: un estado desconocido o un cliente no numerico se ignoran. */
export function filtrosDesdeUrl(v: Record<(typeof CLAVES_FILTRO_VENTAS)[number], string | null>): FiltrosVentas {
  const fecha = (x: string | null) => (x && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : null);
  const cliente = v.cliente && /^\d+$/.test(v.cliente) ? Number(v.cliente) : null;
  return {
    estado: v.estado && (ESTADOS_VALIDOS as string[]).includes(v.estado) ? (v.estado as EstadoEnvio) : null,
    desde: fecha(v.desde),
    hasta: fecha(v.hasta),
    cliente,
    comuna: v.comuna,
    folio: v.folio,
    q: v.q
  };
}

// /proveedor/ventas (KAN-105): los envios del proveedor, uno por orden, con
// folio, cliente, comuna, fecha, lineas, cajas, monto y estado. Filtros por
// estado con su conteo y un boton por fila para avanzar el envio: preparar,
// despachar (o dejar listo para retiro) y entregar. El proveedor solo ve su
// tramo: sus lineas y su monto, nunca el total de la orden.
// 2026-12-12: fila de filtros (busqueda, folio, cliente, comuna y fechas) en
// la URL, y cada fila abre el detalle completo en /proveedor/ventas/:envioId
// (antes, KAN-245, se desplegaba bajo la fila).
@Component({
  selector: "app-ventas-proveedor",
  standalone: true,
  imports: [CargandoComponent, RouterLink],
  templateUrl: "./ventas.component.html",
  styleUrl: "./ventas.component.css"
})
export class VentasProveedorComponent {
  private readonly servicio = inject(VentasProveedorService);
  private readonly avisos = inject(AvisosVentasService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly ventas = signal<VentaProveedor[]>([]);
  readonly conteo = signal<Partial<Record<EstadoEnvio, number>>>({});
  readonly facetas = signal<NonNullable<PaginaVentas["facetas"]>>({ clientes: [], comunas: [] });
  readonly total = signal(0);
  readonly pagina = signal(1);
  /** Filtros vigentes (los de la URL). */
  readonly f = signal<FiltrosVentas>({});
  readonly filtro = computed(() => this.f().estado ?? null);
  readonly estado = signal<"cargando" | "ok" | "error">("cargando");
  readonly cargandoMas = signal(false);
  readonly moviendo = signal<number | null>(null);
  readonly error = signal<{ envioId: number; texto: string } | null>(null);
  readonly aviso = signal<string | null>(null);

  readonly clp = formatearClp;
  readonly entero = formatearEntero;
  readonly estados = ESTADOS_ENVIO;
  readonly textoAccion = textoAccion;
  readonly fecha = (iso: string) => FECHA.format(new Date(iso)).replace(".", "");

  /** Filtros de la fila (sin el estado, que va en los chips). */
  readonly otrosFiltros = computed(() => {
    const f = this.f();
    return filtrosActivos({ desde: f.desde, hasta: f.hasta, cliente: f.cliente, comuna: f.comuna, folio: f.folio, q: f.q });
  });
  readonly filtros = computed(() => {
    const c = this.conteo();
    const todas = Object.values(c).reduce((t, n) => t + (n ?? 0), 0);
    const lista: Array<{ estado: EstadoEnvio | null; etiqueta: string; n: number }> = [{ estado: null, etiqueta: "Todas", n: todas }];
    for (const e of Object.keys(ESTADOS_ENVIO) as EstadoEnvio[]) {
      // Los estados sin envios no se muestran, salvo el que esta elegido.
      if ((c[e] ?? 0) > 0 || this.filtro() === e) lista.push({ estado: e, etiqueta: ESTADOS_ENVIO[e].filtro, n: c[e] ?? 0 });
    }
    return lista;
  });
  readonly resumen = computed(() => {
    const c = this.conteo();
    const todas = Object.values(c).reduce((t, n) => t + (n ?? 0), 0);
    const pendientes = c.por_despachar ?? 0;
    return `${todas} ${todas === 1 ? "orden" : "órdenes"}${pendientes ? ` · ${pendientes} por despachar` : ""}`;
  });
  readonly hayMas = computed(() => this.ventas().length < this.total());

  private esperaTexto: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.f.set(filtrosDesdeUrl(leerFiltros(params, CLAVES_FILTRO_VENTAS)));
      this.aviso.set(null);
      void this.cargar();
    });
    inject(DestroyRef).onDestroy(() => {
      if (this.esperaTexto) clearTimeout(this.esperaTexto);
    });
  }

  filtrar(estado: EstadoEnvio | null): void {
    if (this.filtro() === estado) return;
    void escribirFiltros(this.router, this.route, { estado });
  }

  /** Cambia un filtro de la fila; los de texto esperan a que deje de escribir. */
  cambiar(clave: Exclude<(typeof CLAVES_FILTRO_VENTAS)[number], "estado">, valor: string): void {
    if (this.esperaTexto) clearTimeout(this.esperaTexto);
    const aplicar = () => void escribirFiltros(this.router, this.route, { [clave]: valor });
    if (clave === "q" || clave === "folio") this.esperaTexto = setTimeout(aplicar, ESPERA_TEXTO_MS);
    else aplicar();
  }

  limpiar(): void {
    if (this.esperaTexto) clearTimeout(this.esperaTexto);
    void escribirFiltros(this.router, this.route, { desde: null, hasta: null, cliente: null, comuna: null, folio: null, q: null });
  }

  /** Clic en la fila (fuera de sus botones): abre el detalle. */
  abrir(v: VentaProveedor, evento?: Event): void {
    const destino = evento?.target as HTMLElement | null;
    if (destino?.closest("a, button")) return;
    void this.router.navigate(["/proveedor/ventas", v.envioId]);
  }

  async cargar(): Promise<void> {
    this.estado.set("cargando");
    this.error.set(null);
    try {
      const r = await this.servicio.listar({ ...this.f(), pagina: 1, tamano: TAMANO });
      this.ventas.set(r.items);
      this.conteo.set(r.conteo);
      if (r.facetas) this.facetas.set(r.facetas);
      this.total.set(r.total);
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
      const r = await this.servicio.listar({ ...this.f(), pagina: this.pagina() + 1, tamano: TAMANO });
      const vistos = new Set(this.ventas().map((v) => v.envioId));
      this.ventas.update((l) => [...l, ...r.items.filter((v) => !vistos.has(v.envioId))]);
      this.total.set(r.total);
      this.pagina.update((p) => p + 1);
    } catch {
      this.aviso.set("No pudimos cargar más órdenes. Inténtalo de nuevo.");
    } finally {
      this.cargandoMas.set(false);
    }
  }

  async avanzar(v: VentaProveedor): Promise<void> {
    if (!v.siguiente || this.moviendo() !== null) return;
    const destino = v.siguiente;
    this.moviendo.set(v.envioId);
    this.error.set(null);
    this.aviso.set(null);
    try {
      const r = await this.servicio.cambiarEstado(v.envioId, destino);
      this.aviso.set(avisoAvance(v, ESTADOS_ENVIO[destino].texto, r.envioCourier?.codigoSeguimiento ?? null));
      void this.avisos.refrescar();
      await this.recargarSinParpadeo();
    } catch (err) {
      const code = err instanceof HttpErrorResponse ? (err.error as { error?: { code?: string } } | null)?.error?.code : undefined;
      this.error.set({ envioId: v.envioId, texto: (code && ERRORES_ESTADO[code]) ?? "No pudimos cambiar el estado. Inténtalo de nuevo." });
      if (code === "TRANSICION_INVALIDA") await this.recargarSinParpadeo(v.envioId);
    } finally {
      this.moviendo.set(null);
    }
  }

  /** Vuelve a pedir lo que ya se ve (estado y conteos cambiaron) sin pasar por "cargando". */
  private async recargarSinParpadeo(mantenerError?: number): Promise<void> {
    try {
      const r = await this.servicio.listar({ ...this.f(), pagina: 1, tamano: Math.min(100, TAMANO * this.pagina()) });
      this.ventas.set(r.items);
      this.conteo.set(r.conteo);
      this.total.set(r.total);
      if (mantenerError === undefined) this.error.set(null);
    } catch {
      // La lista queda como estaba; el aviso o el error ya dicen que paso.
    }
  }
}
