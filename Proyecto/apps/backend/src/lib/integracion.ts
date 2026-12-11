import { createHash, createHmac, randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { despacharEntregasWebhook, encolarAvisoVenta, programarEnCola, type CriptoIntegracion, type DepsAvisoVenta } from "@cotizapp/application";
import type { ColaTrabajos, EmisorWebhook } from "@cotizapp/domain";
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

/**
 * Con una cola con Redis (KAN-237), los intentos se agendan en la cola
 * "webhooks" (programar); sin cola o sin Redis, todo como en KAN-228: el
 * primer envio en el momento y los reintentos por job:webhooks.
 */
export function depsAvisoVenta(db: DbClient, emisor: EmisorWebhook, cola?: ColaTrabajos): DepsAvisoVenta {
  return {
    webhookRepository: new DrizzleWebhookProveedorRepository(db),
    emisor,
    cripto: criptoIntegracion,
    log: logError,
    ...(cola?.modo === "redis" ? { programar: programarEnCola(cola) } : {})
  };
}

/**
 * Se llama cuando una orden queda pagada. Encola el aviso venta.pagada para
 * los proveedores con webhook (await: es un INSERT en el outbox) y lo
 * despacha sin esperar la red del proveedor: con Redis, un job inmediato en
 * la cola "webhooks"; sin Redis (o si encolar falla), el primer envio en el
 * momento, como antes. Nunca lanza ni demora el pago: lo que no salga lo
 * reintenta la cola o job:webhooks.
 */
export function avisarVentaPagada(app: Pick<FastifyInstance, "db" | "emisorWebhook"> & { colaTrabajos?: ColaTrabajos }) {
  return async (ordenId: number): Promise<void> => {
    try {
      const deps = depsAvisoVenta(app.db, app.emisorWebhook, app.colaTrabajos);
      await despacharEntregasWebhook(deps)(await encolarAvisoVenta(deps)(ordenId));
    } catch (err) {
      logError(`No se pudo avisar la venta de la orden ${ordenId} por webhook`, err);
    }
  };
}
