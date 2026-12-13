import { z } from "zod";
import type { OrganizacionEstado, OrganizacionTipo } from "../entities/organizacion.entity.js";
import { claveNuevaSchema, rutSchema, telefonoSchema } from "./validaciones.js";

// "Mi perfil" (2026-12-12): GET/PATCH /cuenta/perfil y POST /cuenta/contrasena.
// Los datos personales (nombre, telefono) los edita cualquier usuario; los de
// la empresa y la direccion principal, solo un usuario de una organizacion
// tipo cliente (el proveedor los edita en /proveedor/perfil).

const texto = (max: number) => z.string().trim().min(1, "Campo obligatorio").max(max);
const textoOpcional = (max: number) => z.string().trim().max(max).nullable().transform((v) => (v ? v : null));

export const direccionCuentaSchema = z.object({
  comunaId: z.number().int().positive(),
  calle: texto(160),
  numero: z.string().trim().max(20).nullish().transform((v) => v || null),
  complemento: z.string().trim().max(80).nullish().transform((v) => v || null),
  referencia: z.string().trim().max(240).nullish().transform((v) => v || null)
});

export const actualizarPerfilCuentaSchema = z
  .object({
    nombre: texto(120).optional(),
    telefono: telefonoSchema.nullable().optional(),
    empresa: z
      .object({
        razonSocial: texto(180).optional(),
        rut: rutSchema.optional(),
        nombreFantasia: textoOpcional(180).optional(),
        giro: textoOpcional(180).optional(),
        telefono: telefonoSchema.nullable().optional()
      })
      .strict()
      .optional(),
    direccion: direccionCuentaSchema.optional()
  })
  .strict()
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "Indica al menos un campo a modificar" });
export type ActualizarPerfilCuentaDto = z.input<typeof actualizarPerfilCuentaSchema>;
export type CambiosPerfilCuentaValidados = z.output<typeof actualizarPerfilCuentaSchema>;

export const cambiarClaveSchema = z.object({
  claveActual: z.string().min(1, "Escribe tu contraseña actual").max(200),
  claveNueva: claveNuevaSchema
});
export type CambiarClaveDto = z.infer<typeof cambiarClaveSchema>;

export interface DireccionCuentaDto {
  id: number;
  calle: string;
  numero: string | null;
  complemento: string | null;
  referencia: string | null;
  comunaId: number;
  comuna: string;
  region: string;
}

export interface PerfilCuentaDto {
  usuario: { id: number; nombre: string; email: string; rut: string | null; telefono: string | null };
  organizacion: {
    id: number;
    tipo: OrganizacionTipo;
    estado: OrganizacionEstado;
    razonSocial: string;
    rut: string;
    nombreFantasia: string | null;
    giro: string | null;
    telefono: string | null;
    emailContacto: string | null;
    /** Solo tipo cliente: el proveedor edita su empresa en /proveedor/perfil. */
    editable: boolean;
  };
  /** Direccion principal de la organizacion (organizacion.direccion_id). */
  direccion: DireccionCuentaDto | null;
  /** Principal primero + las usadas en ordenes anteriores (solo lectura). */
  direcciones: Array<DireccionCuentaDto & { principal: boolean }>;
}
