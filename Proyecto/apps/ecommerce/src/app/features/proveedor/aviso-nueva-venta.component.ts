import { Component, effect, inject, untracked } from "@angular/core";
import { Router } from "@angular/router";
import { AvisosVentasService } from "../../core/proveedor/avisos-ventas.service";

const DURACION_MS = 20_000;

// Aviso de nueva orden del proveedor (2026-12-12): aparece abajo a la derecha
// cuando AvisosVentasService detecta una venta pagada nueva. Se anuncia por
// el lector de pantalla (role="status"), se cierra solo a los 20 s o con
// "Cerrar", y "Ver orden" abre el detalle.
@Component({
  selector: "app-aviso-nueva-venta",
  standalone: true,
  template: `
    <div class="region" role="status" aria-live="polite">
      @if (avisos.aviso(); as a) {
        <div class="aviso" data-testid="aviso-nueva-venta">
          <p class="titulo">{{ a.nuevas > 1 ? a.nuevas + " órdenes nuevas" : "Nueva orden" }}</p>
          <p class="texto"><strong>{{ a.folio }}</strong> de {{ a.cliente }}{{ a.nuevas > 1 ? " y otras" : "" }}. Prepárala desde Órdenes.</p>
          <div class="botones">
            <button type="button" class="btn btn-primary" (click)="ver(a.envioId)">Ver orden</button>
            <button type="button" class="btn btn-secondary" (click)="avisos.cerrarAviso()">Cerrar</button>
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    .region { position: fixed; right: 16px; bottom: 16px; z-index: 50; max-width: min(360px, calc(100vw - 32px)); }
    .aviso { padding: 14px 16px; background: var(--tinta); color: #fff; border-radius: var(--radius-lg); box-shadow: 0 10px 30px rgba(11, 61, 92, .28); border-left: 6px solid var(--color-menta); }
    .titulo { margin: 0 0 2px; font-size: 12px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: var(--color-menta); }
    .texto { margin: 0 0 10px; font-size: 14.5px; }
    .botones { display: flex; gap: 8px; flex-wrap: wrap; }
    .botones .btn { min-height: 44px; }
    .botones .btn-secondary { background: transparent; color: #fff; border-color: rgba(255, 255, 255, .45); }
    .botones .btn-secondary:hover { background: rgba(255, 255, 255, .12); }
    .botones .btn:focus-visible { outline-color: var(--color-menta); }
    @media (max-width: 480px) { .region { left: 16px; right: 16px; max-width: none; } .botones .btn { flex: 1; } }
  `
})
export class AvisoNuevaVentaComponent {
  readonly avisos = inject(AvisosVentasService);
  private readonly router = inject(Router);
  private cierre: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const a = this.avisos.aviso();
      untracked(() => {
        if (this.cierre) clearTimeout(this.cierre);
        this.cierre = a ? setTimeout(() => this.avisos.cerrarAviso(), DURACION_MS) : null;
      });
    });
  }

  ver(envioId: number): void {
    this.avisos.cerrarAviso();
    void this.router.navigate(["/proveedor/ventas", envioId]);
  }
}
