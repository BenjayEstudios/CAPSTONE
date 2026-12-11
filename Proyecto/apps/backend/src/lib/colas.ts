import {
  claveTrabajo,
  COLA_CORREOS,
  correoEnCola,
  manejadorEntregarWebhook,
  manejadorEnviarCorreo,
  TRABAJO_ENVIAR_CORREO,
  type DepsAvisoVenta,
  type ManejadoresTrabajos
} from "@cotizapp/application";
import type { ColaTrabajos, ServicioCorreo } from "@cotizapp/domain";
import { ColaTrabajosBullMQ, ColaTrabajosEnMemoria } from "@cotizapp/infrastructure";
import type { Env } from "../config/env.js";

type EnvCola = Pick<Env, "REDIS_URL" | "COLA_INTENTOS" | "COLA_BACKOFF_MS" | "COLA_CONCURRENCIA" | "COLA_PREFIJO">;
type Log = (mensaje: string, error?: unknown) => void;

// Cola de trabajos (KAN-237). Con REDIS_URL: BullMQ con reintentos. Sin
// REDIS_URL: la cola en memoria, sincrona y de un intento, que solo usa el
// reintento manual del admin (los correos no pasan por ella: salen directo,
// como antes de KAN-237).
export function crearColaTrabajos(env: EnvCola, log: Log): ColaTrabajos {
  if (!env.REDIS_URL) return new ColaTrabajosEnMemoria({ intentos: 1, procesarAlEncolar: true });
  return new ColaTrabajosBullMQ({
    url: env.REDIS_URL,
    prefijo: env.COLA_PREFIJO,
    intentos: env.COLA_INTENTOS,
    backoffMs: env.COLA_BACKOFF_MS,
    concurrencia: env.COLA_CONCURRENCIA,
    log
  });
}

/** Lo que sabe procesar la cola. Agregar un trabajo nuevo = su manejador aca y su nombre en TRABAJOS_POR_COLA (domain). */
export function crearManejadoresTrabajos(deps: { servicioCorreo: ServicioCorreo; avisoVenta?: DepsAvisoVenta }): ManejadoresTrabajos {
  return {
    [claveTrabajo(COLA_CORREOS, TRABAJO_ENVIAR_CORREO)]: manejadorEnviarCorreo(deps.servicioCorreo),
    // KAN-237: despacho de una entrega del outbox proveedor_webhook_entrega.
    ...(deps.avisoVenta ? { [claveTrabajo("webhooks", "entregar")]: manejadorEntregarWebhook(deps.avisoVenta) } : {})
  };
}

/**
 * Para los scripts job:* (otro proceso, sin workers): la misma cola, solo
 * para agendar. Espera la conexion un momento; si Redis no esta, sigue igual
 * (lo no agendado lo recoge el siguiente barrido).
 */
export async function crearColaParaScript(env: EnvCola, log: Log): Promise<ColaTrabajos> {
  const cola = crearColaTrabajos(env, log);
  if (cola instanceof ColaTrabajosBullMQ && !(await cola.esperarConexion(3000))) log("Redis no respondio a tiempo: el script sigue sin la cola");
  return cola;
}

/**
 * El correo de los avisos de pago: con Redis, encolado (el retorno de la
 * pasarela no espera al SMTP y un fallo se reintenta); sin Redis, el mismo
 * servicio directo de siempre.
 */
export function crearCorreoDiferido(cola: ColaTrabajos, servicioCorreo: ServicioCorreo, log: Log): ServicioCorreo {
  if (cola.modo !== "redis") return servicioCorreo;
  return correoEnCola({ colaTrabajos: cola, respaldo: servicioCorreo, log });
}
