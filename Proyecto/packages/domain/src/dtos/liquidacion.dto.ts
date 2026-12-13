import { z } from "zod";

const fechaYmd = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "debe tener formato YYYY-MM-DD")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, "fecha invalida");

import { ESTADOS_SOLICITUD_ANTICIPO, TIPOS_LIQUIDACION } from "../entities/liquidacion.entity.js";

export const LIQUIDACION_ESTADOS = ["pendiente", "pagada"] as const;

// ?proveedorId=&estado=&desde=&hasta=&pagina=&tamano= (desde/hasta acotan el periodo de la liquidacion)
export const listarLiquidacionesQuerySchema = z.object({
  proveedorId: z.coerce.number().int().positive().optional(),
  estado: z.enum(LIQUIDACION_ESTADOS).optional(),
  tipo: z.enum(TIPOS_LIQUIDACION).optional(),
  desde: fechaYmd.optional(),
  hasta: fechaYmd.optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  tamano: z.coerce.number().int().min(1).max(100).default(20)
});
export type ListarLiquidacionesQueryDto = z.infer<typeof listarLiquidacionesQuerySchema>;

// Sin desde: semana anterior (lunes a domingo, America/Santiago). hasta por defecto = desde + 6 dias.
export const generarLiquidacionesSchema = z.object({
  desde: fechaYmd.optional(),
  hasta: fechaYmd.optional()
});
export type GenerarLiquidacionesDto = z.infer<typeof generarLiquidacionesSchema>;

export const pagarLiquidacionSchema = z.object({ fechaPago: fechaYmd });
export type PagarLiquidacionDto = z.infer<typeof pagarLiquidacionSchema>;

// GET /liquidaciones/corridas?pagina=&tamano= (nominas de pago, 2026-12-12)
export const listarCorridasQuerySchema = z.object({
  pagina: z.coerce.number().int().min(1).default(1),
  tamano: z.coerce.number().int().min(1).max(100).default(20)
});

/** Tope de entregas por solicitud de deposito anticipado (y por vista previa). */
export const MAX_ENVIOS_ANTICIPO = 500;

// Ids de envio elegidos: 1 a 500 enteros positivos; los duplicados se ignoran.
const enviosElegidos = z
  .array(z.number().int().positive())
  .min(1, "elige al menos una entrega")
  .max(MAX_ENVIOS_ANTICIPO, `a lo mas ${MAX_ENVIOS_ANTICIPO} entregas`)
  .transform((ids) => [...new Set(ids)]);

// GET /liquidaciones/anticipada?envios=12,15,18: vista previa de esa seleccion.
// Sin el parametro = todas las entregas elegibles (compatibilidad).
export const vistaPreviaAnticipoQuerySchema = z.object({
  envios: z
    .string()
    .regex(/^\d{1,15}(,\d{1,15})*$/, "ids de envio separados por coma (ej. 12,15,18)")
    .transform((s) => s.split(",").map(Number))
    .pipe(enviosElegidos)
    .optional()
});
export type VistaPreviaAnticipoQueryDto = z.infer<typeof vistaPreviaAnticipoQuerySchema>;

// POST /liquidaciones/anticipada: el proveedor confirma el neto que vio en la
// vista previa; si cambio (entro otra entrega), 409 ACUMULADO_CAMBIO. `envios`
// (2026-12-12) = las entregas elegidas; sin el = todas (compatibilidad).
export const solicitarAnticipoSchema = z.object({ envios: enviosElegidos.optional(), netoConfirmado: z.number().int().min(0) }).strict();
export type SolicitarAnticipoDto = z.infer<typeof solicitarAnticipoSchema>;

// ---- Solicitudes de deposito anticipado (aprobacion del admin, 2026-12-12) ----

// GET /liquidaciones/solicitudes?estado=&proveedorId=&desde=&hasta=&pagina=&tamano=
// (desde/hasta: fecha de la solicitud en hora de Chile, YYYY-MM-DD)
export const listarSolicitudesAnticipoQuerySchema = z.object({
  estado: z.enum(ESTADOS_SOLICITUD_ANTICIPO).optional(),
  proveedorId: z.coerce.number().int().positive().optional(),
  desde: fechaYmd.optional(),
  hasta: fechaYmd.optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  tamano: z.coerce.number().int().min(1).max(100).default(20)
});
export type ListarSolicitudesAnticipoQueryDto = z.infer<typeof listarSolicitudesAnticipoQuerySchema>;

// POST /liquidaciones/solicitudes/:id/aprobar: el neto que el admin vio; si al
// recalcular cambio, 409 ACUMULADO_CAMBIO con el calculo nuevo.
export const aprobarSolicitudAnticipoSchema = z.object({ netoConfirmado: z.number().int().min(0) }).strict();

// POST /liquidaciones/solicitudes/:id/rechazar: motivo obligatorio (lo ve el proveedor).
export const rechazarSolicitudAnticipoSchema = z
  .object({ motivo: z.string().trim().min(5, "escribe un motivo de al menos 5 caracteres").max(300) })
  .strict();
