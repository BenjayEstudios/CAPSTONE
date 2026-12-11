import { Component, inject, signal } from "@angular/core";
import { RouterLink, RouterLinkActive, RouterOutlet } from "@angular/router";
import { PanelProveedorService } from "../../core/proveedor/panel-proveedor.service";
import { SessionState } from "../../core/state/session.state";
import { Verificacion, verificacionCuenta } from "./verificacion";

/** Pestañas del panel. Cada historia del proveedor (KAN-102 a 111) agrega la suya. */
/** plan: funcion de un plan pagado en vista previa (sin cobro ni gating todavia). */
export const PESTANAS_PROVEEDOR: Array<{ ruta: string; etiqueta: string; exacta?: boolean; plan?: string }> = [
  { ruta: "/proveedor", etiqueta: "Panel", exacta: true },
  { ruta: "/proveedor/productos", etiqueta: "Mis productos" },
  { ruta: "/proveedor/inventario", etiqueta: "Inventario", plan: "Empresa" },
  { ruta: "/proveedor/ventas", etiqueta: "Órdenes" },
  { ruta: "/proveedor/clientes", etiqueta: "Clientes" },
  { ruta: "/proveedor/calificaciones", etiqueta: "Calificaciones" },
  { ruta: "/proveedor/demanda", etiqueta: "Demanda" },
  { ruta: "/proveedor/cobertura", etiqueta: "Cobertura" },
  { ruta: "/proveedor/documentos", etiqueta: "Documentos" },
  { ruta: "/proveedor/liquidaciones", etiqueta: "Liquidaciones" },
  { ruta: "/proveedor/integraciones", etiqueta: "Integraciones" }
];

// Marco del panel del proveedor (KAN-101): franja con la empresa y las
// pestañas, como en el mockup del proveedor. Las pantallas van en el outlet.
@Component({
  selector: "app-panel-proveedor",
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="contenedor marco">
      <p class="franja">Panel de proveedor · <strong>{{ session.usuario()?.organizacion?.nombre }}</strong>@if (verificacion(); as v) { · <span [class.aviso]="v.tono === 'aviso'">{{ v.texto }}</span> }</p>
      <div class="titulo">
        <div>
          <h1>Cotizapp <span>para distribuidores</span></h1>
          <p>Publica tus precios, despacha y cobra en un solo lugar.</p>
        </div>
        <div class="acciones">
          <a routerLink="/proveedor/perfil" class="btn btn-secondary">Perfil de empresa</a>
          <a routerLink="/proveedor/asignar" class="btn btn-primary">Asignarme un producto</a>
        </div>
      </div>
      <nav class="pestanas" aria-label="Panel de proveedor">
        @for (p of pestanas; track p.ruta) {
          <a [routerLink]="p.ruta" routerLinkActive="activa" [routerLinkActiveOptions]="{ exact: !!p.exacta }" ariaCurrentWhenActive="page">{{ p.etiqueta }}@if (p.plan) { <span class="plan" [title]="'Plan ' + p.plan + ' · vista previa'">{{ p.plan }}</span> }</a>
        }
      </nav>
      <router-outlet />
    </div>
  `,
  styles: `
    .marco { padding-block: 18px 64px; }
    .franja { font-size: 12px; letter-spacing: .04em; color: var(--color-text-soft); margin: 0 0 14px; }
    .franja strong { color: var(--color-text); }
    .franja .aviso { color: var(--color-accent-2-800); font-weight: 600; }
    .titulo { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; flex-wrap: wrap; }
    .acciones { display: flex; gap: 10px; flex-wrap: wrap; }
    .titulo h1 { font-size: clamp(26px, 3.4vw, 36px); margin: 0; }
    .titulo h1 span { font-weight: 400; color: var(--color-text-soft); font-size: .6em; margin-left: 6px; }
    .titulo p { margin: 4px 0 0; color: var(--color-text-soft); font-size: 14px; }
    .pestanas { display: flex; gap: 14px; border-bottom: 1px solid var(--color-divider); margin: 18px 0 26px; overflow-x: auto; }
    .pestanas a { padding: 10px 0; color: var(--color-text-soft); text-decoration: none; font-size: 14px; border-bottom: 3px solid transparent; white-space: nowrap; }
    .pestanas .plan { margin-left: 6px; font-size: 10px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; padding: 1px 6px; border-radius: 999px; background: var(--color-crema); color: var(--tinta); vertical-align: 1px; }
    .pestanas a.activa { color: var(--color-accent-800); border-bottom-color: var(--color-accent); font-weight: 600; }
  `
})
export class PanelProveedorComponent {
  readonly session = inject(SessionState);
  private readonly panel = inject(PanelProveedorService);
  /** Estado real de la cuenta segun sus documentos (GET /alertas/proveedor). Quien entra al panel tiene la cuenta activa. */
  readonly verificacion = signal<Verificacion | null>(null);

  constructor() {
    this.panel.alertas().then(
      (a) => this.verificacion.set(verificacionCuenta("activa", a.documentos)),
      () => this.verificacion.set(null)
    );
  }
  readonly pestanas = PESTANAS_PROVEEDOR;
}
