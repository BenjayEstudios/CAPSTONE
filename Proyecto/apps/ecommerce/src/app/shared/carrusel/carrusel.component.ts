import { AfterViewInit, Component, DestroyRef, ElementRef, inject, input, signal, viewChild } from "@angular/core";
import { IconoComponent } from "../icono/icono.component";

// Fila deslizable de la tienda (2026-12-12): titulo, enlace "Ver todo" y los
// elementos proyectados en una fila con scroll-snap. Se desliza con el dedo,
// la rueda o el teclado (la fila es enfocable), y los botones Anterior y
// Siguiente avanzan casi una pantalla; se desactivan en los extremos. Los
// bordes se desvanecen para que se note que hay mas. Sin autoplay: nada se
// mueve solo.
@Component({
  selector: "app-carrusel",
  standalone: true,
  imports: [IconoComponent],
  styleUrl: "./carrusel.component.css",
  template: `
    <section class="carrusel" [attr.aria-labelledby]="idTitulo">
      <header class="cabeza">
        <div>
          <h2 [id]="idTitulo">{{ titulo() }}</h2>
          @if (bajada()) { <p class="bajada">{{ bajada() }}</p> }
        </div>
        <div class="controles">
          <ng-content select="[carrusel-accion]" />
          <button type="button" class="flecha" [disabled]="alInicio()" [attr.aria-label]="'Anterior: ' + titulo()" (click)="mover(-1)"><app-icono nombre="chevron-izq" /></button>
          <button type="button" class="flecha" [disabled]="alFinal()" [attr.aria-label]="'Siguiente: ' + titulo()" (click)="mover(1)"><app-icono nombre="chevron-der" /></button>
        </div>
      </header>
      <div #pista class="pista" tabindex="0" role="group" [attr.aria-label]="titulo()" [class.mas-izq]="!alInicio()" [class.mas-der]="!alFinal()" (scroll)="medir()">
        <ng-content />
      </div>
    </section>
  `
})
export class CarruselComponent implements AfterViewInit {
  private static siguienteId = 0;
  readonly titulo = input.required<string>();
  readonly bajada = input<string>("");
  readonly idTitulo = `carrusel-${CarruselComponent.siguienteId++}`;
  private readonly pista = viewChild.required<ElementRef<HTMLElement>>("pista");
  readonly alInicio = signal(true);
  readonly alFinal = signal(false);
  private readonly destroyRef = inject(DestroyRef);

  ngAfterViewInit(): void {
    this.medir();
    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(() => this.medir());
      ro.observe(this.pista().nativeElement);
      this.destroyRef.onDestroy(() => ro.disconnect());
    }
  }

  medir(): void {
    const el = this.pista().nativeElement;
    this.alInicio.set(el.scrollLeft <= 2);
    this.alFinal.set(el.scrollLeft + el.clientWidth >= el.scrollWidth - 2);
  }

  mover(direccion: 1 | -1): void {
    const el = this.pista().nativeElement;
    const reducido = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: direccion * el.clientWidth * 0.85, behavior: reducido ? "auto" : "smooth" });
  }
}
