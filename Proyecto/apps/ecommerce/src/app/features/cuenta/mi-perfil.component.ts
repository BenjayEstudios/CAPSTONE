import { Component, inject, OnInit, signal } from "@angular/core";
import { FormBuilder, ReactiveFormsModule, Validators } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { AuthError } from "../../core/auth/auth.service";
import { CheckoutService } from "../../core/checkout/checkout.service";
import { CuentaService } from "../../core/cuenta/cuenta.service";
import { Comuna } from "../../core/models/checkout.models";
import { CambiosPerfilCuenta, DireccionCuenta, PerfilCuenta } from "../../core/models/cuenta.models";
import { CampoClaveComponent } from "../../shared/campo-clave/campo-clave.component";
import { CargandoComponent } from "../../shared/cargando/cargando.component";
import { RequisitosClaveComponent } from "../../shared/requisitos-clave/requisitos-clave.component";
import {
  clavesIgualesValidator,
  claveValidator,
  formatearRut,
  formatearRutParcial,
  formatearTelefono,
  normalizarRut,
  normalizarTelefono,
  rutValidator,
  telefonoValidator,
  TELEFONO_EJEMPLO
} from "../../shared/validacion/validadores";

type Seccion = "datos" | "empresa" | "direccion" | "clave";
interface Estado {
  guardando: boolean;
  ok: string | null;
  error: string | null;
}
const estadoInicial = (): Estado => ({ guardando: false, ok: null, error: null });

/**
 * /mi-perfil (2026-12-12): el comprador ve y edita sus datos, los de
 * facturacion de su empresa, su direccion de despacho principal y su
 * contrasena (GET/PATCH /cuenta/perfil, POST /cuenta/contrasena). Cada
 * seccion se guarda por separado. El proveedor tambien entra (datos
 * personales y contrasena); los de su empresa se editan en el panel.
 */
@Component({
  selector: "app-mi-perfil",
  standalone: true,
  imports: [CampoClaveComponent, CargandoComponent, ReactiveFormsModule, RequisitosClaveComponent, RouterLink],
  templateUrl: "./mi-perfil.component.html",
  styleUrl: "./mi-perfil.component.css"
})
export class MiPerfilComponent implements OnInit {
  private readonly cuenta = inject(CuentaService);
  private readonly checkout = inject(CheckoutService);
  private readonly fb = inject(FormBuilder).nonNullable;

  readonly telefonoEjemplo = TELEFONO_EJEMPLO;
  readonly perfil = signal<PerfilCuenta | null>(null);
  readonly errorCarga = signal<string | null>(null);
  readonly comunas = signal<Comuna[]>([]);
  readonly estado = signal<Record<Seccion, Estado>>({
    datos: estadoInicial(),
    empresa: estadoInicial(),
    direccion: estadoInicial(),
    clave: estadoInicial()
  });

  readonly datos = this.fb.group({
    nombre: ["", [Validators.required, Validators.maxLength(120)]],
    telefono: ["", [telefonoValidator]]
  });
  readonly empresa = this.fb.group({
    razonSocial: ["", [Validators.required, Validators.maxLength(180)]],
    rut: ["", [Validators.required, rutValidator]],
    nombreFantasia: ["", [Validators.maxLength(180)]],
    giro: ["", [Validators.maxLength(180)]],
    telefono: ["", [telefonoValidator]]
  });
  readonly direccion = this.fb.group({
    comunaId: this.fb.control<number | null>(null, [Validators.required]),
    calle: ["", [Validators.required, Validators.maxLength(160)]],
    numero: ["", [Validators.maxLength(20)]],
    complemento: ["", [Validators.maxLength(80)]],
    referencia: ["", [Validators.maxLength(240)]]
  });
  readonly clave = this.fb.group(
    {
      actual: ["", [Validators.required]],
      clave: ["", [Validators.required, claveValidator]],
      confirmar: ["", [Validators.required]]
    },
    { validators: clavesIgualesValidator }
  );

  ngOnInit(): void {
    void this.cargar();
    this.checkout
      .comunas()
      .then((c) => this.comunas.set(c))
      .catch(() => this.comunas.set([]));
  }

  async cargar(): Promise<void> {
    this.errorCarga.set(null);
    try {
      this.rellenar(await this.cuenta.perfil());
    } catch (err) {
      this.errorCarga.set(err instanceof AuthError ? err.message : "No pudimos cargar tu perfil.");
    }
  }

