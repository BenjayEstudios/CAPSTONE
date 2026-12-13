import { AbstractControl, ValidationErrors, ValidatorFn } from "@angular/forms";
import { erroresClave, normalizarRut, normalizarTelefono } from "@cotizapp/reglas-cuenta";

// Validadores de formularios con las MISMAS reglas que el backend: vienen de
// packages/domain/src/validaciones/reglas-cuenta.ts (alias
// "@cotizapp/reglas-cuenta" en tsconfig.json), para avisar antes de enviar.
// El backend vuelve a validar con los schemas Zod de domain.
export {
  evaluarClave,
  formatearRut,
  formatearRutParcial,
  formatearTelefono,
  normalizarRut,
  normalizarTelefono,
  TELEFONO_EJEMPLO,
  type EstadoRequisitoClave
} from "@cotizapp/reglas-cuenta";

export const rutValidator: ValidatorFn = (c: AbstractControl): ValidationErrors | null =>
  !c.value || normalizarRut(String(c.value)) ? null : { rut: true };

/** Telefono chileno opcional (vacio = valido): 9 digitos, con o sin +56. */
export const telefonoValidator: ValidatorFn = (c: AbstractControl): ValidationErrors | null =>
  !String(c.value ?? "").trim() || normalizarTelefono(String(c.value)) ? null : { telefono: true };

/**
 * Politica de contrasena (12+, mayuscula, minuscula, numero y simbolo). El
 * error lleva el primer requisito incumplido; el detalle en vivo lo muestra
 * <app-requisitos-clave>.
 */
export const claveValidator: ValidatorFn = (c: AbstractControl): ValidationErrors | null => {
  const v = String(c.value ?? "");
  if (!v) return null;
  const errores = erroresClave(v);
  return errores.length ? { clave: `${errores[0]}.` } : null;
};

/** Para el grupo: `confirmar` debe ser igual a `clave`. */
export const clavesIgualesValidator: ValidatorFn = (g: AbstractControl): ValidationErrors | null => {
  const clave = g.get("clave")?.value;
  const confirmar = g.get("confirmar")?.value;
  return confirmar && clave !== confirmar ? { clavesDistintas: true } : null;
};
