import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";

// Logo de Cotizapp (docs/diseno/logo). Los SVG se sirven desde src/marca/
// (assets en angular.json) y se generan con docs/diseno/logo/fuente/generar-logo.cjs:
// no se editan a mano.

// Proporción del logo horizontal (viewBox 884 x 227).
const ANCHO_LOGO = 884;
const ALTO_LOGO = 227;

// Isotipo solo: la C con el check, las líneas de velocidad y las ruedas.
@Component({
  selector: "app-logo",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<img src="marca/isotipo.svg" alt="Cotizapp" [attr.width]="ancho()" [attr.height]="tamano()" />`,
  styles: [`:host { display: inline-flex; line-height: 0; } img { display: block; }`]
})
export class LogoComponent {
  readonly tamano = input(40);
  readonly ancho = computed(() => Math.round((this.tamano() * 249) / 227));
}

// Logo horizontal (isotipo + "Cotizapp"). `claro` = variante para fondos oscuros
// (texto blanco, "app" turquesa claro). `tamano` = alto en px.
@Component({
  selector: "app-marca",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<img [src]="src()" [alt]="nombre()" [attr.width]="ancho()" [attr.height]="tamano()" />`,
  styles: [`:host { display: inline-flex; line-height: 0; } img { display: block; max-width: 100%; height: auto; }`]
})
export class MarcaComponent {
  readonly nombre = input.required<string>();
  readonly claro = input(false);
  readonly tamano = input(40);
  readonly src = computed(() => (this.claro() ? "marca/logo-horizontal-fondo-oscuro.svg" : "marca/logo-horizontal.svg"));
  readonly ancho = computed(() => Math.round((this.tamano() * ANCHO_LOGO) / ALTO_LOGO));
}
