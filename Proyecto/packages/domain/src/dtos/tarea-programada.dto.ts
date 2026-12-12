import { z } from "zod";
import { CLAVES_TAREA } from "../entities/tarea-programada.entity.js";

// Tareas programadas (KAN-235). La validez de la expresion cron y de la zona
// no la puede decidir Zod: la revisa el caso de uso con el EvaluadorCron.

export const claveTareaParamSchema = z.object({
  clave: z.enum(CLAVES_TAREA, { message: "Tarea desconocida" })
});

export const actualizarTareaSchema = z
  .object({
    expresionCron: z.string().trim().min(1, "La expresión no puede estar vacía").max(120).optional(),
    zonaHoraria: z.string().trim().min(1).max(60).optional(),
    activa: z.boolean().optional()
  })
  .strict()
  .refine((v) => v.expresionCron !== undefined || v.zonaHoraria !== undefined || v.activa !== undefined, {
    message: "Indica al menos expresionCron, zonaHoraria o activa"
  });
export type ActualizarTareaDto = z.infer<typeof actualizarTareaSchema>;

export const previsualizarCronQuerySchema = z.object({
  expresion: z.string().max(120).default(""),
  zona: z.string().max(60).optional()
});

export const listarEjecucionesQuerySchema = z.object({
  clave: z.enum(CLAVES_TAREA).optional(),
  // 2026-12-12: solo las que fallaron (o en curso / ok).
  estado: z.enum(["en_curso", "ok", "error"]).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  tamano: z.coerce.number().int().min(1).max(100).default(20)
});
export type ListarEjecucionesQueryDto = z.infer<typeof listarEjecucionesQuerySchema>;
