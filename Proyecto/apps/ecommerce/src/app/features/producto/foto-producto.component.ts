import { ChangeDetectionStrategy, Component, ElementRef, input, signal, viewChild } from "@angular/core";
import { AtribucionImagen } from "../../core/models/catalogo.models";
import { AtribucionImagenComponent } from "../../shared/atribucion-imagen/atribucion-imagen.component";

/** Cuanto amplia la lupa la zona bajo el cursor. */
export const AUMENTO_LUPA = 2.25;

/**
 * La lupa solo tiene sentido con un mouse (hover real y puntero fino) y se
 * apaga si la persona pidio menos movimiento en su sistema.
 */
export function lupaPermitida(ventana: Pick<Window, "matchMedia"> = window): boolean {
  return ventana.matchMedia("(hover: hover) and (pointer: fine)").matches
    && !ventana.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Foto de la ficha de producto: llena su recuadro (cover), con lupa al pasar
// el mouse (la zona bajo el cursor se ve ampliada dentro del mismo recuadro)
// y, al hacer clic, una vista ampliada en un <dialog> modal: se cierra con la
// X, con Escape o con un clic fuera de la foto; el foco queda atrapado
// mientras esta abierta y vuelve a la foto al cerrar.
@Component({
  selector: "app-foto-producto",
  standalone: true,
  imports: [AtribucionImagenComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: "./foto-producto.component.html",
  styleUrl: "./foto-producto.component.css"
})
export class FotoProductoComponent {
  readonly url = input.required<string>();
  readonly nombre = input.required<string>();
  readonly atribucion = input<AtribucionImagen | null | undefined>(null);

  /** Punto bajo el cursor, en % del recuadro; null = sin lupa. */
  readonly lupa = signal<{ x: number; y: number } | null>(null);
  readonly abierta = signal(false);
  readonly aumento = AUMENTO_LUPA;

  private readonly boton = viewChild.required<ElementRef<HTMLButtonElement>>("boton");
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>("dialogo");
  private readonly botonCerrar = viewChild.required<ElementRef<HTMLButtonElement>>("botonCerrar");

  mover(evento: PointerEvent): void {
    if (evento.pointerType !== "mouse" || !lupaPermitida()) {
      this.lupa.set(null);
      return;
    }
    const caja = (evento.currentTarget as HTMLElement).getBoundingClientRect();
    if (!caja.width || !caja.height) return;
    const limitar = (v: number) => Math.min(100, Math.max(0, v));
    this.lupa.set({
      x: limitar(((evento.clientX - caja.left) / caja.width) * 100),
      y: limitar(((evento.clientY - caja.top) / caja.height) * 100)
    });
  }

  salir(): void {
    this.lupa.set(null);
  }

  abrir(): void {
    this.lupa.set(null);
    const dialogo = this.dialogo().nativeElement;
    if (!dialogo.open) dialogo.showModal();
    this.abierta.set(true);
    this.botonCerrar().nativeElement.focus();
  }

  cerrar(): void {
    const dialogo = this.dialogo().nativeElement;
    if (dialogo.open) dialogo.close();
    if (!this.abierta()) return;
    this.abierta.set(false);
    this.boton().nativeElement.focus();
  }

  /** Escape cierra; Tab y Shift+Tab dan la vuelta dentro de la vista ampliada. */
  tecla(evento: KeyboardEvent): void {
    if (evento.key === "Escape") {
      evento.preventDefault();
      this.cerrar();
      return;
    }
    if (evento.key !== "Tab") return;
    const enfocables = Array.from(
      this.dialogo().nativeElement.querySelectorAll<HTMLElement>("button, a[href], [tabindex]:not([tabindex='-1'])")
    );
    const primero = enfocables[0];
    const ultimo = enfocables.at(-1);
    if (!primero || !ultimo) return;
    const activo = document.activeElement;
    if (evento.shiftKey && (activo === primero || !enfocables.includes(activo as HTMLElement))) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!evento.shiftKey && (activo === ultimo || !enfocables.includes(activo as HTMLElement))) {
      evento.preventDefault();
      primero.focus();
    }
  }

  /** El Escape nativo del <dialog> pasa por aqui para devolver el foco igual que la X. */
  cancelar(evento: Event): void {
    evento.preventDefault();
    this.cerrar();
  }

  /** Clic en el fondo oscuro (el propio <dialog>, fuera de la foto y su pie) cierra. */
  clicFondo(evento: MouseEvent): void {
    if (evento.target === this.dialogo().nativeElement) this.cerrar();
  }
}
