import { z } from "zod";
import type { OrganizacionEstado, OrganizacionTipo } from "../entities/organizacion.entity.js";
import type { UsuarioSesionDto } from "./auth.dto.js";
import { claveNuevaSchema, emailSchema, rutSchema, telefonoSchema } from "./validaciones.js";

// RUT, telefono, correo y politica de contrasena: dtos/validaciones.ts
// (reglas en validaciones/reglas-cuenta.ts). normalizarRut se re-exporta
// desde el indice de domain.
const texto = (max: number) => z.string().trim().min(1, "Campo obligatorio").max(max);
const email = emailSchema;
const claveNueva = claveNuevaSchema;

// ---- POST /auth/login (comprador, proveedor e internos) ----
export const loginSchema = z.object({
  email,
  clave: z.string().min(1).max(200)
});
export type LoginDto = z.infer<typeof loginSchema>;

export interface OrganizacionSesionDto {
  id: number;
  nombre: string;
  tipo: OrganizacionTipo;
  /**
   * KAN-259: estado de la organizacion. Un proveedor "en_revision" entra con
   * acceso restringido (documentos, perfil y /auth/me); los frontends lo usan
   * para mostrar el panel en revision.
   */
  estado: OrganizacionEstado;
}

// Contrato de apps/mobile/API_CONTRACT.md: el usuario de la sesion incluye su
// organizacion (nombre = nombre_fantasia o razon_social).
export interface UsuarioSesionConOrgDto extends UsuarioSesionDto {
  organizacion: OrganizacionSesionDto;
}

export interface LoginResultadoDto {
  token: string;
  usuario: UsuarioSesionConOrgDto;
}

// ---- Registro ----
const empresaSchema = z.object({
  razonSocial: texto(180),
  rut: rutSchema,
  nombreFantasia: texto(180).optional(),
  giro: texto(180).optional(),
  telefono: telefonoSchema.optional()
});

// Comprador persona (sin "empresa": la organizacion se crea con su nombre y
// su RUT) o empresa (con "empresa").
export const registroCompradorSchema = z.object({
  nombre: texto(120),
  email,
  clave: claveNueva,
  rut: rutSchema,
  telefono: telefonoSchema.optional(),
  empresa: empresaSchema.optional()
});
export type RegistroCompradorDto = z.input<typeof registroCompradorSchema>;

// El proveedor siempre es empresa; queda en_revision hasta que un
// administrador lo apruebe (POST /proveedores/:id/aprobar).
export const registroProveedorSchema = z.object({
  nombre: texto(120),
  email,
  clave: claveNueva,
  rut: rutSchema.optional(),
  telefono: telefonoSchema.optional(),
  empresa: empresaSchema
});
export type RegistroProveedorDto = z.input<typeof registroProveedorSchema>;

export interface RegistroProveedorResultadoDto {
  organizacionId: number;
  estado: "en_revision";
  mensaje: string;
}

// ---- Recuperacion de clave ----
export const solicitarRecuperacionSchema = z.object({ email });
export type SolicitarRecuperacionDto = z.infer<typeof solicitarRecuperacionSchema>;

export const restablecerClaveSchema = z.object({
  token: z.string().min(10).max(2000),
  clave: claveNueva
});
export type RestablecerClaveDto = z.infer<typeof restablecerClaveSchema>;

// Claims del enlace de recuperacion. huella = hash corto de hash_clave: al
// cambiar la clave la huella deja de calzar y el enlace queda usado.
export interface RecuperacionClaims {
  sub: string;
  tipo: "recuperacion";
  huella: string;
}
