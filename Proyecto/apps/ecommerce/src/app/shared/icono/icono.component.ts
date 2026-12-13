import { ChangeDetectionStrategy, Component, input } from "@angular/core";

export type NombreIcono =
  | "carro"
  | "camion"
  | "tienda"
  | "cerrar"
  | "mas"
  | "menos"
  | "basura"
  | "categorias"
  | "chevron-abajo"
  | "chevron-izq"
  | "chevron-der"
  | "reloj"
  | "check"
  | "buscar";

// Iconos de linea (24x24, trazo 2, color del texto) en SVG en linea, sin pedir
// archivos a la red. Son decorativos: el texto o el aria-label del boton dice
// que hace, por eso el SVG va con aria-hidden.
@Component({
  selector: "app-icono",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [":host { display: inline-flex; flex: none; line-height: 0; } svg { width: var(--icono, 20px); height: var(--icono, 20px); }"],
  template: `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      @switch (nombre()) {
        @case ("carro") {
          <path d="M3 4h2l2.4 10.2a2 2 0 0 0 2 1.6h7.4a2 2 0 0 0 2-1.5L21 8H6.2" />
          <circle cx="10" cy="19.5" r="1.5" />
          <circle cx="17" cy="19.5" r="1.5" />
        }
        @case ("camion") {
          <path d="M2 6h11v10H2z" />
          <path d="M13 9h4.5l3.5 3.5V16h-8" />
          <circle cx="6" cy="17.5" r="1.8" />
          <circle cx="17" cy="17.5" r="1.8" />
        }
        @case ("tienda") {
          <path d="M4 10v10h16V10" />
          <path d="M2.5 10 4.5 4h15l2 6a3 3 0 0 1-5 1.5 3 3 0 0 1-4.5 0 3 3 0 0 1-4.5 0A3 3 0 0 1 2.5 10z" />
          <path d="M10 20v-5h4v5" />
        }
        @case ("cerrar") { <path d="M6 6l12 12M18 6 6 18" /> }
        @case ("mas") { <path d="M12 5v14M5 12h14" /> }
        @case ("menos") { <path d="M5 12h14" /> }
        @case ("basura") {
          <path d="M4 7h16M10 11v6M14 11v6" />
          <path d="M6 7l1 13h10l1-13M9 7V4h6v3" />
        }
        @case ("categorias") { <path d="M4 6h16M4 12h16M4 18h10" /> }
        @case ("chevron-abajo") { <path d="m6 9 6 6 6-6" /> }
        @case ("chevron-izq") { <path d="m15 6-6 6 6 6" /> }
        @case ("chevron-der") { <path d="m9 6 6 6-6 6" /> }
        @case ("reloj") {
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        }
        @case ("check") { <path d="m5 12 5 5 9-10" /> }
        @case ("buscar") {
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        }
      }
    </svg>
  `
})
export class IconoComponent {
  readonly nombre = input.required<NombreIcono>();
}
