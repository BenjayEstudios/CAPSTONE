import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { evaluarClave } from "@cotizapp/reglas-cuenta";

// Indicador en vivo de la politica de contrasena: lista cada requisito de
// evaluarClave() (las mismas reglas que valida el backend) con su estado.
// El estado no depende solo del color: lleva icono (check o circulo) y el
// texto "cumplido"/"pendiente" para lectores de pantalla.
@Component({
  selector: "app-requisitos-clave",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="titulo" [id]="idLista() + '-titulo'">La contraseña debe tener:</p>
    <ul class="lista" [id]="idLista()" [attr.aria-labelledby]="idLista() + '-titulo'" aria-live="polite">
      @for (r of requisitos(); track r.codigo) {
        <li [class.cumple]="r.cumple" [attr.data-codigo]="r.codigo">
          @if (r.cumple) {
            <svg class="icono" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          } @else {
            <svg class="icono" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false">
              <circle cx="12" cy="12" r="7.5" />
            </svg>
          }
          <span>{{ r.texto }}</span>
          <span class="oculto-visual">: {{ r.cumple ? "cumplido" : "pendiente" }}</span>
        </li>
      }
    </ul>
  `,
  styles: `
    :host { display: block; padding: 12px 14px; border-radius: var(--radius-md); background: var(--color-surface); border: 1px solid var(--color-divider); }
    .titulo { margin: 0 0 6px; font-size: 13px; font-weight: 700; color: var(--color-text); }
    .lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
    li { display: flex; align-items: center; gap: 8px; font-size: 13px; line-height: 1.35; color: var(--color-text-soft); }
    li.cumple { color: var(--color-ok); font-weight: 600; }
    .icono { flex: none; }
    .oculto-visual { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
  `
})
export class RequisitosClaveComponent {
  /** Valor actual del campo de contrasena. */
  readonly clave = input<string>("");
  /** id de la lista, para aria-describedby del input. */
  readonly idLista = input<string>("requisitos-clave");

  readonly requisitos = computed(() => evaluarClave(this.clave() ?? ""));
  readonly cumpleTodo = computed(() => this.requisitos().every((r) => r.cumple));
}
