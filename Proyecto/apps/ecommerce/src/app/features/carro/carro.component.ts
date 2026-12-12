import { HttpErrorResponse } from "@angular/common/http";
import { Component, computed, inject, signal } from "@angular/core";
import { Router, RouterLink } from "@angular/router";
import { CarroState } from "../../core/state/carro.state";
import { SessionState } from "../../core/state/session.state";
import { cajas, textoMinimo, textoPrecioCaja } from "../../shared/compra";
import { formatearClp, plazo } from "../../shared/formato";
import { armarCarro, LineaCarro } from "./carro.calculo";
import { FichasDelCarro } from "./fichas-del-carro";
import { CargandoComponent } from "../../shared/cargando/cargando.component";

// /carro (KAN-94): un solo carro con ofertas de varios distribuidores,
// agrupado por distribuidor con su plazo, subtotal y despacho. Cambia
// cantidades respetando el minimo, quita lineas, avisa si un precio cambio
// desde que se agrego y resume productos, despachos, ahorro y total.
@Component({
  selector: "app-carro",
  standalone: true,
  imports: [CargandoComponent, RouterLink],
  providers: [FichasDelCarro],
  templateUrl: "./carro.component.html",
  styleUrl: "./carro.component.css"
})
export class CarroComponent {
  readonly carro = inject(CarroState);
  readonly session = inject(SessionState);
  private readonly fichas = inject(FichasDelCarro).fichas;
  private readonly router = inject(Router);

  readonly guardando = signal<number | "todo" | null>(null);
  readonly error = signal<string | null>(null);
  /** Lo que dejo "Volver a comprar" (KAN-248); se muestra una vez. */
  readonly avisoCompra = signal(this.carro.tomarAviso());

  readonly resumen = computed(() => armarCarro(this.carro.items(), this.fichas()));

  readonly clp = formatearClp;
  readonly plazo = plazo;
  readonly cajas = cajas;

  constructor() {
    // El carro se recarga al entrar: puede haber cambiado en otra pestana o en la app.
    void this.carro.recargar();
  }

  private async ejecutar(clave: number | "todo", accion: () => Promise<void>): Promise<void> {
    if (this.guardando() !== null) return;
    this.guardando.set(clave);
    this.error.set(null);
    try {
      await accion();
    } catch (err) {
      const code = err instanceof HttpErrorResponse ? (err.error as { error?: { code?: string } } | null)?.error?.code : undefined;
      this.error.set(
        code === "OFERTA_NO_DISPONIBLE" || code === "OFERTA_NO_ENCONTRADA"
          ? "Hay productos que ya no están disponibles. Quítalos para poder cambiar el carro."
          : "No pudimos actualizar el carro. Inténtalo de nuevo."
      );
      await this.carro.recargar();
    } finally {
      this.guardando.set(null);
    }
  }

  puedeBajar(l: LineaCarro): boolean {
    return l.disponible && l.cantidad > l.minCajas;
  }

  puedeSubir(l: LineaCarro): boolean {
    return l.disponible && (l.cajasDisponibles === null || l.cantidad < l.cajasDisponibles);
  }

  menos(l: LineaCarro): Promise<void> {
    return this.puedeBajar(l) ? this.ejecutar(l.ofertaId, () => this.carro.cambiarCantidad(l.ofertaId, l.cantidad - 1)) : Promise.resolve();
  }

  mas(l: LineaCarro): Promise<void> {
    return this.puedeSubir(l) ? this.ejecutar(l.ofertaId, () => this.carro.cambiarCantidad(l.ofertaId, l.cantidad + 1)) : Promise.resolve();
  }

  /** Lleva la linea a lo que hay en stock (o al minimo, si quedo bajo el). */
  ajustar(l: LineaCarro): Promise<void> {
    const objetivo = l.sinStock ? l.cajasDisponibles! : l.minCajas;
    return this.ejecutar(l.ofertaId, () => this.carro.cambiarCantidad(l.ofertaId, objetivo));
  }

  quitar(l: LineaCarro): Promise<void> {
    return this.ejecutar(l.ofertaId, () => this.carro.quitar(l.ofertaId));
  }

  quitarNoDisponibles(): Promise<void> {
    return this.ejecutar("todo", () => this.carro.quitar(...this.resumen().noDisponibles.map((l) => l.ofertaId)));
  }

  aceptarPrecios(): Promise<void> {
    return this.ejecutar("todo", () => this.carro.aceptarPrecios());
  }

  irAlPago(): void {
    if (!this.resumen().bloqueos.length) void this.router.navigate(["/checkout"]);
  }

  nombresNoDisponibles(): string {
    return this.resumen().noDisponibles.map((l) => l.nombre).join(", ");
  }

  /** "Caja 1 L · Mínimo 2 cajas" (el minimo va en cajas, KAN-212). */
  detalle(l: LineaCarro): string {
    return [l.formato, textoMinimo(l.minimoCompra)].filter(Boolean).join(" · ");
  }

  /** "$49.960 por caja (4 unidades) · $12.490 c/u". */
  precioCaja(l: LineaCarro): string {
    return textoPrecioCaja(l.precioActual ?? l.precioVisto, l.unidadesPorCaja);
  }
}
