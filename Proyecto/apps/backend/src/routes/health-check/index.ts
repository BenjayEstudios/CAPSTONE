import type { RouteOptions } from "fastify";

export const healthCheckRoute: RouteOptions = {
  method: "GET",
  url: "/health-check",
  // Lo consultan el healthcheck de Docker (cada 10 s) y vigilar.sh: sin log
  // por request salvo errores (KAN-163).
  logLevel: "warn",
  handler: async () => {
    return { status: "ok", timestamp: new Date().toISOString() };
  }
};
