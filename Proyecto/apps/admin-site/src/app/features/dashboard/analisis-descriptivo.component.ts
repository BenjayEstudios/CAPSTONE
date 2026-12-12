import { Component, DestroyRef, computed, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { RouterLink } from "@angular/router";
import { AnalisisDescriptivo, KpiDashboard, PeriodoAnalisis } from "../../core/models/dashboard.models";
import { CargandoComponent } from "../../shared/ui/cargando.component";
import { SelectorMesComponent } from "../../shared/ui/selector-mes.component";
import {
  anchoRelativo, clpCompacto, formatoParte, geometriaSerie, PERIODOS, rangoCorto, segmentosCompradores, variacionPuntos
} from "./analisis.util";
import { DashboardService } from "./dashboard.service";
import { claseVariacion, etiquetaDia, formatoClp, formatoTasa, mensajeErrorDashboard, mesLocalActual, textoVariacion } from "./dashboard.util";
import { TecnologiaIaComponent } from "./tecnologia-ia.component";

/**
 * BI descriptivo del dashboard de plataforma (2026-12-12): "¿que ha sucedido?"
 * en los ultimos 7, 30 o 90 dias o en un mes, contra el periodo anterior de
 * igual largo. Cada bloque muestra cifras y la frase que las interpreta (la
 * arma el backend con las mismas cifras). Incluye la tarjeta de tecnologia
 * emergente (lectura de listas de precios con IA).
 */
@Component({
  selector: "app-analisis-descriptivo",
  standalone: true,
  imports: [CargandoComponent, RouterLink, SelectorMesComponent, TecnologiaIaComponent],
  templateUrl: "./analisis-descriptivo.component.html",
  styleUrl: "./analisis-descriptivo.component.css"
})
export class AnalisisDescriptivoComponent {
  private readonly svc = inject(DashboardService);
  private readonly destroyRef = inject(DestroyRef);
  private solicitud = 0;

  readonly periodos = PERIODOS;
  readonly clp = formatoClp;
  readonly compacto = clpCompacto;
  readonly parte = formatoParte;
  readonly tasa = formatoTasa;
  readonly dia = etiquetaDia;
  readonly rango = rangoCorto;
  readonly variacion = textoVariacion;
  readonly claseVar = claseVariacion;
  readonly puntos = variacionPuntos;
  readonly ancho = anchoRelativo;
  readonly mesMax = mesLocalActual();

  readonly periodo = signal<PeriodoAnalisis>("30d");
  readonly mes = signal(mesLocalActual());
  readonly datos = signal<AnalisisDescriptivo | null>(null);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly verTabla = signal(false);
  /** Dia bajo el cursor o el foco del teclado en el grafico (indice en la serie). */
  readonly foco = signal<number | null>(null);

  readonly grafico = computed(() => geometriaSerie(this.datos()?.serie ?? []));
  readonly puntoFoco = computed(() => {
    const i = this.foco();
    return i === null ? null : (this.grafico().puntos[i] ?? null);
  });
  readonly sinVentas = computed(() => {
    const d = this.datos();
    return !!d && d.ventas.gmv.valor === 0 && d.ventas.gmv.anterior === 0;
  });
  readonly tarjetas = computed(() => {
    const v = this.datos()?.ventas;
    if (!v) return [];
    const t = (id: string, titulo: string, kpi: KpiDashboard, moneda: boolean) => ({ id, titulo, kpi, moneda });
    return [
      t("gmv", "Ventas (GMV)", v.gmv, true),
      t("ordenes", "Órdenes pagadas", v.ordenes, false),
      t("ticket", "Ticket promedio", v.ticketPromedio, true),
      t("comision", "Comisión ganada", v.comision, true)
    ];
  });
  readonly maxCategoria = computed(() => Math.max(0, ...(this.datos()?.categorias.items ?? []).map((c) => c.monto)));
  readonly maxProducto = computed(() => Math.max(0, ...(this.datos()?.productos.items ?? []).map((p) => p.monto)));
  readonly maxProveedor = computed(() => Math.max(0, ...(this.datos()?.proveedores.items ?? []).map((p) => p.monto)));
  readonly maxComuna = computed(() => Math.max(0, ...(this.datos()?.comunas.items ?? []).map((c) => c.ordenes)));
  readonly segmentos = computed(() => {
    const c = this.datos()?.compradores;
    return c ? segmentosCompradores(c.nuevos, c.recurrentes) : [];
  });

  constructor() {
    this.cargar();
  }

  elegirPeriodo(p: PeriodoAnalisis) {
    if (p === this.periodo()) return;
    this.periodo.set(p);
    this.cargar();
  }

  onMes(valor: string) {
    if (!/^\d{4}-\d{2}$/.test(valor)) return;
    this.mes.set(valor);
    this.cargar();
  }

  cargar() {
    const id = ++this.solicitud;
    this.cargando.set(true);
    this.error.set(null);
    this.foco.set(null);
    this.svc
      .analisis(this.periodo(), this.periodo() === "mes" ? this.mes() : undefined)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => {
          if (id !== this.solicitud) return;
          this.datos.set(d);
          this.cargando.set(false);
        },
        error: (e) => {
          if (id !== this.solicitud) return;
          this.error.set(mensajeErrorDashboard(e));
          this.cargando.set(false);
        }
      });
  }

  valorKpi(t: { kpi: KpiDashboard; moneda: boolean }): string {
    return t.moneda ? formatoClp(t.kpi.valor) : t.kpi.valor.toLocaleString("es-CL");
  }

  /** Flechas del teclado sobre el grafico: recorren los dias; Escape cierra el detalle. */
  onTeclaGrafico(ev: KeyboardEvent) {
    const n = this.grafico().puntos.length;
    if (n === 0) return;
    const i = this.foco();
    if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") {
      ev.preventDefault();
      const d = ev.key === "ArrowRight" ? 1 : -1;
      this.foco.set(i === null ? (d > 0 ? 0 : n - 1) : Math.max(0, Math.min(n - 1, i + d)));
    } else if (ev.key === "Home" || ev.key === "End") {
      ev.preventDefault();
      this.foco.set(ev.key === "Home" ? 0 : n - 1);
    } else if (ev.key === "Escape") {
      this.foco.set(null);
    }
  }

  /** Posicion horizontal del detalle flotante, en % del ancho del grafico (acotado para que no se salga). */
  posicionDetalle(x: number): number {
    return Math.max(14, Math.min(86, (x / this.grafico().ancho) * 100));
  }
}
