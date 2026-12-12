import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";

// Rutas de ordenes de venta del proveedor (2026-12-12) con repositorios en
// memoria: auth y permisos, validacion, propiedad del envio y codigos de error.
const SECRET = "secreto-solo-para-test";
let app: FastifyInstance;

const ctx = (id: number, tipo: string, orgId: number) => ({
  usuario: { id, estado: "activo", organizacionId: orgId, nombre: `U${id}`, email: `u${id}@x.test` },
  rol: { permisos: { ver_ordenes_propias: "total" } },
  organizacion: { id: orgId, tipo, estado: "activa" }
});
const usuarios: Record<number, unknown> = { 3: ctx(3, "proveedor", 2), 5: ctx(5, "cliente", 4) };
const envios: Record<number, { id: number; ordenId: number; proveedorId: number; estado: string; comisionPct: string; comisionMonto: number; costoDespacho: number; subtotal: number }> = {
  1: { id: 1, ordenId: 100, proveedorId: 2, estado: "despachado", comisionPct: "10.00", comisionMonto: 500, costoDespacho: 1000, subtotal: 5000 },
  7: { id: 7, ordenId: 101, proveedorId: 9, estado: "por_despachar", comisionPct: "10.00", comisionMonto: 500, costoDespacho: 1000, subtotal: 5000 }
};

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      return usuarios[id] ?? null;
    }
  },
  DrizzleOrdenRepository: class {
    async buscarEnvio(id: number) {
      return envios[id] ?? null;
    }
    async resumenVentas() {
      return { porDespachar: 2, enPreparacion: 1, ultima: { envioId: 1, ordenId: 100, folio: "CM-100", cliente: "El Fogón", fecha: new Date("2026-12-12T12:00:00Z") } };
    }
    async anularLineas(id: number, planificar: (c: unknown) => Promise<unknown>) {
      const e = envios[id]!;
      await planificar({
        envio: e,
        orden: { id: e.ordenId, codigo: "CM-100", estado: "despachada", estadoPago: "pagado", comisionTotal: 500 },
        lineas: [{ id: 11, totalLinea: 5000, anuladaEn: null }],
        hermanos: [e]
      });
    }
  },
  DrizzleDocumentoTributarioRepository: class {},
  DrizzleModeracionRepository: class {}
}));

const bearer = (sub: string) => ({ authorization: `Bearer ${jwt.sign({ sub, organizacionId: 1, rol: "x" }, SECRET)}` });

beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { ventasProveedorRoutes } = await import("./index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.setErrorHandler(errorHandler);
  ventasProveedorRoutes.forEach((r) => app.route(r));
  await app.ready();
});

describe("GET /proveedor/ventas/resumen", () => {
  it("sin token 401; cliente 403; proveedor ve el badge y la ultima venta", async () => {
    expect((await app.inject({ method: "GET", url: "/proveedor/ventas/resumen" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/proveedor/ventas/resumen", headers: bearer("5") })).statusCode).toBe(403);
    const r = await app.inject({ method: "GET", url: "/proveedor/ventas/resumen", headers: bearer("3") });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ porDespachar: 2, enPreparacion: 1, pendientes: 3, ultima: { envioId: 1, folio: "CM-100" } });
  });
});

describe("GET /proveedor/ventas/:id", () => {
  it("un envio de otro proveedor o inexistente es 404; id invalido 400", async () => {
    expect((await app.inject({ method: "GET", url: "/proveedor/ventas/7", headers: bearer("3") })).json().error.code).toBe("ENVIO_NO_ENCONTRADO");
    expect((await app.inject({ method: "GET", url: "/proveedor/ventas/99", headers: bearer("3") })).statusCode).toBe(404);
    expect((await app.inject({ method: "GET", url: "/proveedor/ventas/abc", headers: bearer("3") })).statusCode).toBe(400);
  });
});

describe("POST /proveedor/ventas/:id/anular", () => {
  const url = "/proveedor/ventas/1/anular";
  it("valida el cuerpo antes de tocar nada", async () => {
    expect((await app.inject({ method: "POST", url, headers: bearer("3"), payload: { lineas: [], motivo: "sin_stock" } })).statusCode).toBe(400);
    expect((await app.inject({ method: "POST", url, headers: bearer("3"), payload: { lineas: [11], motivo: "porque_si" } })).statusCode).toBe(400);
    expect((await app.inject({ method: "POST", url, headers: bearer("3"), payload: { lineas: [11], motivo: "otro" } })).statusCode).toBe(400);
  });
  it("cliente 403; envio ajeno 404; envio ya despachado 409 ENVIO_NO_ANULABLE", async () => {
    expect((await app.inject({ method: "POST", url, headers: bearer("5"), payload: { lineas: [11], motivo: "sin_stock" } })).statusCode).toBe(403);
    expect((await app.inject({ method: "POST", url: "/proveedor/ventas/7/anular", headers: bearer("3"), payload: { lineas: [11], motivo: "sin_stock" } })).statusCode).toBe(404);
    const r = await app.inject({ method: "POST", url, headers: bearer("3"), payload: { lineas: [11], motivo: "sin_stock" } });
    expect(r.statusCode).toBe(409);
    expect(r.json().error.code).toBe("ENVIO_NO_ANULABLE");
  });
});
