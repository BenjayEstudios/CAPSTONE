import type { FastifyInstance } from "fastify";
import type { CodigoPasarela, PasarelaPago } from "@cotizapp/domain";
import {
  PasarelaSimulada,
  PayPal,
  PAYPAL_URL_PRODUCCION,
  PAYPAL_URL_SANDBOX,
  WEBPAY_INTEGRACION,
  WEBPAY_URL_INTEGRACION,
  WEBPAY_URL_PRODUCCION,
  WebpayPlus
} from "@cotizapp/infrastructure";
import { pasarelasHabilitadas, type Env } from "../config/env.js";

type EnvWebpay = Pick<Env, "WEBPAY_ENTORNO" | "WEBPAY_CODIGO_COMERCIO" | "WEBPAY_API_KEY">;
type EnvPayPal = Partial<Pick<Env, "PAYPAL_ENTORNO" | "PAYPAL_CLIENT_ID" | "PAYPAL_CLIENT_SECRET" | "PAYPAL_CLP_POR_USD">>;

// Selector del adaptador de PasarelaPago (KAN-95, KAN-148).
//  - PASARELA=paypal: sandbox de PayPal (credenciales PAYPAL_CLIENT_ID/SECRET);
//    es lo que se usa mientras no exista cuenta empresa de Webpay.
//  - PASARELA=webpay (default): Webpay Plus; en integracion, sin credenciales
//    propias, usa las publicas de prueba.
//  - PASARELA=simulada (KAN-164, nunca en produccion): aprueba sin pasarela.
// KAN-233: PASARELAS=webpay,paypal habilita varias; se crea un adaptador por
// cada una (crearPasarelasPago) y el comprador elige al pagar. La primera es
// la por defecto.
type EnvPasarelas = EnvWebpay & EnvPayPal & Partial<Pick<Env, "PASARELA" | "PASARELAS">>;

/** La pasarela por defecto (la primera habilitada). */
export function crearPasarelaPago(env: EnvPasarelas): PasarelaPago {
  return crearAdaptador(pasarelasHabilitadas(env)[0]!, env);
}

/** Un adaptador por pasarela habilitada, en orden de preferencia (la por defecto primero). */
export function crearPasarelasPago(env: EnvPasarelas): PasarelaPago[] {
  return pasarelasHabilitadas(env).map((codigo) => crearAdaptador(codigo, env));
}

/**
 * Pasarelas del servidor: las decoradas en pasarelasPago o, si no estan (tests
 * que solo decoran pasarelaPago), solo la por defecto.
 */
export function pasarelasDe(server: FastifyInstance): PasarelaPago[] {
  if (server.hasDecorator("pasarelasPago") && server.pasarelasPago.length > 0) return server.pasarelasPago;
  // Sin ninguna decorada (tests de rutas que no pagan): lista vacia.
  return server.hasDecorator("pasarelaPago") && server.pasarelaPago ? [server.pasarelaPago] : [];
}

/** La pasarela con ese nombre si esta habilitada; si no, la por defecto (respaldo de cada ruta de retorno). */
export function pasarelaORespaldo(server: FastifyInstance, nombre: CodigoPasarela): PasarelaPago {
  return pasarelasDe(server).find((p) => p.nombre === nombre) ?? server.pasarelaPago;
}

function crearAdaptador(codigo: CodigoPasarela, env: EnvWebpay & EnvPayPal): PasarelaPago {
  if (codigo === "simulada") return new PasarelaSimulada();
  if (codigo === "paypal") {
    if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_CLIENT_SECRET) throw new Error("La pasarela paypal requiere PAYPAL_CLIENT_ID y PAYPAL_CLIENT_SECRET");
    return new PayPal({
      clientId: env.PAYPAL_CLIENT_ID,
      clientSecret: env.PAYPAL_CLIENT_SECRET,
      baseUrl: env.PAYPAL_ENTORNO === "produccion" ? PAYPAL_URL_PRODUCCION : PAYPAL_URL_SANDBOX,
      clpPorUsd: env.PAYPAL_CLP_POR_USD
    });
  }
  const produccion = env.WEBPAY_ENTORNO === "produccion";
  return new WebpayPlus({
    codigoComercio: env.WEBPAY_CODIGO_COMERCIO ?? WEBPAY_INTEGRACION.codigoComercio,
    apiKey: env.WEBPAY_API_KEY ?? WEBPAY_INTEGRACION.apiKey,
    baseUrl: produccion ? WEBPAY_URL_PRODUCCION : WEBPAY_URL_INTEGRACION
  });
}
