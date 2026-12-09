import { Component, effect, inject, input, signal } from "@angular/core";
import { EnvioOrden } from "../../core/models/checkout.models";
import { ETIQUETAS_COURIER, SeguimientoEnvio } from "../../core/models/seguimiento.models";
import { SeguimientoService } from "../../core/pedidos/seguimiento.service";

/**
 * Solo se consulta el seguimiento de un envio de despacho ya despachado o
 * entregado que se creo en el courier. Con `courier: null` (el detalle dice que
 * no fue por courier) no se pide nada: antes cada envio sin courier dejaba un
 * 404 en la consola. Sin el campo (backend anterior) se consulta igual.
 */
export const aplicaSeguimiento = (e: Pick<EnvioOrden, "modalidad" | "estado" | "courier">) =>
  e.modalidad === "despacho" && (e.estado === "despachado" || e.estado === "entregado") && e.courier !== null;

// Codigo y estado del courier de un envio (KAN-215). No muestra nada si el
// envio no fue por courier o si falla la consulta (no es critico).
@Component({
  selector: "app-seguimiento-courier",
  standalone: true,
  template: `
    @if (seguimiento(); as s) {
      <p class="courier" role="status">
        <strong>Courier: {{ etiqueta(s) }}</strong>
        <span>Código de seguimiento <code>{{ s.codigoSeguimiento }}</code></span>
        @if (s.etiquetaUrl) { <a [href]="s.etiquetaUrl" target="_blank" rel="noopener">Etiqueta</a> }
      </p>
    }
  `,
  styles: `
    .courier { display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: baseline; margin: 10px 0 0; padding: 8px 10px;
      border: 1px solid var(--color-divider); border-radius: var(--radius-md, 8px); font-size: 14px; }
    .courier span { color: var(--color-text-soft); }
  `
})
export class SeguimientoCourierComponent {
  private readonly svc = inject(SeguimientoService);
  readonly envio = input.required<EnvioOrden>();
  readonly seguimiento = signal<SeguimientoEnvio | null>(null);

  constructor() {
    effect(
      () => {
        const e = this.envio();
        this.seguimiento.set(null);
        if (!aplicaSeguimiento(e)) return;
        this.svc.obtener(e.id).then(
          (s) => this.seguimiento.set(s),
          () => this.seguimiento.set(null)
        );
      },
      { allowSignalWrites: true }
    );
  }

  etiqueta(s: SeguimientoEnvio): string {
    return ETIQUETAS_COURIER[s.estado] ?? ETIQUETAS_COURIER.desconocido;
  }
}
