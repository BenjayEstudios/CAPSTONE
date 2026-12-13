import { HttpErrorResponse } from "@angular/common/http";
import { Component, computed, inject, output, signal } from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { CarroState } from "../../core/state/carro.state";
import { SessionState } from "../../core/state/session.state";
import { CargandoComponent } from "../../shared/cargando/cargando.component";
import { textoPrecioCaja } from "../../shared/compra";
import { formatearClp, plazo } from "../../shared/formato";
import { IconoComponent } from "../../shared/icono/icono.component";
import { armarCarro, GrupoCarro, LineaCarro, puedeBajar, puedeSubir } from "./carro.calculo";
import { FichasDelCarro } from "./fichas-del-carro";

// Lo que va dentro del carro lateral (2026-12-12). Vive solo mientras el panel
// esta abierto, asi FichasDelCarro (una ficha por producto del carro) se pide
// al abrirlo y no en cada pagina. Usa las mismas reglas que /carro
// (armarCarro, puedeBajar/puedeSubir) y el mismo CarroState (PUT /carro).
@Component({
  selector: "app-carro-drawer-contenido",
  standalone: true,
  imports: [CargandoComponent, IconoComponent, RouterLink],
  providers: [FichasDelCarro],
  templateUrl: "./carro-drawer-contenido.component.html",
  styleUrl: "./carro-drawer-contenido.component.css"
})
export class CarroDrawerContenidoComponent {
  readonly carro = inject(CarroState);
  readonly session = inject(SessionState);
  private readonly fichas = inject(FichasDelCarro).fichas;
  private readonly router = inject(Router);
  /** Pide al panel que se cierre (al ir a pagar o a una ficha). */
  readonly cerrar = output<void>();

  readonly resumen = computed(() => armarCarro(this.carro.items(), this.fichas()));
  readonly guardando = signal<number | null>(null);
  readonly error = signal<string | null>(null);

  readonly clp = formatearClp;
  readonly plazo = plazo;
  readonly puedeBajar = puedeBajar;
  readonly puedeSubir = puedeSubir;

  constructor() {
    // Al abrir se leen los precios de hoy: el carro pudo cambiar en otra pestana o en la app.
    if (this.session.esComprador()) void this.carro.recargar();
  }

  /** returnUrl para volver a la misma pagina despues de ingresar. */
  get urlActual(): string {
    return this.router.url;
  }

  precioCaja(l: LineaCarro): string {
    return textoPrecioCaja(l.precioActual ?? l.precioVisto, l.unidadesPorCaja);
  }

  /** "Despacho $4.990", "Despacho gratis", "Retiro en bodega" o "Despacho a confirmar". */
  entrega(g: GrupoCarro): string {
    switch (g.despacho.tipo) {
      case "gratis":
        return "Despacho gratis";
      case "despacho":
        return `Despacho ${formatearClp(g.despacho.costo)}`;
      case "retiro":
        return "Retiro en bodega · gratis";
      case "sin-cobertura":
        return "Despacho a confirmar en el pago";
    }
  }

  private async ejecutar(l: LineaCarro, accion: () => Promise<void>): Promise<void> {
    if (this.guardando() !== null) return;
    this.guardando.set(l.ofertaId);
    this.error.set(null);
    try {
      await accion();
    } catch (err) {
      const code = err instanceof HttpErrorResponse ? (err.error as { error?: { code?: string } } | null)?.error?.code : undefined;
      this.error.set(
        code === "OFERTA_NO_DISPONIBLE" || code === "OFERTA_NO_ENCONTRADA"
          ? "Hay productos que ya no están disponibles. Ábrelos en el carro completo para quitarlos."
          : "No pudimos actualizar el carro. Inténtalo de nuevo."
      );
      await this.carro.recargar();
    } finally {
      this.guardando.set(null);
    }
  }

  menos(l: LineaCarro): Promise<void> {
    return puedeBajar(l) ? this.ejecutar(l, () => this.carro.cambiarCantidad(l.ofertaId, l.cantidad - 1)) : Promise.resolve();
  }

  mas(l: LineaCarro): Promise<void> {
    return puedeSubir(l) ? this.ejecutar(l, () => this.carro.cambiarCantidad(l.ofertaId, l.cantidad + 1)) : Promise.resolve();
  }

  quitar(l: LineaCarro): Promise<void> {
    return this.ejecutar(l, () => this.carro.quitar(l.ofertaId));
  }

  irAPagar(): void {
    if (this.resumen().bloqueos.length) return;
    this.cerrar.emit();
    void this.router.navigate(["/checkout"]);
  }
}
