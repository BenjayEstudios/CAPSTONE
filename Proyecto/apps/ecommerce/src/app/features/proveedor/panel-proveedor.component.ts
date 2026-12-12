import { Component, computed, inject, signal } from "@angular/core";
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from "@angular/router";
import { AuthService } from "../../core/auth/auth.service";
import { AvisosVentasService, textoBadgeVentas } from "../../core/proveedor/avisos-ventas.service";
import { PanelProveedorService } from "../../core/proveedor/panel-proveedor.service";
import { SessionState } from "../../core/state/session.state";
import { Verificacion, verificacionCuenta } from "./verificacion";

/** Pestañas del panel. Cada historia del proveedor (KAN-102 a 111) agrega la suya. */
/** plan: funcion de un plan pagado en vista previa (sin cobro ni gating todavia). */
/** badge "ventas": muestra cuantas ordenes hay por preparar (2026-12-12). */
export const PESTANAS_PROVEEDOR: Array<{ ruta: string; etiqueta: string; exacta?: boolean; plan?: string; badge?: "ventas" }> = [
  { ruta: "/proveedor", etiqueta: "Panel", exacta: true },
  { ruta: "/proveedor/productos", etiqueta: "Mis productos" },
  { ruta: "/proveedor/inventario", etiqueta: "Inventario", plan: "Empresa" },
  { ruta: "/proveedor/ventas", etiqueta: "Órdenes", badge: "ventas" },
  { ruta: "/proveedor/clientes", etiqueta: "Clientes" },
  { ruta: "/proveedor/calificaciones", etiqueta: "Calificaciones" },
  { ruta: "/proveedor/demanda", etiqueta: "Demanda" },
  { ruta: "/proveedor/cobertura", etiqueta: "Cobertura" },
  { ruta: "/proveedor/documentos", etiqueta: "Documentos" },
  { ruta: "/proveedor/liquidaciones", etiqueta: "Liquidaciones" },
  { ruta: "/proveedor/integraciones", etiqueta: "Integraciones" }
];

/**
 * KAN-259: pestañas del panel con la empresa en revision. Solo lo que el
 * backend le deja usar (documentos y perfil); proveedorEnRevisionGuard
 * redirige el resto a Documentos.
 */
export const PESTANAS_PROVEEDOR_EN_REVISION: typeof PESTANAS_PROVEEDOR = [
  { ruta: "/proveedor/documentos", etiqueta: "Documentos" },
  { ruta: "/proveedor/perfil", etiqueta: "Perfil de empresa" }
];

