import Fastify from "fastify";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadEnv } from "../config/env.js";
import { healthCheckRoute } from "../routes/health-check/index.js";
import { formatoLog, logger, opcionesLoggerFastify } from "./logger.js";

const base = { DATABASE_URL: "mysql://x", JWT_SECRET: "s" };

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("formato de logs (KAN-163)", () => {
  it("json en producción, pretty en el resto; LOG_FORMAT manda", () => {
    expect(formatoLog({ NODE_ENV: "production" })).toBe("json");
    expect(formatoLog({ NODE_ENV: "development" })).toBe("pretty");
    expect(formatoLog({})).toBe("pretty");
    expect(formatoLog({ NODE_ENV: "production", LOG_FORMAT: "pretty" })).toBe("pretty");
    expect(formatoLog({ LOG_FORMAT: "json" })).toBe("json");
  });

  it("env: LOG_LEVEL info por defecto y validado", () => {
    expect(loadEnv(base).LOG_LEVEL).toBe("info");
    expect(loadEnv({ ...base, LOG_LEVEL: "debug", LOG_FORMAT: "json" })).toMatchObject({ LOG_LEVEL: "debug", LOG_FORMAT: "json" });
    expect(() => loadEnv({ ...base, LOG_LEVEL: "verbose" })).toThrow();
  });

  it("sin producción el logger de Fastify queda apagado (tests y dev sin ruido)", () => {
    expect(opcionesLoggerFastify(loadEnv(base))).toBe(false);
  });

  it("en producción Fastify loguea JSON a nivel info, sin query string y sin el health-check", async () => {
    const lineas: string[] = [];
    const env = loadEnv({ ...base, NODE_ENV: "production" });
    const app = Fastify({ logger: opcionesLoggerFastify(env, { write: (l) => lineas.push(l) }) });
    app.route(healthCheckRoute);
    app.get("/pagos/webpay/retorno", async () => ({ ok: true }));
    await app.inject({ method: "GET", url: "/health-check" });
    expect(lineas).toEqual([]);
    await app.inject({ method: "GET", url: "/pagos/webpay/retorno?token_ws=secreto" });
    await app.close();

    const eventos = lineas.map((l) => JSON.parse(l) as Record<string, unknown>);
    const entrada = eventos.find((e) => e.msg === "incoming request") as { level: number; req: { url: string }; app: string };
    expect(entrada.level).toBe(30);
    expect(entrada.req.url).toBe("/pagos/webpay/retorno");
    expect(entrada.app).toBeDefined();
    expect(eventos.some((e) => e.msg === "request completed" && typeof e.responseTime === "number")).toBe(true);
    expect(lineas.join("")).not.toContain("secreto");
  });

  it("logger propio: una línea JSON por evento en producción, con errores serializados y LOG_LEVEL", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LOG_FORMAT", "");
    vi.stubEnv("LOG_LEVEL", "info");
    const salida = vi.spyOn(console, "log").mockImplementation(() => {});
    logger.debug("no sale");
    logger.error("falló algo", { err: new Error("detalle") });
    expect(salida).toHaveBeenCalledTimes(1);
    const linea = JSON.parse(String(salida.mock.calls[0]![0])) as { level: string; msg: string; err: { message: string } };
    expect(linea).toMatchObject({ level: "error", msg: "falló algo", err: { message: "detalle" } });
  });
});
