import { Component, computed, inject, signal } from "@angular/core";
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from "@angular/router";
import { AuthService } from "../../core/auth/auth.service";
import { empresaSuspendida } from "../../core/auth/guards";
import { AvisosVentasService, textoBadgeVentas } from "../../core/proveedor/avisos-ventas.service";
import { DocumentoExigido, PanelProveedorService } from "../../core/proveedor/panel-proveedor.service";
import { SessionState } from "../../core/state/session.state";
import { DocumentosProveedorState, estadoRevision, revisionDe } from "./documentos.state";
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
// KAN-259: con la empresa en revision muestra el banner "Cuenta en revision"
// (desde 2026-12-12 con el progreso "X de 3 documentos aprobados"), solo las
// pestañas Documentos y Perfil de empresa, y no llama a /alertas/proveedor
// (el backend responde 403 PROVEEDOR_EN_REVISION).
// 2026-12-12 (hd-10): con la empresa suspendida (solicitud rechazada o cuenta
// suspendida) el backend responde 403 PROVEEDOR_SUSPENDIDO a todo salvo
// /auth/me. El marco muestra solo el aviso "Cuenta suspendida": sin pestañas,
// sin outlet (ni dashboard ni ninguna pestaña se crean) y sin pedir nada.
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
        @if (!enRevision() && !suspendida()) {
          <div class="acciones">
            <a routerLink="/proveedor/perfil" class="btn btn-secondary">Perfil de empresa</a>
            <a routerLink="/proveedor/asignar" class="btn btn-primary">Asignarme un producto</a>
          </div>
        }
      </div>
      @if (suspendida()) {
        <section class="aviso-cuenta suspendida" role="alert" aria-labelledby="titulo-suspendida" data-testid="aviso-suspendida">
          <p class="etiqueta">Cuenta suspendida</p>
          <h2 id="titulo-suspendida">Tu cuenta de proveedor no está activa</h2>
          <p>El equipo de Cotizapp rechazó la solicitud de tu empresa o suspendió la cuenta. Mientras esté así no puedes usar el panel: publicar ofertas, ver órdenes ni subir documentos.</p>
          <div class="pasos">
            <p class="pasos-titulo">¿Qué hago ahora?</p>
            <ul>
              <li>Revisa tu correo: ahí te contamos el motivo.</li>
              <li>Si crees que es un error o ya corregiste lo que faltaba, escríbenos para revisarla. Responde el correo que te enviamos o contacta al equipo de Cotizapp.</li>
              <li>Cuando reactivemos tu cuenta, vuelve a esta página y pulsa <strong>Revisar el estado de mi cuenta</strong>.</li>
            </ul>
          </div>
          <div class="revision-acciones">
            <button type="button" class="btn btn-secondary" [disabled]="revisando()" (click)="revisarEstado()">{{ revisando() ? "Revisando…" : "Revisar el estado de mi cuenta" }}</button>
            @if (avisoRevision(); as a) { <p class="aviso-revision" role="status">{{ a }}</p> }
          </div>
        </section>
      } @else {
        @if (enRevision()) {
          <section class="aviso-cuenta revision" aria-labelledby="titulo-revision" data-testid="banner-revision">
            <div class="revision-texto">
              <p class="etiqueta">Cuenta en revisión</p>
              <h2 id="titulo-revision">Estamos revisando tu empresa</h2>
              <p>Para vender en Cotizapp sube los <strong>tres documentos</strong>: inicio de actividades, resolución sanitaria y certificado de vigencia. El equipo de Cotizapp revisa cada uno y, cuando estén los tres aprobados y apruebe tu empresa, se abre el panel completo.</p>
              <p class="sub">Si rechazamos un documento verás el motivo en Documentos y te avisaremos por correo. Mientras tanto puedes completar tu perfil de empresa.</p>
              <div class="revision-acciones">
                <button type="button" class="btn btn-secondary" [disabled]="revisando()" (click)="revisarEstado()">{{ revisando() ? "Revisando…" : "Revisar si ya está aprobada" }}</button>
                @if (avisoRevision(); as a) { <p class="aviso-revision" role="status">{{ a }}</p> }
              </div>
            </div>
            <div class="progreso" data-testid="progreso-documentos">
              @if (resumenDocs(); as r) {
                <p class="progreso-titulo"><strong>{{ r.aprobados }} de {{ totalDocs() }}</strong> documentos aprobados</p>
                <div class="barra" role="progressbar" [attr.aria-valuenow]="r.aprobados" aria-valuemin="0" [attr.aria-valuemax]="totalDocs()" aria-label="Documentos aprobados">
                  <span [style.width.%]="totalDocs() ? (r.aprobados / totalDocs()) * 100 : 0"></span>
                </div>
                <ul class="lista-docs">
                  @for (d of docs.items() ?? []; track d.tipo) {
                    <li [attr.data-revision]="revisionDe(d)"><span class="punto" aria-hidden="true"></span><span>{{ d.nombre }}</span>&ngsp;<span class="estado-doc">{{ textoRevision(d) }}</span></li>
                  }
                </ul>
                @if (r.completo) { <p class="listo">Tus documentos están aprobados. Falta que el equipo apruebe tu empresa.</p> }
              } @else {
                <p class="progreso-titulo">Tus documentos</p>
                <p class="sub">Los tres deben quedar aprobados.</p>
              }
            </div>
          </section>
        }
        <nav class="pestanas" aria-label="Panel de proveedor">
          @for (p of pestanas(); track p.ruta) {
            <a [routerLink]="p.ruta" routerLinkActive="activa" [routerLinkActiveOptions]="{ exact: !!p.exacta }" ariaCurrentWhenActive="page">{{ p.etiqueta }}@if (p.badge === "ventas" && avisos.porPreparar()) { <span class="badge-numero" [attr.aria-label]="textoBadge(avisos.porPreparar())">{{ avisos.porPreparar() }}</span> }@if (p.plan) { <span class="plan" [title]="'Plan ' + p.plan + ' · vista previa'">{{ p.plan }}</span> }</a>
          }
        </nav>
        <router-outlet />
      }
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

    .aviso-cuenta { margin: 18px 0 0; padding: 20px 22px; max-width: 1100px; background: var(--color-card); border: 1px solid var(--color-divider); border-radius: var(--radius-lg); box-shadow: var(--shadow-card); color: var(--tinta); }
    .aviso-cuenta .etiqueta { display: inline-block; margin: 0 0 8px; padding: 3px 10px; border-radius: var(--radius-pill); font-size: 12px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; }
    .aviso-cuenta h2 { font-size: clamp(20px, 2.4vw, 24px); margin: 0 0 8px; }
    .aviso-cuenta p { margin: 0 0 8px; font-size: 14.5px; max-width: 72ch; }
    .aviso-cuenta .sub { color: var(--color-text-soft); font-size: 14px; }

    .revision { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(260px, 1fr); gap: 18px 28px; border-top: 4px solid var(--color-primary); }
    .revision .etiqueta { background: var(--color-crema); color: var(--tinta); }
    .progreso { background: var(--color-bg); border: 1px solid var(--color-divider); border-radius: var(--radius-md); padding: 14px 16px; align-self: start; }
    .progreso-titulo { font-size: 15px !important; margin: 0 0 8px !important; }
    .progreso-titulo strong { font-size: 18px; font-weight: 800; }
    .barra { height: 10px; border-radius: var(--radius-pill); background: var(--color-surface); overflow: hidden; margin-bottom: 12px; }
    .barra span { display: block; height: 100%; background: var(--color-ok); border-radius: inherit; transition: width .3s ease; }
    .lista-docs { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; font-size: 14px; }
    .lista-docs li { display: grid; grid-template-columns: 12px minmax(0, 1fr) auto; gap: 8px; align-items: center; }
    .lista-docs .punto { width: 10px; height: 10px; border-radius: 50%; background: var(--color-divider); }
    .lista-docs .estado-doc { font-size: 12.5px; font-weight: 700; color: var(--color-text-soft); white-space: nowrap; }
    .lista-docs li[data-revision="aprobado"] .punto { background: var(--color-ok); }
    .lista-docs li[data-revision="aprobado"] .estado-doc { color: #14664a; }
    .lista-docs li[data-revision="rechazado"] .punto { background: var(--color-accent-2); }
    .lista-docs li[data-revision="rechazado"] .estado-doc { color: var(--color-accent-2-800); }
    .lista-docs li[data-revision="pendiente"] .punto { background: var(--color-yellow); }
    .listo { margin: 12px 0 0 !important; font-size: 13.5px !important; font-weight: 600; color: #14664a; }

    .suspendida { border-top: 4px solid var(--color-accent-2); }
    .suspendida .etiqueta { background: var(--color-accent-2-100); color: var(--color-accent-2-800); }
    .pasos { margin: 12px 0 4px; padding: 12px 14px; background: var(--color-bg); border-radius: var(--radius-md); max-width: 78ch; }
    .pasos-titulo { font-weight: 700; margin: 0 0 6px !important; }
    .pasos ul { margin: 0; padding-left: 20px; display: grid; gap: 4px; font-size: 14px; }

    .revision-acciones { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 12px; }
    .revision-acciones .btn { min-height: 44px; }
    .revision-acciones .aviso-revision { margin: 0; font-size: 14px; font-weight: 600; }
    .pestanas { display: flex; gap: 14px; border-bottom: 1px solid var(--color-divider); margin: 18px 0 26px; overflow-x: auto; }
    .pestanas a { padding: 10px 0; color: var(--color-text-soft); text-decoration: none; font-size: 14px; border-bottom: 3px solid transparent; white-space: nowrap; }
    .pestanas .plan { margin-left: 6px; font-size: 10px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; padding: 1px 6px; border-radius: 999px; background: var(--color-crema); color: var(--tinta); vertical-align: 1px; }
    .pestanas a.activa { color: var(--color-accent-800); border-bottom-color: var(--color-accent); font-weight: 600; }
    @media (max-width: 760px) {
      .aviso-cuenta { padding: 16px; }
      .revision { grid-template-columns: 1fr; }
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
  /** 2026-12-12 (hd-10): empresa suspendida (solicitud rechazada o cuenta suspendida). */
  readonly suspendida = computed(() => empresaSuspendida(this.session));
  readonly docs = inject(DocumentosProveedorState);
  readonly resumenDocs = this.docs.resumen;
  readonly totalDocs = computed(() => this.docs.items()?.length ?? 3);
  readonly revisionDe = revisionDe;
  readonly textoRevision = (d: DocumentoExigido) => estadoRevision(revisionDe(d)).texto;
  readonly pestanas = computed(() => (this.enRevision() ? PESTANAS_PROVEEDOR_EN_REVISION : PESTANAS_PROVEEDOR));
  readonly revisando = signal(false);
  readonly avisoRevision = signal<string | null>(null);

  constructor() {
    this.cargarVerificacion();
  }

  private cargarVerificacion(): void {
    if (this.suspendida()) {
      // El backend no deja ver nada mas: ni alertas ni documentos.
      this.verificacion.set(verificacionCuenta("suspendida", null));
      return;
    }
    if (this.enRevision()) {
      this.verificacion.set(verificacionCuenta("en_revision", null));
      // Progreso del banner (la pestaña Documentos reutiliza esta misma carga).
      this.docs.limpiar();
      this.docs.cargar().catch(() => undefined);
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
      if (this.suspendida()) {
        this.avisoRevision.set("Tu cuenta sigue suspendida. Escríbenos para revisarla.");
        return;
      }
      if (this.enRevision()) {
        this.avisoRevision.set("Tu empresa sigue en revisión. Revisa que tus tres documentos estén subidos.");
        this.docs.cargar().catch(() => undefined);
        return;
      }
      this.cargarVerificacion();
      await this.router.navigateByUrl("/proveedor");
    } finally {
      this.revisando.set(false);
    }
  }
}
