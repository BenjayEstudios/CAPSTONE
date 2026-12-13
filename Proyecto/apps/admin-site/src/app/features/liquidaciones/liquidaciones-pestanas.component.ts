import { ChangeDetectionStrategy, Component, computed, inject } from "@angular/core";
import { IsActiveMatchOptions, RouterLink, RouterLinkActive } from "@angular/router";
import { etiquetaPendientes, PendientesService } from "../../core/navigation/pendientes.service";

const EXACTA: IsActiveMatchOptions = { paths: "exact", queryParams: "ignored", matrixParams: "ignored", fragment: "ignored" };

// Pestanas del modulo Liquidaciones (2026-12-12, contrato v2): la lista de
// liquidaciones y las solicitudes de deposito anticipado por aprobar. El
// contador sale de GET /admin/pendientes (clave `anticipos`), el mismo que
// usa el menu lateral; aca no se pide nada.
@Component({
  selector: "app-liquidaciones-pestanas",
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="pestanas" aria-label="Secciones de liquidaciones">
      <a routerLink="/liquidaciones" routerLinkActive="activa" [routerLinkActiveOptions]="exacta" ariaCurrentWhenActive="page" data-testid="pestana-liquidaciones">Liquidaciones</a>
      <a routerLink="/liquidaciones/solicitudes" routerLinkActive="activa" [routerLinkActiveOptions]="exacta" ariaCurrentWhenActive="page"
        data-testid="pestana-solicitudes" [attr.aria-label]="etiqueta()">
        Solicitudes de anticipo
        @if (pendientes() > 0) { <span class="contador" aria-hidden="true">{{ pendientes() > 99 ? "99+" : pendientes() }}</span> }
      </a>
    </nav>
  `,
  styles: `
    .pestanas { display: flex; flex-wrap: wrap; gap: 4px; margin: 0 0 18px; border-bottom: 1px solid var(--color-divider); }
    a { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 14px; font-size: 14px; font-weight: 600; color: var(--color-text-soft); text-decoration: none; border-bottom: 3px solid transparent; margin-bottom: -1px; }
    a:hover { color: var(--color-text); }
    a.activa { color: var(--color-text); border-bottom-color: var(--color-primary); }
    a:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
    .contador { min-width: 22px; padding: 1px 7px; font-size: 12px; font-weight: 700; text-align: center; border-radius: var(--radius-pill); background: var(--color-accent-2-100); color: var(--color-accent-2-800); }
  `
})
export class LiquidacionesPestanasComponent {
  private readonly conteos = inject(PendientesService).conteos;
  readonly exacta = EXACTA;
  readonly pendientes = computed(() => this.conteos()["anticipos"] ?? 0);
  readonly etiqueta = computed(() => {
    const n = this.pendientes();
    return n > 0 ? `Solicitudes de anticipo, ${etiquetaPendientes(n, "pendiente", "pendientes")}` : null;
  });
}
