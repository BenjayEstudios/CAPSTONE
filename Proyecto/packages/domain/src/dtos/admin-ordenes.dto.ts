import { z } from "zod";
import { MEDIOS_PAGO, ORDEN_ESTADOS } from "./orden.dto.js";

// Filtros del panel de administracion (2026-12-12): GET /admin/ordenes y
// GET /reembolsos. Son rutas propias del admin, separadas de GET /ordenes
// (que comparten comprador, proveedor y admin) para no cambiar su contrato.

// "" (selects sin valor) se trata como filtro ausente.
const vacio = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

const fechaYmd = z.preprocess(
  vacio,
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha invalida (usa yyyy-mm-dd)")
    .refine((s) => {
      const d = new Date(`${s}T00:00:00.000Z`);
      return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
    }, "Fecha invalida")
    .optional()
);

const rangoValido = (v: { desde?: string; hasta?: string }, ctx: z.RefinementCtx) => {
  if (v.desde && v.hasta && v.desde > v.hasta) {
    ctx.addIssue({ code: "custom", path: ["hasta"], message: "hasta no puede ser anterior a desde" });
  }
};

const busqueda = z.preprocess(vacio, z.string().trim().min(1).max(80).optional());
const paginacion = {
  pagina: z.coerce.number().int().min(1).default(1),
  tamano: z.coerce.number().int().min(1).max(100).default(20)
};

/** GET /admin/ordenes: q busca en folio, cliente (nombre o correo), organizacion y RUT. */
export const listarOrdenesAdminQuerySchema = z
  .object({
    estado: z.preprocess(vacio, z.enum(ORDEN_ESTADOS).optional()),
    medioPago: z.preprocess(vacio, z.enum(MEDIOS_PAGO).optional()),
    comunaId: z.preprocess(vacio, z.coerce.number().int().positive().optional()),
    // 2026-12-12: las mismas "con problema" que cuenta el menu (GET /admin/pendientes).
    problema: z.preprocess(vacio, z.enum(["true", "1"]).optional()),
    desde: fechaYmd,
    hasta: fechaYmd,
    q: busqueda,
    ...paginacion
  })
  .superRefine(rangoValido);
export type ListarOrdenesAdminQueryDto = z.infer<typeof listarOrdenesAdminQuerySchema>;

/**
 * Estado de la devolucion del dinero de un reembolso (KAN-148):
 * devuelto = la pasarela lo devolvio; fallido = la pasarela fallo (devolver a
 * mano); manual = no se intento por pasarela (no integrada).
 */
export const ESTADOS_DEVOLUCION = ["devuelto", "fallido", "manual"] as const;
export type EstadoDevolucion = (typeof ESTADOS_DEVOLUCION)[number];
export const TIPOS_REEMBOLSO = ["total", "parcial"] as const;
export type TipoReembolso = (typeof TIPOS_REEMBOLSO)[number];

/** GET /reembolsos: q busca en folio de la orden, cliente, organizacion, RUT y N° de la nota de credito. */
export const listarReembolsosAdminQuerySchema = z
  .object({
    devolucion: z.preprocess(vacio, z.enum(ESTADOS_DEVOLUCION).optional()),
    tipo: z.preprocess(vacio, z.enum(TIPOS_REEMBOLSO).optional()),
    desde: fechaYmd,
    hasta: fechaYmd,
    q: busqueda,
    ...paginacion
  })
  .superRefine(rangoValido);
export type ListarReembolsosAdminQueryDto = z.infer<typeof listarReembolsosAdminQuerySchema>;
