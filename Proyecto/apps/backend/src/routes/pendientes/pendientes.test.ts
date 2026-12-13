import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";

// GET /admin/pendientes (2026-12-12).
const SECRET = "secreto-solo-para-test";
let app: FastifyInstance;

const usuarios: Record<number, unknown> = {
  1: { usuario: { id: 1, estado: "activo" }, rol: { permisos: { aprobar_proveedor: "total", liquidar_proveedor: "total" } }, organizacion: { id: 1, tipo: "interna", estado: "activa" } },
  2: { usuario: { id: 2, estado: "activo" }, rol: { permisos: { ver_todas_ordenes: "total" } }, organizacion: { id: 9, tipo: "cliente", estado: "activa" } }
};
const pedidos: string[][] = [];
vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      return usuarios[id] ?? null;
    }
  },
  DrizzlePendientesRepository: class {
    async contar(modulos: string[]) {
      pedidos.push(modulos);
      return Object.fromEntries(modulos.map((m) => [m, 3]));
    }
  }
}));

const bearer = (sub: string) => ({ authorization: `Bearer ${jwt.sign({ sub, organizacionId: 1, rol: "x" }, SECRET)}` });

beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { pendientesRoutes } = await import("./index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.setErrorHandler(errorHandler);
  pendientesRoutes.forEach((r) => app.route(r));
});

describe("GET /admin/pendientes", () => {
  it("401 sin token", async () => {
    expect((await app.inject({ method: "GET", url: "/admin/pendientes" })).statusCode).toBe(401);
  });
  it("solo los contadores que el permiso deja ver, sin cache", async () => {
    const res = await app.inject({ method: "GET", url: "/admin/pendientes", headers: bearer("1") });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ moderacion: 3, proveedores: 3, liquidaciones: 3, anticipos: 3 });
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(pedidos.at(-1)).toEqual(["moderacion", "proveedores", "liquidaciones", "anticipos"]);
  });
  it("un comprador recibe 403", async () => {
    expect((await app.inject({ method: "GET", url: "/admin/pendientes", headers: bearer("2") })).statusCode).toBe(403);
  });
});