  /** Carga el perfil en los formularios; tras guardar una seccion solo se rehace esa (no pisa lo que se edita en otra). */
  private rellenar(p: PerfilCuenta, solo?: Seccion): void {
    this.perfil.set(p);
    const toca = (s: Seccion) => !solo || solo === s;
    if (toca("datos")) this.datos.reset({ nombre: p.usuario.nombre, telefono: p.usuario.telefono ?? "" });
    const o = p.organizacion;
    if (toca("empresa")) this.empresa.reset({
      razonSocial: o.razonSocial,
      rut: formatearRut(o.rut),
      nombreFantasia: o.nombreFantasia ?? "",
      giro: o.giro ?? "",
      telefono: o.telefono ?? ""
    });
    if (!o.editable) this.empresa.disable();
    const d = p.direccion;
    if (toca("direccion")) this.direccion.reset({
      comunaId: d?.comunaId ?? null,
      calle: d?.calle ?? "",
      numero: d?.numero ?? "",
      complemento: d?.complemento ?? "",
      referencia: d?.referencia ?? ""
    });
  }

  rutFormateado(rut: string | null): string {
    return rut ? formatearRut(rut) : "Sin informar";
  }

  textoDireccion(d: DireccionCuenta): string {
    return [[d.calle, d.numero].filter(Boolean).join(" "), d.complemento, `${d.comuna}, ${d.region}`].filter(Boolean).join(" · ");
  }

  invalido(form: { controls: Record<string, { touched: boolean; invalid: boolean }> }, control: string): boolean {
    const c = form.controls[control];
    return !!c && c.touched && c.invalid;
  }

  escribirRut(): void {
    const c = this.empresa.controls.rut;
    const f = formatearRutParcial(c.value);
    if (f !== c.value) c.setValue(f, { emitEvent: false });
  }

  formatearRutEmpresa(): void {
    this.empresa.controls.rut.setValue(formatearRut(this.empresa.controls.rut.value));
  }

  formatearTel(control: "datos" | "empresa"): void {
    const c = this[control].controls.telefono;
    c.setValue(formatearTelefono(c.value.trim()));
  }

  async guardarDatos(): Promise<void> {
    if (!this.validar(this.datos)) return;
    const v = this.datos.getRawValue();
    await this.guardar("datos", { nombre: v.nombre.trim(), telefono: normalizarTelefono(v.telefono) }, "Tus datos quedaron guardados.");
  }

  async guardarEmpresa(): Promise<void> {
    if (!this.validar(this.empresa)) return;
    const v = this.empresa.getRawValue();
    await this.guardar(
      "empresa",
      {
        empresa: {
          razonSocial: v.razonSocial.trim(),
          rut: normalizarRut(v.rut) as string,
          nombreFantasia: v.nombreFantasia.trim() || null,
          giro: v.giro.trim() || null,
          telefono: normalizarTelefono(v.telefono)
        }
      },
      "Los datos de facturación quedaron guardados."
    );
  }

  async guardarDireccion(): Promise<void> {
    if (!this.validar(this.direccion)) return;
    const v = this.direccion.getRawValue();
    await this.guardar(
      "direccion",
      {
        direccion: {
          comunaId: Number(v.comunaId),
          calle: v.calle.trim(),
          numero: v.numero.trim() || null,
          complemento: v.complemento.trim() || null,
          referencia: v.referencia.trim() || null
        }
      },
      "Tu dirección de despacho quedó guardada. El checkout la propondrá primero."
    );
  }

  async cambiarClave(): Promise<void> {
    if (!this.validar(this.clave)) return;
    const v = this.clave.getRawValue();
    this.marcar("clave", { guardando: true, ok: null, error: null });
    try {
      await this.cuenta.cambiarClave(v.actual, v.clave);
      this.clave.reset();
      this.marcar("clave", { guardando: false, ok: "Tu contraseña se actualizó.", error: null });
    } catch (err) {
      this.marcar("clave", { guardando: false, ok: null, error: err instanceof AuthError ? err.message : "Ocurrió un error inesperado." });
    }
  }

  private validar(form: { invalid: boolean; markAllAsTouched: () => void }): boolean {
    if (form.invalid) {
      form.markAllAsTouched();
      return false;
    }
    return true;
  }

  private async guardar(seccion: Exclude<Seccion, "clave">, cambios: CambiosPerfilCuenta, ok: string): Promise<void> {
    if (this.estado()[seccion].guardando) return;
    this.marcar(seccion, { guardando: true, ok: null, error: null });
    try {
      this.rellenar(await this.cuenta.actualizar(cambios), seccion);
      this.marcar(seccion, { guardando: false, ok, error: null });
    } catch (err) {
      this.marcar(seccion, { guardando: false, ok: null, error: err instanceof AuthError ? err.message : "Ocurrió un error inesperado." });
    }
  }

  private marcar(seccion: Seccion, e: Estado): void {
    this.estado.update((s) => ({ ...s, [seccion]: e }));
  }
}
