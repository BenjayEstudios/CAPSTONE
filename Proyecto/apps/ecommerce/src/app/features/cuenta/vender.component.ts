import { Component, inject, signal } from "@angular/core";
import { FormBuilder, ReactiveFormsModule, Validators } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { AuthError, AuthService } from "../../core/auth/auth.service";
import { RegistroProveedorRequest, RegistroProveedorResponse } from "../../core/models/auth.models";
import {
  clavesIgualesValidator,
  claveValidator,
  formatearRut,
  formatearRutParcial,
  formatearTelefono,
  normalizarRut,
  normalizarTelefono,
  rutValidator,
  telefonoValidator
} from "../../shared/validacion/validadores";
import { CampoClaveComponent } from "../../shared/campo-clave/campo-clave.component";
import { RequisitosClaveComponent } from "../../shared/requisitos-clave/requisitos-clave.component";
import { CargandoComponent } from "../../shared/cargando/cargando.component";
import { PanelCuentaComponent } from "./panel-cuenta.component";

// /vender (KAN-100): "Vender en Cotizapp". Una distribuidora pide su alta con
// los datos legales de la empresa (razon social, RUT, giro), los de su
// representante y el contacto. El backend crea la organizacion en_revision y
// abre el caso de moderacion alta_proveedor; no hay sesion hasta que un
// administrador la apruebe (ni login ni ofertas).
@Component({
  selector: "app-vender",
  standalone: true,
  imports: [CampoClaveComponent, CargandoComponent, PanelCuentaComponent, ReactiveFormsModule, RequisitosClaveComponent, RouterLink],
  templateUrl: "./vender.component.html",
  styleUrl: "./cuenta.css"
})
export class VenderComponent {
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder).nonNullable;

  readonly form = this.fb.group(
    {
      razonSocial: ["", [Validators.required, Validators.maxLength(180)]],
      rutEmpresa: ["", [Validators.required, rutValidator]],
      nombreFantasia: ["", [Validators.maxLength(180)]],
      giro: ["", [Validators.required, Validators.maxLength(180)]],
      telefonoEmpresa: ["", [telefonoValidator]],
      nombre: ["", [Validators.required, Validators.maxLength(120)]],
      rut: ["", [Validators.required, rutValidator]],
      telefono: ["", [telefonoValidator]],
      email: ["", [Validators.required, Validators.email, Validators.maxLength(160)]],
      clave: ["", [Validators.required, claveValidator]],
      confirmar: ["", [Validators.required]]
    },
    { validators: clavesIgualesValidator }
  );
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly enviada = signal<{ respuesta: RegistroProveedorResponse; empresa: string; email: string } | null>(null);

  /** Al salir del campo, muestra el RUT con puntos y guion si es valido. */
  formatear(control: "rut" | "rutEmpresa"): void {
    const c = this.form.controls[control];
    c.setValue(formatearRut(c.value));
  }

  /** Mientras escribe: puntos y guion automaticos ("123456785" -> "12.345.678-5"). */
  escribirRut(control: "rut" | "rutEmpresa"): void {
    const c = this.form.controls[control];
    const formateado = formatearRutParcial(c.value);
    if (formateado !== c.value) c.setValue(formateado, { emitEvent: false });
  }

  /** Al salir del campo, el telefono queda como +56 9 1234 5678 si es valido. */
  formatearTel(control: "telefono" | "telefonoEmpresa"): void {
    const c = this.form.controls[control];
    c.setValue(formatearTelefono(c.value.trim()));
  }

  invalido(control: keyof typeof this.form.controls): boolean {
    const c = this.form.controls[control];
    return c.touched && c.invalid;
  }

  async enviar(): Promise<void> {
    if (this.form.invalid || this.cargando()) {
      this.form.markAllAsTouched();
      return;
    }
    this.cargando.set(true);
    this.error.set(null);
    const v = this.form.getRawValue();
    const opcional = (s: string) => s.trim() || undefined;
    const tel = (s: string) => normalizarTelefono(s) ?? undefined;
    const datos: RegistroProveedorRequest = {
      nombre: v.nombre.trim(),
      email: v.email.trim(),
      clave: v.clave,
      rut: normalizarRut(v.rut) as string,
      telefono: tel(v.telefono),
      empresa: {
        razonSocial: v.razonSocial.trim(),
        rut: normalizarRut(v.rutEmpresa) as string,
        nombreFantasia: opcional(v.nombreFantasia),
        giro: v.giro.trim(),
        telefono: tel(v.telefonoEmpresa)
      }
    };
    try {
      const respuesta = await this.auth.registrarProveedor(datos);
      this.enviada.set({ respuesta, empresa: datos.empresa.nombreFantasia ?? datos.empresa.razonSocial, email: datos.email });
    } catch (err) {
      this.error.set(err instanceof AuthError ? err.message : "Ocurrió un error inesperado.");
    } finally {
      this.cargando.set(false);
    }
  }
}
