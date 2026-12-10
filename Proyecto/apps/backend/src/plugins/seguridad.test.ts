import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import cors from "@fastify/cors";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadEnv } from "../config/env.js";
import { healthCheckRoute } from "../routes/health-check/index.js";
import { registrarCabecerasSeguridad } from "./seguridad.js";

const base = { DATABASE_URL: "mysql://x", JWT_SECRET: "s" };
const uploads = mkdtempSync(path.join(tmpdir(), "cotizapp-seguridad-"));
mkdirSync(path.join(uploads, "productos", "1"), { recursive: true });
writeFileSync(path.join(uploads, "productos", "1", "foto.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47]));

// Mismo orden que server/app.ts: CORS, helmet, static de /uploads y rutas.
async function armar(variables: Record<string, string> = {}): Promise<FastifyInstance> {
  const env = loadEnv({ ...base, ...variables });
  const app = Fastify({ logger: false });
  await app.register(cors, { origin: env.CORS_ORIGIN });
  await registrarCabecerasSeguridad(app, env);
  await app.register(fastifyStatic, { root: uploads, prefix: "/uploads/", index: false, list: false });
  app.route(healthCheckRoute);
  // Igual que los retornos de pago (routes/pagos): 303 al ecommerce.
  app.get("/pagos/webpay/retorno", (_req, reply) => reply.redirect("http://localhost:4200/checkout/resultado?orden=1", 303));
  await app.ready();
  return app;
}

let http: FastifyInstance;
let https: FastifyInstance;
let sinCabeceras: FastifyInstance;

beforeAll(async () => {
  http = await armar();
  https = await armar({ PUBLIC_BASE_URL: "https://cotizapp.duckdns.org" });
  sinCabeceras = await armar({ SECURITY_HEADERS: "false" });
});

afterAll(async () => {
  await Promise.all([http.close(), https.close(), sinCabeceras.close()]);
  rmSync(uploads, { recursive: true, force: true });
});

describe("SECURITY_HEADERS (KAN-224)", () => {
  it("activado por defecto; false lo apaga", () => {
    expect(loadEnv(base).SECURITY_HEADERS).toBe(true);
    expect(loadEnv({ ...base, SECURITY_HEADERS: "false" }).SECURITY_HEADERS).toBe(false);
    expect(() => loadEnv({ ...base, SECURITY_HEADERS: "si" })).toThrow();
  });
});

describe("cabeceras de seguridad en la API (KAN-224)", () => {
  it("una respuesta JSON lleva las cabeceras de helmet con CSP de API", async () => {
    const r = await http.inject({ method: "GET", url: "/health-check" });
    expect(r.statusCode).toBe(200);
    expect(r.headers["content-security-policy"]).toBe("default-src 'none';base-uri 'none';form-action 'none';frame-ancestors 'none'");
    expect(r.headers["x-content-type-options"]).toBe("nosniff");
    expect(r.headers["x-frame-options"]).toBe("DENY");
    expect(r.headers["referrer-policy"]).toBe("no-referrer");
    expect(r.headers["cross-origin-resource-policy"]).toBe("cross-origin");
    expect(r.headers["cross-origin-opener-policy"]).toBe("same-origin");
    expect(r.headers["x-powered-by"]).toBeUndefined();
  });

  it("HSTS solo si la URL pública es https", async () => {
    expect((await http.inject({ method: "GET", url: "/health-check" })).headers["strict-transport-security"]).toBeUndefined();
    const r = await https.inject({ method: "GET", url: "/health-check" });
    expect(r.headers["strict-transport-security"]).toBe("max-age=15552000");
  });

  it("/uploads se puede cargar desde otro origen (CORP cross-origin)", async () => {
    const r = await http.inject({ method: "GET", url: "/uploads/productos/1/foto.png", headers: { origin: "http://localhost:4200" } });
    expect(r.statusCode).toBe(200);
    expect(r.headers["cross-origin-resource-policy"]).toBe("cross-origin");
    expect(r.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("el retorno de pago sigue redirigiendo al ecommerce", async () => {
    const r = await http.inject({ method: "GET", url: "/pagos/webpay/retorno" });
    expect(r.statusCode).toBe(303);
    expect(r.headers.location).toBe("http://localhost:4200/checkout/resultado?orden=1");
    expect(r.headers["content-security-policy"]).toBeDefined();
  });

  it("CORS sigue funcionando con helmet (preflight de un frontend)", async () => {
    const r = await http.inject({
      method: "OPTIONS",
      url: "/health-check",
      headers: { origin: "http://localhost:4300", "access-control-request-method": "GET" }
    });
    expect(r.headers["access-control-allow-origin"]).toBe("http://localhost:4300");
  });

  it("también en los 404", async () => {
    const r = await http.inject({ method: "GET", url: "/no-existe" });
    expect(r.statusCode).toBe(404);
    expect(r.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("SECURITY_HEADERS=false no agrega ninguna", async () => {
    const r = await sinCabeceras.inject({ method: "GET", url: "/health-check" });
    expect(r.headers["content-security-policy"]).toBeUndefined();
    expect(r.headers["x-content-type-options"]).toBeUndefined();
  });
});
