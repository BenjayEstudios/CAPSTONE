import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { FormBuilder, ReactiveFormsModule, Validators } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { firstValueFrom } from "rxjs";
import { CargandoComponent } from "../../shared/ui/cargando.component";
import { PantallaAccesoComponent } from "../login/pantalla-acceso.component";
import { RecuperarClaveService } from "./recuperar-clave.service";
import { interpretarErrorRecuperacion, MENSAJE_ENLACE_ENVIADO } from "./recuperar-clave.util";

// /recuperar-clave (publica): pide el correo y el backend manda el enlace
// para crear una contrasena nueva. La respuesta es siempre la misma, exista o
// no la cuenta, para no revelar que correos estan registrados.
@Component({
  selector: "app-recuperar-clave",
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CargandoComponent, PantallaAccesoComponent, ReactiveFormsModule, RouterLink],
  templateUrl: "./recuperar-clave.component.html",
  styleUrls: ["../login/acceso.css"]
})
export class RecuperarClaveComponent {
  private readonly svc = inject(RecuperarClaveService);

  readonly mensajeEnviado = MENSAJE_ENLACE_ENVIADO;
  readonly form = inject(FormBuilder).nonNullable.group({
    email: ["", [Validators.required, Validators.email]]
  });
  readonly enviando = signal(false);
  readonly enviado = signal(false);
  readonly error = signal<string | null>(null);

  async enviar(): Promise<void> {
    // Un correo pegado con espacios alrededor no debe fallar la validacion.
    const email = this.form.controls.email;
    if (email.value !== email.value.trim()) email.setValue(email.value.trim());
    if (this.form.invalid || this.enviando()) {
      this.form.markAllAsTouched();
      return;
    }
    this.enviando.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.svc.solicitar(this.form.controls.email.value.trim()));
      this.enviado.set(true);
    } catch (err) {
      const e = interpretarErrorRecuperacion(err);
      this.error.set(e.codigo === "VALIDACION" ? "Ingresa un correo válido." : e.mensaje);
    } finally {
      this.enviando.set(false);
    }
  }

  /** Volver al formulario para pedir otro enlace (otro correo o reintento). */
  pedirOtro(): void {
    this.enviado.set(false);
    this.error.set(null);
  }
}
