import { AbstractControl, ValidationErrors, ValidatorFn } from "@angular/forms";
import { erroresClave, normalizarRut, normalizarTelefono, TELEFONO_EJEMPLO } from "@cotizapp/reglas-cuenta";

// Validadores con las MISMAS reglas que el backend: vienen de
// packages/domain/src/validaciones/reglas-cuenta.ts (alias
// "@cotizapp/reglas-cuenta" en tsconfig.json). Avisan antes de enviar; el
// backend vuelve a validar con los schemas Zod de domain.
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

export const MENSAJE_RUT_INVALIDO = "RUT inválido: revisa el dígito verificador (ej.: 12.345.678-5).";
export const MENSAJE_TELEFONO_INVALIDO = `Teléfono inválido: usa el formato ${TELEFONO_EJEMPLO}.`;

/** Mensaje del RUT (null = valido). Vacio es valido salvo que sea obligatorio. */
export function mensajeRut(valor: string, obligatorio = false): string | null {
  const v = valor.trim();
  if (!v) return obligatorio ? "El RUT es obligatorio." : null;
  return normalizarRut(v) ? null : MENSAJE_RUT_INVALIDO;
}

/** Mensaje del telefono chileno opcional (null = valido o vacio). */
export function mensajeTelefono(valor: string): string | null {
  const v = valor.trim();
  return !v || normalizarTelefono(v) ? null : MENSAJE_TELEFONO_INVALIDO;
}

/** RUT con digito verificador (vacio = valido; para obligatorio sumar Validators.required). */
export const rutValidator: ValidatorFn = (c: AbstractControl): ValidationErrors | null =>
  mensajeRut(String(c.value ?? "")) ? { rut: true } : null;

/** Telefono chileno opcional (vacio = valido): 9 digitos, con o sin +56. */
export const telefonoValidator: ValidatorFn = (c: AbstractControl): ValidationErrors | null =>
  mensajeTelefono(String(c.value ?? "")) ? { telefono: true } : null;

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
