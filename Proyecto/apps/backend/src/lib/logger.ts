import os from "node:os";
import { inspect } from "node:util";
import type { FastifyRequest, FastifyServerOptions } from "fastify";

type LogLevel = "debug" | "info" | "warn" | "error" | "fatal" | "all";

// Formato de los logs (KAN-163). "json": una línea JSON por evento, para
// `docker compose logs`, el tope de json-file del compose y cualquier
// herramienta que los lea; es el default con NODE_ENV=production. "pretty":
// el formato legible de siempre, el default en desarrollo y en los tests.
export type FormatoLog = "json" | "pretty";
export const NIVELES_LOG = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;
export type NivelLog = (typeof NIVELES_LOG)[number];

export function formatoLog(fuente: { LOG_FORMAT?: string; NODE_ENV?: string } = process.env): FormatoLog {
  if (fuente.LOG_FORMAT === "json" || fuente.LOG_FORMAT === "pretty") return fuente.LOG_FORMAT;
  return fuente.NODE_ENV === "production" ? "json" : "pretty";
}

function nivelLog(fuente: { LOG_LEVEL?: string } = process.env): NivelLog {
  return (NIVELES_LOG as readonly string[]).includes(fuente.LOG_LEVEL ?? "") ? (fuente.LOG_LEVEL as NivelLog) : "info";
}

// Logger de Fastify (pino) para buildApp: en "json", una línea por request
// (entrada y respuesta, con tiempo) al nivel LOG_LEVEL; en "pretty", apagado
// como siempre, para no llenar la terminal de desarrollo ni la salida de los
// tests. La URL se loguea sin query string (puede traer tokens, ej. el
// token_ws del retorno de Webpay). Las rutas ruidosas (health-check, que
// Docker consulta cada 10 s) bajan su nivel con `logLevel` en sus RouteOptions.
export function opcionesLoggerFastify(
  env: { LOG_FORMAT?: FormatoLog; LOG_LEVEL?: NivelLog; NODE_ENV?: string },
  destino?: { write: (linea: string) => void }
): FastifyServerOptions["logger"] {
  if (formatoLog(env) !== "json") return false;
  return {
    level: env.LOG_LEVEL ?? "info",
    base: { app: process.env.APP_NAME ?? "cotizapp-backend", environment: process.env.ENVIRONMENT ?? env.NODE_ENV },
    serializers: {
      req: (req: FastifyRequest) => ({
        method: req.method,
        url: req.url.split("?")[0],
        host: req.host,
        remoteAddress: req.ip
      })
    },
    ...(destino ? { stream: destino } : {})
  };
}

const PESO: Record<string, number> = { trace: 10, debug: 20, info: 30, warn: 40, error: 50, fatal: 60, all: 70, silent: Infinity };

// JSON.stringify deja los Error en {}: se pasan a { name, message, stack }.
function reemplazarErrores(_clave: string, valor: unknown) {
  if (valor instanceof Error) return { name: valor.name, message: valor.message, stack: valor.stack, ...(valor as object) };
  return valor;
}

type LogMeta = Record<string, unknown>;

const appIdentifiers = {
  region: process.env.REGION ?? "",
  clusterType: "",
  hostname: os.hostname(),
  app: process.env.APP_NAME ?? "rest",
  version: process.env.APP_VERSION ?? "0.0.0",
  environment: process.env.ENVIRONMENT ?? process.env.NODE_ENV,
  developer: os.userInfo().username
};

function getCallerFileName(): string {
  const stack = new Error().stack?.split("\n") ?? [];
  const callerLine = stack[4] ?? "";
  const match = callerLine.match(/\(([^)]+)\)/) ?? callerLine.match(/at (.*)/);
  return match?.[1]?.trim().replace(/^file:\/\//, "") ?? "unknown";
}

function log(level: LogLevel, message: string, meta: LogMeta = {}): void {
  if (formatoLog() === "json") {
    // "all" (arranque del servidor) se escribe siempre; el resto según LOG_LEVEL.
    if (level !== "all" && PESO[level]! < PESO[nivelLog()]!) return;
    const linea = { time: new Date().toISOString(), level: level === "all" ? "info" : level, msg: message, ...appIdentifiers, ...meta };
    console.log(JSON.stringify(linea, reemplazarErrores));
    return;
  }
  const entry = {
    timestamp: new Date().toISOString(),
    level: `[${level.toUpperCase()}]`,
    message,
    fileName: getCallerFileName(),
    ...appIdentifiers,
    ...meta
  };
  console.log(inspect(entry, { colors: true, depth: null, sorted: true }));
  console.log();
}

export const logger = {
  debug: (message: string, meta?: LogMeta) => log("debug", message, meta),
  info: (message: string, meta?: LogMeta) => log("info", message, meta),
  warn: (message: string, meta?: LogMeta) => log("warn", message, meta),
  error: (message: string, meta?: LogMeta) => log("error", message, meta),
  fatal: (message: string, meta?: LogMeta) => log("fatal", message, meta),
  all: (message: string, meta?: LogMeta) => log("all", message, meta)
};
