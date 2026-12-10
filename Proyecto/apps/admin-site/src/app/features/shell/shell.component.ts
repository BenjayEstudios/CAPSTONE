import { Component, computed, inject, signal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { ActivatedRoute, Router, RouterLink, RouterLinkActive, RouterOutlet } from "@angular/router";
import { AuthService } from "../../core/auth/auth.service";
import { PARAM_SIN_PERMISO } from "../../core/auth/guards";
import { BRAND } from "../../core/config/brand";
import { MODULOS } from "../../core/navigation/modulos.config";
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
