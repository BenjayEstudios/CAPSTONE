import { ChangeDetectionStrategy, Component, ElementRef, inject, input, signal, ViewEncapsulation } from "@angular/core";

// Mismo componente que apps/admin-site/src/app/shared/ui/campo-clave (son apps
// Angular separadas, sin libreria compartida).
// Campo de contrasena con boton "ojito" para mostrarla u ocultarla. Envuelve
// el <input type="password"> del formulario (que conserva su formControlName,
// id, autocomplete y validaciones) y solo le cambia el `type`:
//
//   <app-campo-clave para="clave">
//     <input id="clave" class="input" type="password" formControlName="clave" />
//   </app-campo-clave>
//
// `para` es el id del input: lo usa aria-controls del boton.
@Component({
  selector: "app-campo-clave",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { class: "campo-clave" },
  template: `
    <ng-content />
    <button
      type="button"
      class="campo-clave-ojito"
      [attr.aria-label]="visible() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
      [attr.aria-pressed]="visible()"
      [attr.aria-controls]="para()"
      [attr.title]="visible() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
      (click)="alternar()"
    >
      @if (visible()) {
        <!-- Ojo tachado: la contrasena esta a la vista; al pulsar se oculta -->
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
          <path d="M10.6 6.1A10.4 10.4 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3 3.6" />
          <path d="M6.4 7.6C3.9 9.2 2.5 12 2.5 12s3.5 6 9.5 6a9.7 9.7 0 0 0 4.6-1.1" />
          <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
          <path d="M3 3l18 18" />
        </svg>
      } @else {
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
          <path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      }
    </button>
  `,
  styles: `
    .campo-clave { position: relative; display: block; }
    .campo-clave > input { width: 100%; min-height: 44px; padding-right: 52px; }
    .campo-clave-ojito {
      position: absolute; top: 50%; right: 3px; transform: translateY(-50%);
      display: inline-flex; align-items: center; justify-content: center;
      width: 44px; height: 44px; padding: 0; border: 0; border-radius: var(--radius-md, 14px);
      background: transparent; color: var(--color-text-soft, #4d6f80); cursor: pointer;
    }
    .campo-clave-ojito:hover { color: var(--color-primary, #4f8a80); background: var(--color-primary-100, rgba(19, 138, 128, 0.12)); }
    .campo-clave-ojito:focus-visible { outline: 2px solid var(--color-primary, #4f8a80); outline-offset: -2px; }
    .campo-clave-ojito[aria-pressed="true"] { color: var(--color-primary, #4f8a80); }
  `
})
export class CampoClaveComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** id del input que controla el boton (aria-controls). */
  readonly para = input.required<string>();
  /** true = la contrasena se ve en texto plano. */
  readonly visible = signal(false);

  alternar(): void {
    const campo = this.host.nativeElement.querySelector<HTMLInputElement>("input");
    if (!campo) return;
    const mostrar = !this.visible();
    campo.type = mostrar ? "text" : "password";
    this.visible.set(mostrar);
  }
}
