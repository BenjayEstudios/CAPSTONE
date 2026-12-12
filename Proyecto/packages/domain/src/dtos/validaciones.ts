import { z } from "zod";
import { erroresClave, normalizarRut, normalizarTelefono } from "../validaciones/reglas-cuenta.js";

// Schemas Zod de los formatos de la cuenta (RUT, telefono, correo y politica
// de contrasena). Un solo lugar para el registro, el perfil, el cambio y el
// restablecimiento de clave y los usuarios del admin. Las reglas en si viven
// en validaciones/reglas-cuenta.ts (sin zod, para que los frontends las
// importen tal cual).

/** RUT con digito verificador valido; se transforma a "12345678-5". */
export const rutSchema = z
  .string()
  .trim()
  .max(14, "RUT inválido")
  .transform((v, ctx) => {
    const rut = normalizarRut(v);
    if (!rut) {
      ctx.addIssue({ code: "custom", message: "RUT inválido: revisa el dígito verificador" });
      return z.NEVER;
    }
    return rut;
  });

/** Telefono chileno de 9 digitos; se transforma a "+56 9 1234 5678". */
export const telefonoSchema = z
  .string()
  .trim()
  .max(24, "Teléfono inválido")
  .transform((v, ctx) => {
    const tel = normalizarTelefono(v);
    if (!tel) {
      ctx.addIssue({ code: "custom", message: "Teléfono inválido: usa el formato +56 9 1234 5678" });
      return z.NEVER;
    }
    return tel;
  });

export const emailSchema = z.string().trim().toLowerCase().email("Correo inválido").max(160);

/**
 * Politica de contrasena (REQUISITOS_CLAVE): minimo 12, mayuscula,
 * minuscula, numero y simbolo; maximo 72 (bcrypt). Un issue por requisito
 * incumplido. El login NO la usa.
 */
export const claveNuevaSchema = z
  .string()
  .max(200)
  .superRefine((v, ctx) => {
    for (const message of erroresClave(v)) ctx.addIssue({ code: "custom", message });
  });
