import { Component, computed, inject, signal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { map } from "rxjs";
import { CargandoComponent } from "../../shared/cargando/cargando.component";
import { escribirFiltros, leerFiltros } from "../../shared/filtros/filtros-url";
import { CalificacionesProveedorService, CalificacionesRecibidas, CalificacionRecibida, Puntaje } from "../../core/proveedor/calificaciones-proveedor.service";

const TAMANO = 20;
const FECHA = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Santiago" });
const DECIMAL = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 2 });
const PORCENTAJE = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 1 });

/** 4.67 -> "4,67"; null -> "—". */
export function textoPromedio(promedio: number | null): string {
  return promedio === null ? "—" : DECIMAL.format(promedio);
}

/** 96.5 -> "96,5 %"; null -> null (no se muestra). */
export function textoPorcentaje(pct: number | null): string | null {
  return pct === null ? null : `${PORCENTAJE.format(pct)} %`;
}

/** 4 -> "★★★★☆" (redondeado y acotado a 0..5). */
export function estrellas(puntaje: number): string {
  const n = Math.max(0, Math.min(5, Math.round(puntaje)));
  return "★".repeat(n) + "☆".repeat(5 - n);
}

export interface FilaDistribucion {
  puntaje: Puntaje;
  cantidad: number;
  /** Porcentaje del total (0 a 100, entero), para el ancho de la barra y el texto. */
  pct: number;
}

/** Distribucion de 5 a 1 estrellas con el porcentaje de cada puntaje. */
export function filasDistribucion(resumen: CalificacionesRecibidas["resumen"]): FilaDistribucion[] {
  return (["5", "4", "3", "2", "1"] as const).map((puntaje) => {
    const cantidad = resumen.distribucion[puntaje] ?? 0;
    return { puntaje, cantidad, pct: resumen.cantidad ? Math.round((cantidad / resumen.cantidad) * 100) : 0 };
  });
}

// /proveedor/calificaciones (KAN-246): lo que los compradores dijeron del
// proveedor tras cada entrega (KAN-99). Resumen con el promedio, la cantidad,
// la distribucion de 1 a 5 y el % de entregas a tiempo; abajo la lista de la
// mas nueva a la mas antigua con "Ver más". En la app es el boton "Reseñas".
// 2026-12-12: filtros por puntaje y "solo con comentario" en la URL (sobre las
// cargadas; un clic en la distribucion filtra ese puntaje) y cada folio abre
// el detalle de esa orden de venta.
@Component({
  selector: "app-calificaciones-proveedor",
  standalone: true,
  imports: [CargandoComponent, RouterLink],
  templateUrl: "./calificaciones.component.html",
  styleUrl: "./calificaciones.component.css"
})
export class CalificacionesProveedorComponent {
  private readonly servicio = inject(CalificacionesProveedorService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly f = toSignal(this.route.queryParamMap.pipe(map((p) => leerFiltros(p, ["puntaje", "comentario"] as const))), { requireSync: true });
  readonly visibles = computed(() => {
    const { puntaje, comentario } = this.f();
    return this.items().filter((c) => (!puntaje || String(c.puntaje) === puntaje) && (!comentario || !!c.comentario?.trim()));
  });
  readonly filtrando = computed(() => !!this.f().puntaje || !!this.f().comentario);

  readonly datos = signal<CalificacionesRecibidas | null>(null);
  readonly items = signal<CalificacionRecibida[]>([]);
  readonly pagina = signal(1);
  readonly estado = signal<"cargando" | "ok" | "error">("cargando");
  readonly cargandoMas = signal(false);
  readonly errorMas = signal(false);

  readonly distribucion = computed(() => {
    const d = this.datos();
    return d ? filasDistribucion(d.resumen) : [];
  });

  readonly promedio = textoPromedio;
  readonly porcentaje = textoPorcentaje;
  readonly estrellas = estrellas;
  readonly fecha = (iso: string) => FECHA.format(new Date(iso)).replace(/\./g, "");

  constructor() {
    void this.cargar();
  }

  filtrarPuntaje(puntaje: string | null): void {
    void escribirFiltros(this.router, this.route, { puntaje: this.f().puntaje === puntaje ? null : puntaje });
  }

  soloConComentario(si: boolean): void {
    void escribirFiltros(this.router, this.route, { comentario: si ? "1" : null });
  }

  limpiar(): void {
    void escribirFiltros(this.router, this.route, { puntaje: null, comentario: null });
  }

  async cargar(): Promise<void> {
    this.estado.set("cargando");
    try {
      const r = await this.servicio.recibidas(1, TAMANO);
      this.datos.set(r);
      this.items.set(r.items);
      this.pagina.set(1);
      this.estado.set("ok");
    } catch {
      this.estado.set("error");
    }
  }

  async verMas(): Promise<void> {
    if (this.cargandoMas()) return;
    this.cargandoMas.set(true);
    this.errorMas.set(false);
    try {
      const r = await this.servicio.recibidas(this.pagina() + 1, TAMANO);
      const vistas = new Set(this.items().map((c) => c.id));
      this.items.update((l) => [...l, ...r.items.filter((c) => !vistas.has(c.id))]);
      this.datos.update((d) => (d ? { ...d, total: r.total } : d));
      this.pagina.update((p) => p + 1);
    } catch {
      this.errorMas.set(true);
    } finally {
      this.cargandoMas.set(false);
    }
  }
}
