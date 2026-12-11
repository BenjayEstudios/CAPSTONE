import { z } from "zod";
import { COLAS_TRABAJO, ESTADOS_TRABAJO_FALLIDO } from "../entities/trabajo-fallido.entity.js";

// Cola de trabajos (KAN-237): filtros del listado de trabajos fallidos.
export const listarTrabajosFallidosQuerySchema = z.object({
  estado: z.enum(ESTADOS_TRABAJO_FALLIDO).optional(),
  cola: z.enum(COLAS_TRABAJO).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  tamano: z.coerce.number().int().min(1).max(100).default(20)
});
export type ListarTrabajosFallidosQueryDto = z.infer<typeof listarTrabajosFallidosQuerySchema>;
