import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { tonoEstado } from "./ordenes.util";

// Chip de estado de ordenes, envios, pagos, documentos y reembolsos
// (2026-12-12). Un mismo estado tiene siempre el mismo color en todo el
// panel: el tono sale de TONO_ESTADO (ordenes.util.ts), no de cada pantalla.
// El texto siempre va escrito: el color nunca es la unica senal.
@Component({
  selector: "app-chip-estado",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="chip" [class]="'chip tono-' + tono()"><span class="punto" aria-hidden="true"></span>{{ texto() }}</span>`,
  styles: [
    `
      :host { display: inline-flex; }
      .chip {
        display: inline-flex; align-items: center; gap: 6px; white-space: nowrap;
        font-size: 12px; font-weight: 700; line-height: 1.2; padding: 4px 10px 4px 8px; border-radius: var(--radius-pill);
        background: var(--color-surface); color: var(--color-text);
      }
      .punto { width: 7px; height: 7px; border-radius: 50%; background: currentColor; flex: none; }
      .tono-espera { background: var(--color-crema); color: #6b4a12; }
      .tono-pagado { background: var(--color-primary-100); color: var(--color-primary-600); }
      .tono-proceso { background: var(--color-accent-100); color: var(--color-accent-800); }
      .tono-camino { background: color-mix(in srgb, var(--color-menta) 55%, white); color: var(--color-text); }
      .tono-exito { background: var(--color-ok-100); color: var(--color-ok-800); }
      .tono-alerta { background: var(--color-accent-2-100); color: var(--color-accent-2-800); }
      .tono-cerrado { background: var(--color-surface); color: var(--color-text-soft); }
      .tono-cerrado .punto { background: transparent; border: 1.5px solid currentColor; }
    `
  ]
})
export class ChipEstadoComponent {
  /** Codigo del estado (pagada, por_despachar, aceptado, devuelto...). */
  readonly estado = input.required<string>();
  /** Etiqueta visible en es-CL. */
  readonly texto = input.required<string>();
  readonly tono = computed(() => tonoEstado(this.estado()));
}
