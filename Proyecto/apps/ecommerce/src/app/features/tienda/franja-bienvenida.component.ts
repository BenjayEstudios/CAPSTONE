import { Component, computed, inject, input, output, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { SessionState } from "../../core/state/session.state";
import { formatearEntero } from "../../shared/formato";
import { IconoComponent } from "../../shared/icono/icono.component";

/** Clave de localStorage: la visita ya cerro la franja y no se vuelve a mostrar. */
export const FRANJA_CERRADA_KEY = "cotizapp.ecommerce.franjaBienvenidaCerrada";

function franjaCerrada(): boolean {
  try {
    return localStorage.getItem(FRANJA_CERRADA_KEY) === "1";
  } catch {
    return false;
  }
}

/** "1 distribuidor", "3 distribuidores" (miles con punto). */
function cantidad(n: number, singular: string, plural: string): string {
  return `${formatearEntero(n)} ${n === 1 ? singular : plural}`;
}

// Franja de bienvenida de la portada (2026-12-12, "tienda en portada"). La
// portada es la tienda; esta franja delgada reemplaza al recuadro grande de
// la bienvenida: una frase, las cifras en linea, "¿Como funciona?" (lleva a
// /como-funciona, donde quedo la explicacion completa) y una X que se
// recuerda en localStorage. No se muestra a un comprador con sesion: ya
// conoce Cotizapp y viene a comprar.
@Component({
  selector: "app-franja-bienvenida",
  standalone: true,
  imports: [RouterLink, IconoComponent],
  template: `
    @if (visible()) {
      <section class="franja" role="region" aria-label="Bienvenida a Cotizapp">
        <span class="sol" aria-hidden="true"></span>
        <p class="frase">
          Compara el mismo producto entre {{ proveedores() === null ? "distribuidores" : distribuidores() }} y paga todo en un solo carro.
        </p>
        @if (proveedores() !== null && productos() !== null) {
          <p class="cifras">
            <span><strong>{{ entero(proveedores()!) }}</strong> {{ proveedores() === 1 ? "distribuidor" : "distribuidores" }}</span>
            <span class="punto" aria-hidden="true"> · </span>
            <span><strong>{{ entero(productos()!) }}</strong> {{ productos() === 1 ? "producto" : "productos" }}</span>
          </p>
        }
        <a class="btn como" routerLink="/como-funciona">¿Cómo funciona?</a>
        <button type="button" class="cerrar" aria-label="Cerrar la bienvenida" title="Cerrar" (click)="cerrar()">
          <app-icono nombre="cerrar" />
        </button>
      </section>
    }
  `,
  styleUrl: "./franja-bienvenida.component.css"
})
export class FranjaBienvenidaComponent {
  private readonly session = inject(SessionState);

  /** Distribuidores activos y productos comparados (`GET /catalogo/resumen`); null mientras carga. */
  readonly proveedores = input<number | null>(null);
  readonly productos = input<number | null>(null);
  /** Avisa al cerrar, para que la tienda mueva el foco (el boton desaparece). */
  readonly cerrada = output<void>();

  private readonly descartada = signal(franjaCerrada());
  readonly visible = computed(() => !this.descartada() && !this.session.esComprador());
  readonly distribuidores = computed(() => cantidad(this.proveedores() ?? 0, "distribuidor", "distribuidores"));
  readonly entero = formatearEntero;

  cerrar(): void {
    this.descartada.set(true);
    try {
      localStorage.setItem(FRANJA_CERRADA_KEY, "1");
    } catch {
      // Sin localStorage (modo privado estricto) solo se cierra en esta visita.
    }
    this.cerrada.emit();
  }
}
