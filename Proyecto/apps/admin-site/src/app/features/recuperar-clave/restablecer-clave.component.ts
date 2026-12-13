import { ChangeDetectionStrategy, Component, computed, inject, signal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { FormBuilder, ReactiveFormsModule, Validators } from "@angular/forms";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { firstValueFrom } from "rxjs";
import { CampoClaveComponent } from "../../shared/ui/campo-clave.component";
import { CargandoComponent } from "../../shared/ui/cargando.component";
import { RequisitosClaveComponent } from "../../shared/ui/requisitos-clave.component";
import { claveValidator, clavesIgualesValidator } from "../../shared/validacion/validadores";
import { PantallaAccesoComponent } from "../login/pantalla-acceso.component";
import { RecuperarClaveService } from "./recuperar-clave.service";
import { interpretarErrorRecuperacion } from "./recuperar-clave.util";

// /restablecer-clave?token=... (publica): el enlace del correo de
// recuperacion lo arma el backend con ADMIN_SITE_URL. Contrasena nueva +
// repetir, con la politica en vivo; al terminar vuelve al login con aviso.
@Component({
  selector: "app-restablecer-clave",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CampoClaveComponent, CargandoComponent, PantallaAccesoComponent, ReactiveFormsModule, RequisitosClaveComponent, RouterLink],
  templateUrl: "./restablecer-clave.component.html",
  styleUrls: ["../login/acceso.css"]
})
export class RestablecerClaveComponent {
  private readonly svc = inject(RecuperarClaveService);
  private readonly router = inject(Router);

  /** Token del enlace; vacio = el enlace llego incompleto (se corto al copiarlo). */
  readonly token = (inject(ActivatedRoute).snapshot.queryParamMap.get("token") ?? "").trim();
  readonly form = inject(FormBuilder).nonNullable.group(
    {
      clave: ["", [Validators.required, claveValidator]],
      confirmar: ["", [Validators.required]]
    },
    { validators: [clavesIgualesValidator] }
  );
  readonly clave = toSignal(this.form.controls.clave.valueChanges, { initialValue: "" });
  readonly enviando = signal(false);
  readonly error = signal<string | null>(null);
  /** El backend dijo ENLACE_INVALIDO (vencido, usado o adulterado): hay que pedir otro. */
  readonly enlaceInvalido = signal(false);
  readonly sinToken = computed(() => !this.token);

  async enviar(): Promise<void> {
    if (this.form.invalid || this.enviando() || !this.token) {
      this.form.markAllAsTouched();
      return;
    }
    this.enviando.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.svc.restablecer(this.token, this.form.controls.clave.value));
      await this.router.navigate(["/login"], { queryParams: { motivo: "clave-actualizada" } });
    } catch (err) {
      const e = interpretarErrorRecuperacion(err);
      if (e.codigo === "ENLACE_INVALIDO") this.enlaceInvalido.set(true);
      this.error.set(e.mensaje);
    } finally {
      this.enviando.set(false);
    }
  }
}
