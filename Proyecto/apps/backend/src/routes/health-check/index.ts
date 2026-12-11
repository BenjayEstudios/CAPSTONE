import type { RouteOptions } from "fastify";

export const healthCheckRoute: RouteOptions = {
  method: "GET",
  url: "/health-check",
  // Lo consultan el healthcheck de Docker (cada 10 s) y vigilar.sh: sin log
  // por request salvo errores (KAN-163).
  logLevel: "warn",
  handler: async (request) => {
    const base = { status: "ok", timestamp: new Date().toISOString() };
    // KAN-237: con REDIS_URL se informa si Redis responde (PING con timeout
    // de 1 s). status sigue "ok" aunque Redis este caido: el backend funciona
    // igual (los correos salen directo) y un 503 haria que Docker lo reiniciara.
    const cola = request.server.colaTrabajos;
    if (cola?.modo !== "redis") return base;
    return { ...base, redis: (await cola.disponible()) ? "ok" : "caido" };
  }
};