// Marco del panel del proveedor (KAN-101): franja con la empresa y las
// pestañas, como en el mockup del proveedor. Las pantallas van en el outlet.
// KAN-259: con la empresa en revision muestra el banner "Cuenta en revision",
// solo las pestañas Documentos y Perfil de empresa, y no llama a
// /alertas/proveedor (el backend responde 403 PROVEEDOR_EN_REVISION).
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
        @if (!enRevision()) {
          <div class="acciones">
            <a routerLink="/proveedor/perfil" class="btn btn-secondary">Perfil de empresa</a>
            <a routerLink="/proveedor/asignar" class="btn btn-primary">Asignarme un producto</a>
          </div>
        }
      </div>
      @if (enRevision()) {
        <section class="revision" aria-labelledby="titulo-revision" data-testid="banner-revision">
          <p class="etiqueta">Cuenta en revisión</p>
          <h2 id="titulo-revision">Estamos revisando tu empresa</h2>
          <p>Para vender en Cotizapp sube los <strong>tres documentos</strong> que pedimos: carpeta tributaria, resolución sanitaria y certificado de vigencia. El equipo de Cotizapp revisa cada uno y, cuando apruebe tu empresa, se abre el panel completo para publicar tus ofertas.</p>
          <p class="sub">Mientras tanto puedes completar tu perfil de empresa. Si rechazamos un documento, aquí verás el motivo para que subas uno nuevo.</p>
          <div class="revision-acciones">
            <button type="button" class="btn btn-secondary" [disabled]="revisando()" (click)="revisarEstado()">{{ revisando() ? "Revisando…" : "Revisar si ya está aprobada" }}</button>
            @if (avisoRevision(); as a) { <p class="aviso-revision" role="status">{{ a }}</p> }
          </div>
        </section>
      }
      <nav class="pestanas" aria-label="Panel de proveedor">
        @for (p of pestanas(); track p.ruta) {
          <a [routerLink]="p.ruta" routerLinkActive="activa" [routerLinkActiveOptions]="{ exact: !!p.exacta }" ariaCurrentWhenActive="page">{{ p.etiqueta }}@if (p.badge === "ventas" && avisos.porPreparar()) { <span class="badge-numero" [attr.aria-label]="textoBadge(avisos.porPreparar())">{{ avisos.porPreparar() }}</span> }@if (p.plan) { <span class="plan" [title]="'Plan ' + p.plan + ' · vista previa'">{{ p.plan }}</span> }</a>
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
    .revision { margin: 18px 0 0; padding: 18px 20px; max-width: 860px; background: var(--color-crema); border: 1px solid color-mix(in srgb, var(--tinta) 14%, transparent); border-left: 6px solid var(--color-accent-2); border-radius: var(--radius-lg); color: var(--tinta); }
    .revision .etiqueta { margin: 0 0 4px; font-size: 12px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: var(--color-accent-2-800); }
    .revision h2 { font-size: clamp(20px, 2.4vw, 24px); margin: 0 0 8px; }
    .revision p { margin: 0 0 8px; font-size: 14.5px; max-width: 72ch; }
    .revision .sub { color: color-mix(in srgb, var(--tinta) 80%, transparent); font-size: 14px; }
    .revision-acciones { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 12px; }
    .revision-acciones .btn { min-height: 44px; }
    .revision-acciones .aviso-revision { margin: 0; font-size: 14px; font-weight: 600; }
    .pestanas { display: flex; gap: 14px; border-bottom: 1px solid var(--color-divider); margin: 18px 0 26px; overflow-x: auto; }
    .pestanas a { padding: 10px 0; color: var(--color-text-soft); text-decoration: none; font-size: 14px; border-bottom: 3px solid transparent; white-space: nowrap; }
    .pestanas .plan { margin-left: 6px; font-size: 10px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; padding: 1px 6px; border-radius: 999px; background: var(--color-crema); color: var(--tinta); vertical-align: 1px; }
    .pestanas a.activa { color: var(--color-accent-800); border-bottom-color: var(--color-accent); font-weight: 600; }
    @media (max-width: 640px) {
      .revision { padding: 16px; }
      .revision-acciones .btn { width: 100%; }
    }
  `
})
export class PanelProveedorComponent {
  readonly session = inject(SessionState);
  /** Badge de Ordenes (2026-12-12). */
  readonly avisos = inject(AvisosVentasService);
  readonly textoBadge = textoBadgeVentas;
  private readonly panel = inject(PanelProveedorService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  /** Estado real de la cuenta segun sus documentos (GET /alertas/proveedor). */
  readonly verificacion = signal<Verificacion | null>(null);
  /** KAN-259: empresa en revision (sale de la sesion, refrescada con /auth/me). */
  readonly enRevision = this.session.enRevision;
  readonly pestanas = computed(() => (this.enRevision() ? PESTANAS_PROVEEDOR_EN_REVISION : PESTANAS_PROVEEDOR));
  readonly revisando = signal(false);
  readonly avisoRevision = signal<string | null>(null);

  constructor() {
    this.cargarVerificacion();
  }

  private cargarVerificacion(): void {
    if (this.enRevision()) {
      this.verificacion.set(verificacionCuenta("en_revision", null));
      return;
    }
    this.panel.alertas().then(
      (a) => this.verificacion.set(verificacionCuenta("activa", a.documentos)),
      () => this.verificacion.set(null)
    );
  }

  /** Vuelve a leer /auth/me: si ya aprobaron la empresa, abre el panel completo. */
  async revisarEstado(): Promise<void> {
    if (this.revisando()) return;
    this.revisando.set(true);
    this.avisoRevision.set(null);
    try {
      const vigente = await this.auth.refrescarSesion();
      if (!vigente) {
        await this.router.navigateByUrl("/ingresar");
        return;
      }
      if (this.enRevision()) {
        this.avisoRevision.set("Tu empresa sigue en revisión. Revisa que tus tres documentos estén subidos.");
        return;
      }
      this.cargarVerificacion();
      await this.router.navigateByUrl("/proveedor");
    } finally {
      this.revisando.set(false);
    }
  }
}
