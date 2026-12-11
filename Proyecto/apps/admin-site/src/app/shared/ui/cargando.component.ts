import { booleanAttribute, ChangeDetectionStrategy, Component, computed, input } from "@angular/core";

// Indicador de carga con el isotipo de Cotizapp (KAN-260, opción "La C que
// gira"). Las piezas son las de docs/diseno/logo/isotipo.svg (viewBox
// 0 0 249 227): las líneas de velocidad y las ruedas quedan quietas, la C gira
// sobre el centro de su arco exterior (162, 94.5) y el check late. El SVG va en
// línea para no pedir nada a la red mientras la app espera otra respuesta.
// La misma pieza vive en apps/ecommerce/src/app/shared/cargando/cargando.component.ts.
//
// Tamaños:
// - "pagina" (72 px de alto): carga de una página o sección, con el texto
//   debajo. Es una región role="status"; sin texto anuncia "Cargando…" solo
//   para lectores de pantalla.
// - "mini" (20 px): con texto, una línea de estado (ícono + texto al lado).
//   Sin texto es decorativo (aria-hidden): va dentro de un botón en espera,
//   junto a su etiqueta ("Guardando…"), que ya dice lo que pasa.
// Bajo 64 px el isotipo va sin líneas de velocidad (docs/diseno/IDENTIDAD-VISUAL.md).
// `sobreOscuro`: la C y las ruedas en blanco (fondo petróleo o botón turquesa).

export type TamanoCargando = "pagina" | "mini";

const ALTO: Record<TamanoCargando, number> = { pagina: 72, mini: 20 };

@Component({
  selector: "app-cargando",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    "[class.pagina]": "tamano() === 'pagina'",
    "[class.mini]": "tamano() === 'mini'",
    "[class.sobre-oscuro]": "sobreOscuro()",
    "[attr.role]": "decorativo() ? null : 'status'",
    "[attr.aria-live]": "decorativo() ? null : 'polite'",
    "[attr.aria-hidden]": "decorativo() ? 'true' : null"
  },
  template: `
    <svg class="isotipo" viewBox="0 0 249 227" [attr.width]="ancho()" [attr.height]="alto()" aria-hidden="true" focusable="false">
      @if (tamano() === "pagina") {
        <path class="linea" fill="#F6D29A" d="M11 55.5L61.29 55.5A108 108 0 0 0 55.35 77.5L11 77.5A11 11 0 0 1 11 55.5Z" />
        <path class="linea" fill="#9BE7DB" d="M19 93.5L54 93.5A108 108 0 0 0 56.06 115.5L19 115.5A11 11 0 0 1 19 93.5Z" />
        <path class="linea" fill="#1FA6A0" d="M42 130.5L60.18 130.5A108 108 0 0 0 70.9 152.5L42 152.5A11 11 0 0 1 42 130.5Z" />
      }
      <path class="c" stroke-width="18" stroke-linejoin="round" d="M220.72 32.35A85.5 85.5 0 1 0 219.15 158.09L201.03 154.11A67 67 0 1 1 200.44 39.53Z" />
      <path class="check" fill="none" stroke-width="27" stroke-linecap="round" stroke-linejoin="round" d="M159 93.5L185.5 120L236.5 69" />
      <circle class="rueda" cx="128.5" cy="211.5" r="15.5" />
      <circle class="rueda" cx="191" cy="211.5" r="15.5" />
    </svg>
    @if (texto()) {
      <span class="texto">{{ texto() }}</span>
    } @else if (!decorativo()) {
      <span class="oculto-visual">Cargando…</span>
    }
  `,
  styles: `
    :host { --cargando-tinta: #0b3c5d; --cargando-check: #1fa6a0; color: var(--color-text-soft, #4d6f80); }
    :host(.sobre-oscuro) { --cargando-tinta: #fff; color: rgba(255, 255, 255, .85); }
    /* En un botón turquesa el check turquesa claro casi no se ve: va en aqua, el color "destacado sobre oscuro" de la paleta. */
    :host(.sobre-oscuro.mini) { --cargando-check: #9be7db; }

    :host(.pagina) { display: flex; flex-direction: column; align-items: center; gap: 14px; padding-block: 40px; text-align: center; font-size: 15px; }
    :host(.mini) { display: inline-flex; align-items: center; gap: 8px; vertical-align: middle; font-size: 14px; }

    .isotipo { display: block; flex: none; overflow: visible; }
    .c { fill: var(--cargando-tinta); stroke: var(--cargando-tinta); transform-box: view-box; transform-origin: 162px 94.5px; animation: gira 1.2s cubic-bezier(.6, .1, .4, .9) infinite; }
    .check { stroke: var(--cargando-check); transform-box: fill-box; transform-origin: center; animation: late 1.2s ease-in-out infinite; }
    .rueda { fill: var(--cargando-tinta); }
    .texto { max-width: 46ch; }
    .oculto-visual { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }

    @keyframes gira { to { transform: rotate(360deg); } }
    @keyframes late { 0%, 100% { transform: scale(.85); opacity: .6; } 50% { transform: scale(1); opacity: 1; } }

    @media (prefers-reduced-motion: reduce) {
      .c, .check { animation: none; }
    }
  `
})
export class CargandoComponent {
  readonly tamano = input<TamanoCargando>("pagina");
  readonly texto = input("");
  readonly sobreOscuro = input(false, { transform: booleanAttribute });

  /** Mini sin texto: adorno de un botón cuya etiqueta ya dice que está en espera. */
  readonly decorativo = computed(() => this.tamano() === "mini" && !this.texto());
  readonly alto = computed(() => ALTO[this.tamano()]);
  readonly ancho = computed(() => Math.round((this.alto() * 249) / 227));
}
