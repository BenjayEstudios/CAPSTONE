import { createHash, createHmac, randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { encolarAvisoVenta, entregarWebhook, type CriptoIntegracion, type DepsAvisoVenta } from "@cotizapp/application";
import type { EmisorWebhook } from "@cotizapp/domain";
import { DrizzleWebhookProveedorRepository, EmisorWebhookFetch, type DbClient } from "@cotizapp/infrastructure";
import type { Env } from "../config/env.js";
import { logger } from "./logger.js";

// API para proveedores (KAN-228): primitivas criptograficas (application no
// conoce node:crypto), el emisor del webhook y el aviso de venta que se
// engancha al pago aprobado.

export const criptoIntegracion: CriptoIntegracion = {
  aleatorio: (bytes) => randomBytes(bytes).toString("base64url"),
  sha256: (texto) => createHash("sha256").update(texto).digest("hex"),
  hmacSha256: (secreto, texto) => createHmac("sha256", secreto).update(texto).digest("hex")
};

export function crearEmisorWebhook(env: Pick<Env, "WEBHOOK_TIMEOUT_MS" | "WEBHOOK_PERMITIR_RED_LOCAL">): EmisorWebhook {
  return new EmisorWebhookFetch({ timeoutMs: env.WEBHOOK_TIMEOUT_MS, permitirRedLocal: env.WEBHOOK_PERMITIR_RED_LOCAL });
}

const logError = (mensaje: string, error?: unknown) =>
  logger.error(mensaje, { error: error instanceof Error ? error.message : String(error) });

export function depsAvisoVenta(db: DbClient, emisor: EmisorWebhook): DepsAvisoVenta {
  return { webhookRepository: new DrizzleWebhookProveedorRepository(db), emisor, cripto: criptoIntegracion, log: logError };
}

/**
 * Se llama cuando una orden queda pagada. Encola el aviso venta.pagada para
 * los proveedores con webhook (await: es un INSERT) y lanza el primer envio
 * sin esperarlo. Nunca lanza ni demora el pago por la red del proveedor: si
 * el envio inmediato falla, el job job:webhooks lo reintenta.
 */
export function avisarVentaPagada(app: Pick<FastifyInstance, "db" | "emisorWebhook">) {
  return async (ordenId: number): Promise<void> => {
    try {
      const deps = depsAvisoVenta(app.db, app.emisorWebhook);
      const ids = await encolarAvisoVenta(deps)(ordenId);
      for (const id of ids) {
        void entregarWebhook(deps)(id).catch((err) => logError(`Fallo el primer envio del webhook ${id} (lo reintenta job:webhooks)`, err));
      }
    } catch (err) {
      logError(`No se pudo avisar la venta de la orden ${ordenId} por webhook`, err);
    }
  };
}
