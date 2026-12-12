import { Component, computed, inject, signal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { ActivatedRoute, Router, RouterLink, RouterLinkActive, RouterOutlet } from "@angular/router";
import { AuthService } from "../../core/auth/auth.service";
import { PARAM_SIN_PERMISO } from "../../core/auth/guards";
import { BRAND } from "../../core/config/brand";
import { ModuloAdmin, MODULOS } from "../../core/navigation/modulos.config";
import { etiquetaPendientes, PendientesService, textoBadge } from "../../core/navigation/pendientes.service";
import { SessionState } from "../../core/state/session.state";
import { MarcaComponent } from "../../shared/ui/marca.component";
import { OndasComponent } from "../../shared/ui/ondas.component";

// Layout compartido: sidebar azul marino (marca, modulos filtrados por
// permisos, usuario y cerrar sesion) + contenido.
@Component({
  selector: "app-shell",
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MarcaComponent, OndasComponent],
  templateUrl: "./shell.component.html",
  styleUrl: "./shell.component.css"
})
export class ShellComponent {
  private readonly session = inject(SessionState);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap);
  private readonly pendientes = inject(PendientesService);

  readonly brand = BRAND;
  /**
   * Aviso cuando permisoGuard devolvio al inicio por falta de permiso
   * (?sinPermiso=<seccion>): nombra la seccion en vez de redirigir en silencio.
   */
  readonly avisoSinPermiso = computed(() => {
    const seccion = this.query()?.get(PARAM_SIN_PERMISO);
    if (!seccion) return null;
    const nombre = MODULOS.find((m) => m.path === seccion)?.label ?? "esa sección";
    return `No tienes permiso para entrar a «${nombre}». Te dejamos en el inicio; si lo necesitas, pide acceso a un administrador.`;
  });
  readonly usuario = this.session.usuario;
  readonly menuAbierto = signal(false);
  /** Inicial del nombre para el avatar del header. */
  readonly inicial = computed(() => (this.usuario()?.nombre ?? "?").trim().charAt(0) || "?");
  readonly modulos = computed(() => MODULOS.filter((m) => m.permiso === null || this.session.tienePermiso(m.permiso)));
  /** Sin ninguna seccion con permiso (solo queda el Dashboard, que es siempre visible). */
  readonly sinSecciones = computed(() => this.modulos().every((m) => m.permiso === null));
  /** Badge de pendientes por modulo (solo si hay al menos uno). */
  readonly badges = computed(() => {
    const c = this.pendientes.conteos();
    const r: Record<string, { texto: string; etiqueta: string }> = {};
    for (const m of this.modulos()) {
      const n = m.pendiente ? c[m.pendiente.clave] : undefined;
      if (m.pendiente && n !== undefined && n > 0) {
        r[m.path] = { texto: textoBadge(n), etiqueta: etiquetaPendientes(n, m.pendiente.uno, m.pendiente.varios) };
      }
    }
    return r;
  });

  constructor() {
    this.pendientes.iniciar();
  }

  /** Nombre accesible del enlace: "Moderación, 3 casos abiertos". */
  etiquetaEnlace(m: ModuloAdmin): string | null {
    const b = this.badges()[m.path];
    return b ? `${m.label}, ${b.etiqueta}` : null;
  }

  readonly fecha = new Date().toLocaleDateString("es-CL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  });

  cerrarAviso(): void {
    void this.router.navigate([], { queryParams: { [PARAM_SIN_PERMISO]: null }, queryParamsHandling: "merge", replaceUrl: true });
  }

  cerrarSesion(): void {
    this.auth.logout();
    void this.router.navigate(["/login"]);
  }
}
