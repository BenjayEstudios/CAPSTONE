import { Component, DestroyRef, effect, ElementRef, inject, signal, untracked, viewChild } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { NavigationStart, Router } from "@angular/router";
import { filter } from "rxjs";
import { CarroDrawerState } from "../../core/state/carro-drawer.state";
import { CarroState } from "../../core/state/carro.state";
import { IconoComponent } from "../../shared/icono/icono.component";
import { CarroDrawerContenidoComponent } from "./carro-drawer-contenido.component";

/** Lo que dura la salida del panel (la misma del CSS). */
export const SALIDA_MS = 180;

// Carro lateral (slide-out cart drawer, 2026-12-12): el boton del carro de la
// cabecera ya no navega a /carro, abre este panel a la derecha sin salir de la
// pagina. Es un <dialog> nativo abierto con showModal(): el navegador atrapa
// el foco dentro, deja inerte el resto de la pagina y cierra con Escape. Al
// abrir el foco va al primer control ("Cerrar"); al cerrar vuelve al elemento
// que lo abrio. Un
// clic en el fondo (el ::backdrop, cuyo target es el propio <dialog>) o
// cualquier navegacion tambien lo cierran. La pagina /carro sigue existiendo
// ("Ver carro completo").
@Component({
  selector: "app-carro-drawer",
  standalone: true,
  imports: [CarroDrawerContenidoComponent, IconoComponent],
  styleUrl: "./carro-drawer.component.css",
  template: `
    <dialog #dialogo class="drawer" tabindex="-1" [class.cerrando]="cerrando()" aria-labelledby="titulo-carro-lateral"
      (cancel)="alCancelar($event)" (keydown.escape)="alCancelar($event)" (click)="alClic($event)">
      <div class="panel">
        <header class="cabeza">
          <h2 id="titulo-carro-lateral">
            Tu carro
            @if (carro.productos()) {
              <small>{{ carro.productos() }} {{ carro.productos() === 1 ? "producto" : "productos" }} · {{ carro.proveedores() }} {{ carro.proveedores() === 1 ? "distribuidor" : "distribuidores" }}</small>
            }
          </h2>
          <button type="button" class="cerrar" aria-label="Cerrar el carro" (click)="estado.cerrar()"><app-icono nombre="cerrar" /></button>
        </header>
        @if (montado()) {
          <app-carro-drawer-contenido (cerrar)="estado.cerrar()" />
        }
      </div>
    </dialog>
  `
})
export class CarroDrawerComponent {
  readonly estado = inject(CarroDrawerState);
  readonly carro = inject(CarroState);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>("dialogo");
  /** El contenido existe solo con el panel abierto (y durante la salida). */
  readonly montado = signal(false);
  readonly cerrando = signal(false);
  private origen: HTMLElement | null = null;
  private temporizador: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const abierto = this.estado.abierto();
      untracked(() => (abierto ? this.mostrar() : this.ocultar()));
    });
    inject(Router)
      .events.pipe(filter((e) => e instanceof NavigationStart), takeUntilDestroyed())
      .subscribe(() => this.estado.cerrar());
    inject(DestroyRef).onDestroy(() => this.temporizador && clearTimeout(this.temporizador));
  }

  private mostrar(): void {
    const d = this.dialogo().nativeElement;
    if (this.temporizador) {
      clearTimeout(this.temporizador);
      this.temporizador = null;
    }
    this.cerrando.set(false);
    this.montado.set(true);
    if (!d.open) {
      this.origen = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      d.showModal();
      d.querySelector<HTMLElement>("button.cerrar")?.focus();
    }
  }

  private ocultar(): void {
    const d = this.dialogo().nativeElement;
    if (!d.open) return;
    const terminar = () => {
      this.temporizador = null;
      this.cerrando.set(false);
      d.close();
      this.montado.set(false);
      this.origen?.focus();
      this.origen = null;
    };
    if (sinAnimacion()) {
      terminar();
      return;
    }
    this.cerrando.set(true);
    this.temporizador = setTimeout(terminar, SALIDA_MS);
  }

  /** Escape: se cierra con la misma animacion (el navegador lo cerraria de golpe). */
  alCancelar(e: Event): void {
    e.preventDefault();
    this.estado.cerrar();
  }

  /** Clic en el fondo oscuro: el target es el <dialog>; dentro del panel es otro elemento. */
  alClic(e: MouseEvent): void {
    if (e.target === this.dialogo().nativeElement) this.estado.cerrar();
  }
}

function sinAnimacion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}
