import { Component, computed, effect, inject, signal, untracked } from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { BusquedasSinResultadoProveedor, DemandaProveedor, PanelProveedorService } from "../../core/proveedor/panel-proveedor.service";
import { formatearEntero } from "../../shared/formato";
import { RELOJ } from "../../core/reloj";
import { diaChile } from "../../shared/hora-chile";
import { CargandoComponent } from "../../shared/cargando/cargando.component";
import { escribirFiltros, leerFiltros, normalizar } from "../../shared/filtros/filtros-url";

const DIA_MS = 86_400_000;
const CORTA = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", timeZone: "UTC" });

/** Primer dia (yyyy-mm-dd) de una ventana de `dias` que termina hoy; `hoy` = diaChile(ahora). */
export function desdeHace(dias: number, hoy: Date): string {
  return new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate()) - (dias - 1) * DIA_MS).toISOString().slice(0, 10);
}

/** 27.7 -> "27,7 %"; null -> "—". */
export function textoPorcentaje(v: number | null): string {
  return v === null ? "—" : `${v.toLocaleString("es-CL", { maximumFractionDigits: 1 })} %`;
}

/** "Ñuñoa, Providencia y 2 comunas más". */
export function textoComunas(comunas: string[], otras: number): string {
  if (!comunas.length) return "";
  const lista = comunas.length > 1 && !otras ? `${comunas.slice(0, -1).join(", ")} y ${comunas.at(-1)}` : comunas.join(", ");
  return otras ? `${lista} y ${otras} ${otras === 1 ? "comuna" : "comunas"} más` : lista;
}

/** Ancho de una barra (0-100 %), relativo a `maximo`. */
export function anchoBarra(valor: number, maximo: number): string {
  return `${maximo > 0 ? Math.min(100, Math.round((valor / maximo) * 100)) : 0}%`;
}

// /proveedor/demanda (KAN-107): que miran los clientes, donde estan y cuanto
// stock queda. Tres bloques como en el mockup: mas vistos y clickeados (con
// conversion y cajas vendidas), productos restantes (stock sobre el del
// inicio del mes) y clientes potenciales por comuna (vieron y le compraron a
// otro proveedor), marcando si el proveedor despacha ahi. Ultimos 30 dias,
// con la opcion de mirar 90. 2026-12-12: el periodo, la busqueda de producto
// y el filtro de cobertura viven en la URL (?dias=&q=&cobertura=).
@Component({
  selector: "app-demanda-proveedor",
  standalone: true,
  imports: [CargandoComponent],
  templateUrl: "./demanda.component.html",
  styleUrl: "./demanda.component.css"
})
export class DemandaProveedorComponent {
  private readonly panel = inject(PanelProveedorService);
  private readonly hoy = inject(RELOJ);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  /** Filtro por nombre de producto (tablas de la izquierda) y por cobertura (clientes potenciales). */
  readonly q = signal("");
  readonly cobertura = signal<"cubre" | "sin" | null>(null);

  readonly ventanas = [30, 90];
  readonly dias = signal(30);
  readonly datos = signal<DemandaProveedor | null>(null);
  readonly estado = signal<"cargando" | "ok" | "error">("cargando");
  /** KAN-241: se carga aparte; si falla, el resto de la pantalla sigue. */
  readonly busquedas = signal<BusquedasSinResultadoProveedor | null>(null);
  readonly estadoBusquedas = signal<"cargando" | "ok" | "error">("cargando");
  readonly comunas = textoComunas;
  readonly maxBusquedas = computed(() => Math.max(0, ...(this.busquedas()?.terminos.map((t) => t.veces) ?? [])));

  readonly entero = formatearEntero;
  readonly porcentaje = textoPorcentaje;
  readonly ancho = anchoBarra;
  readonly corta = (iso: string) => CORTA.format(new Date(`${iso}T00:00:00Z`)).replace(".", "");

  readonly maxPotenciales = computed(() => Math.max(0, ...(this.datos()?.potenciales.map((p) => p.clientes) ?? [])));
  readonly productosVisibles = computed(() => {
    const q = normalizar(this.q());
    return (this.datos()?.productos ?? []).filter((p) => !q || normalizar(`${p.producto} ${p.formato ?? ""}`).includes(q));
  });
  readonly restantesVisibles = computed(() => {
    const q = normalizar(this.q());
    return (this.datos()?.restantes ?? []).filter((r) => !q || normalizar(r.producto).includes(q));
  });
  readonly potencialesVisibles = computed(() => {
    const c = this.cobertura();
    return (this.datos()?.potenciales ?? []).filter((g) => !c || (c === "cubre" ? g.cubre : !g.cubre));
  });
  readonly sinActividad = computed(() => {
    const d = this.datos();
    return !!d && d.productos.every((p) => p.vistas === 0 && p.clicks === 0 && p.cajasVendidas === 0);
  });

  constructor() {
    const v = leerFiltros(this.route.snapshot.queryParamMap, ["dias", "q", "cobertura"] as const);
    if (v.dias && this.ventanas.includes(Number(v.dias))) this.dias.set(Number(v.dias));
    this.q.set(v.q ?? "");
    this.cobertura.set(v.cobertura === "cubre" || v.cobertura === "sin" ? v.cobertura : null);
    effect(() => {
      const valores = { dias: this.dias() === 30 ? null : this.dias(), q: this.q(), cobertura: this.cobertura() };
      untracked(() => void escribirFiltros(this.router, this.route, valores));
    });
    void this.cargar();
  }

  elegir(dias: number): void {
    if (this.dias() === dias) return;
    this.dias.set(dias);
    void this.cargar();
  }

  limpiarFiltros(): void {
    this.q.set("");
    this.cobertura.set(null);
  }

  async cargar(): Promise<void> {
    const desde = desdeHace(this.dias(), diaChile(this.hoy()));
    this.estado.set("cargando");
    void this.cargarBusquedas(desde);
    try {
      this.datos.set(await this.panel.demanda(desde));
      this.estado.set("ok");
    } catch {
      this.estado.set("error");
    }
  }

  async cargarBusquedas(desde = desdeHace(this.dias(), diaChile(this.hoy()))): Promise<void> {
    this.estadoBusquedas.set("cargando");
    try {
      this.busquedas.set(await this.panel.busquedasSinResultado(desde));
      this.estadoBusquedas.set("ok");
    } catch {
      this.estadoBusquedas.set("error");
    }
  }
}
