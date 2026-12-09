import helmet, { type FastifyHelmetOptions } from "@fastify/helmet";
import type { FastifyInstance } from "fastify";
import type { Env } from "../config/env.js";

// Cabeceras de seguridad HTTP (KAN-224) con @fastify/helmet.
//
// La API es JSON detrás de Nginx (que no agrega cabeceras de seguridad en
// /api/, ver infra/nginx/snippets) y los frontends viven en otros orígenes
// en desarrollo (localhost:4200/4300 -> :8000). Por eso:
// - CSP de API: nada se carga ni se enmarca desde una respuesta de la API.
//   La API no sirve HTML: los retornos de pago (/pagos/*/retorno) son
//   redirecciones 303 al ecommerce, y la CSP de una redirección no afecta a
//   la página de destino. Si alguna ruta llega a servir HTML, que declare su
//   propia política en sus RouteOptions: `helmet: { contentSecurityPolicy: {...} }`.
// - Cross-Origin-Resource-Policy: cross-origin, para que un frontend en otro
//   origen pueda cargar /uploads/... (en dev los sirve el backend). La API no
//   usa cookies (el JWT va en Authorization), así que CORP no protege nada
//   en las respuestas JSON.
// - HSTS solo si la URL pública es https (PUBLIC_BASE_URL, que el compose de
//   prod arma con PUBLIC_SCHEME). En HTTP el navegador lo ignora, pero no se
//   manda para no prometer algo que no es cierto.
export function opcionesCabecerasSeguridad(env: Pick<Env, "PUBLIC_BASE_URL">): FastifyHelmetOptions {
  const https = new URL(env.PUBLIC_BASE_URL).protocol === "https:";
  return {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"],
        frameAncestors: ["'none'"]
      }
    },
    crossOriginResourcePolicy: { policy: "cross-origin" },
    // La API no abre ventanas ni se embebe; los defaults de helmet sirven.
    crossOriginOpenerPolicy: { policy: "same-origin" },
    frameguard: { action: "deny" },
    referrerPolicy: { policy: "no-referrer" },
    // 180 días, sin includeSubDomains ni preload: QA vive en un subdominio de
    // DuckDNS y volver a HTTP (infra/deploy/README.md) debe seguir siendo
    // posible sin esperar un año a que los navegadores lo olviden.
    strictTransportSecurity: https ? { maxAge: 15_552_000, includeSubDomains: false, preload: false } : false
  };
}

// Registra helmet para todas las rutas. Con SECURITY_HEADERS=false no hace
// nada (para depurar; en producción va siempre activado).
export async function registrarCabecerasSeguridad(
  app: FastifyInstance,
  env: Pick<Env, "PUBLIC_BASE_URL" | "SECURITY_HEADERS">
): Promise<void> {
  if (!env.SECURITY_HEADERS) return;
  await app.register(helmet, opcionesCabecerasSeguridad(env));
}
