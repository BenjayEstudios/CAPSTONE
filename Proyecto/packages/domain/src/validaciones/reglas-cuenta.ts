// Reglas de formato de la cuenta: RUT, telefono chileno y politica de
// contrasena. Una sola fuente para el backend (los schemas Zod de
// dtos/validaciones.ts las usan) y para el ecommerce y el admin-site, que
// importan ESTE archivo por ruta (alias "@cotizapp/reglas-cuenta" en su
// tsconfig). Por eso no importa nada: ni zod ni otros modulos de domain.

// ---- RUT chileno ----

/**
 * Acepta "12.345.678-5", "12345678-5" o "123456785" (DV k/K). Devuelve la
 * forma canonica "12345678-5" (sin puntos, DV en mayuscula) o null si el
 * formato no es de RUT o el digito verificador no calza (modulo 11).
 */
export function normalizarRut(valor: string): string | null {
  const limpio = valor.replace(/[.\s-]/g, "").toUpperCase();
  if (!/^\d{7,8}[\dK]$/.test(limpio)) return null;
  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);
  return dv === digitoVerificadorRut(cuerpo) ? `${cuerpo}-${dv}` : null;
}

/** Digito verificador (modulo 11) de un cuerpo de RUT solo con digitos. */
export function digitoVerificadorRut(cuerpo: string): string {
  let suma = 0;
  let factor = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo[i]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const resto = 11 - (suma % 11);
  return resto === 11 ? "0" : resto === 10 ? "K" : String(resto);
}

/** "123456785" -> "12.345.678-5" si es valido; si no, devuelve el texto tal cual. */
export function formatearRut(valor: string): string {
  const rut = normalizarRut(valor);
  if (!rut) return valor;
  const [cuerpo, dv] = rut.split("-") as [string, string];
  return `${cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}-${dv}`;
}

/**
 * Formateo mientras se escribe: deja solo digitos y K, separa el ultimo
 * caracter como DV y agrega puntos al cuerpo ("1234567" -> "123.456-7"),
 * sea o no valido. Con menos de 2 caracteres devuelve lo limpio.
 */
export function formatearRutParcial(valor: string): string {
  const limpio = valor.replace(/[^\dkK]/g, "").toUpperCase().slice(0, 9);
  // La K solo puede ir al final (es el DV).
  const sinKInterna = limpio.slice(0, -1).replace(/K/g, "") + limpio.slice(-1);
  if (sinKInterna.length < 2) return sinKInterna;
  const cuerpo = sinKInterna.slice(0, -1);
  const dv = sinKInterna.slice(-1);
  return `${cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}-${dv}`;
}

// ---- Telefono chileno ----

/**
 * Acepta el numero con o sin +56/56, con espacios, guiones, puntos o
 * parentesis ("+56 9 1234 5678", "+56912345678", "912345678",
 * "(2) 2345 6789"). En Chile todo numero nacional tiene 9 digitos y empieza
 * en 2-9 (los moviles en 9). Devuelve "+56 9 1234 5678" o null.
 */
export function normalizarTelefono(valor: string): string | null {
  let d = valor.replace(/[\s().-]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  if (!/^\d+$/.test(d)) return null;
  if (d.length === 11 && d.startsWith("56")) d = d.slice(2);
  if (!/^[2-9]\d{8}$/.test(d)) return null;
  return `+56 ${d[0]} ${d.slice(1, 5)} ${d.slice(5)}`;
}

/** Para mostrar mientras se escribe: el normalizado si es valido; si no, tal cual. */
export function formatearTelefono(valor: string): string {
  return normalizarTelefono(valor) ?? valor;
}

export const TELEFONO_EJEMPLO = "+56 9 1234 5678";

// ---- Politica de contrasena ----

export const CLAVE_LARGO_MINIMO = 12;
// bcrypt ignora lo que pase de 72 bytes.
export const CLAVE_LARGO_MAXIMO = 72;

export type CodigoRequisitoClave = "largo" | "mayuscula" | "minuscula" | "numero" | "simbolo";

export interface RequisitoClave {
  codigo: CodigoRequisitoClave;
  /** Texto corto para el indicador en vivo ("Una letra mayúscula"). */
  texto: string;
  /** Mensaje de error cuando no se cumple. */
  mensaje: string;
  cumple: (clave: string) => boolean;
}

const LETRAS_ACENTUADAS_MAYUS = "ÁÉÍÓÚÑÜ";
const LETRAS_ACENTUADAS_MINUS = "áéíóúñü";

/**
 * Minimo 12 caracteres, una mayuscula, una minuscula, un numero y un
 * simbolo (cualquier caracter que no sea letra ni numero). La usan el
 * registro de comprador y proveedor, el cambio y el restablecimiento de
 * clave y las claves temporales del admin. El login NO la aplica: las
 * cuentas creadas antes siguen entrando con su clave.
 */
export const REQUISITOS_CLAVE: readonly RequisitoClave[] = [
  {
    codigo: "largo",
    texto: `Al menos ${CLAVE_LARGO_MINIMO} caracteres`,
    mensaje: `La contraseña debe tener al menos ${CLAVE_LARGO_MINIMO} caracteres`,
    cumple: (c) => c.length >= CLAVE_LARGO_MINIMO
  },
  {
    codigo: "mayuscula",
    texto: "Una letra mayúscula",
    mensaje: "La contraseña debe tener al menos una letra mayúscula",
    cumple: (c) => new RegExp(`[A-Z${LETRAS_ACENTUADAS_MAYUS}]`).test(c)
  },
  {
    codigo: "minuscula",
    texto: "Una letra minúscula",
    mensaje: "La contraseña debe tener al menos una letra minúscula",
    cumple: (c) => new RegExp(`[a-z${LETRAS_ACENTUADAS_MINUS}]`).test(c)
  },
  {
    codigo: "numero",
    texto: "Un número",
    mensaje: "La contraseña debe tener al menos un número",
    cumple: (c) => /\d/.test(c)
  },
  {
    codigo: "simbolo",
    texto: "Un símbolo (por ejemplo ! ? # $ %)",
    mensaje: "La contraseña debe tener al menos un símbolo (por ejemplo ! ? # $ %)",
    cumple: (c) => new RegExp(`[^A-Za-z0-9${LETRAS_ACENTUADAS_MAYUS}${LETRAS_ACENTUADAS_MINUS}]`).test(c)
  }
];

export interface EstadoRequisitoClave {
  codigo: CodigoRequisitoClave;
  texto: string;
  cumple: boolean;
}

/** Estado de cada requisito para el indicador en vivo de los formularios. */
export function evaluarClave(clave: string): EstadoRequisitoClave[] {
  return REQUISITOS_CLAVE.map((r) => ({ codigo: r.codigo, texto: r.texto, cumple: r.cumple(clave) }));
}

/** Mensajes de los requisitos que no se cumplen (vacio = cumple la politica). Incluye el maximo de largo. */
export function erroresClave(clave: string): string[] {
  const errores = REQUISITOS_CLAVE.filter((r) => !r.cumple(clave)).map((r) => r.mensaje);
  if (clave.length > CLAVE_LARGO_MAXIMO) errores.push(`La contraseña puede tener como máximo ${CLAVE_LARGO_MAXIMO} caracteres`);
  return errores;
}
