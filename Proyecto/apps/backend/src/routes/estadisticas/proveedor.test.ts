import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";

// GET /estadisticas/proveedor (KAN-134, KAN-218): porComuna, dias de Chile y
// 403 a un comprador, con repositorios simulados.
const SECRET = "secreto-solo-para-test";
const rangos: unknown[] = [];
vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      return { usuario: { id, estado: "activo" }, rol: { permisos: { ver_ordenes_propias: "total" } }, organizacion: { id: 2, tipo: "proveedor", estado: "activa" } };
    }
  },
  // La 2 es proveedor; la 6 es una organizacion compradora (buscarPorId -> null).
  DrizzleProveedorRepository: class {
    async buscarPorId(id: number) {
      return id === 2 ? { id, tipo: "proveedor", estado: "activa" } : null;
    }
  },
  DrizzleEventoAnaliticoRepository: class {
    async conteoPorOfertaDia(r: unknown) {
      rangos.push(r);
      // 01:00 UTC del 2 de octubre = 22:00 del 1 en Chile (UTC-3)
      return [{ ofertaId: 1, productoId: 1, producto: "Aceite", hora: "2026-10-02T01", tipo: "vista_producto", total: 5 }];
    }
    async conteoPorComuna() {
      return [{ comunaId: 20, comuna: "Nunoa", vistas: 5, clicks: 1, cubre: true }];
    }
  }
}));

let app: FastifyInstance;
const get = (url: string, organizacionId?: number) =>
  app.inject({ method: "GET", url, headers: { authorization: `Bearer ${jwt.sign({ sub: "4", organizacionId, rol: "x" }, SECRET)}` } });

beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { estadisticasRoutes } = await import("./index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.setErrorHandler(errorHandler);
  estadisticasRoutes.forEach((r) => app.route(r));
});

describe("GET /estadisticas/proveedor (KAN-134)", () => {
  it("trae porComuna y agrupa por dia de Chile", async () => {
    const r = await get("/estadisticas/proveedor?desde=2026-10-01&hasta=2026-10-02", 2);
    expect(r.statusCode).toBe(200);
    const body = r.json();
    expect(body.porComuna).toEqual([{ comunaId: 20, comuna: "Nunoa", vistas: 5, clicks: 1, cubre: true }]);
    expect(body.porDia).toEqual([
      { fecha: "2026-10-01", vistas: 5, clicks: 0 },
      { fecha: "2026-10-02", vistas: 0, clicks: 0 }
    ]);
    // El rango va de medianoche de Chile a medianoche de Chile.
    expect(rangos.at(-1)).toEqual({ desde: new Date("2026-10-01T03:00:00.000Z"), hastaExclusivo: new Date("2026-10-03T03:00:00.000Z") });
  });
  it("sin organizacion en el token: 403", async () => {
    const r = await get("/estadisticas/proveedor");
    expect(r.statusCode).toBe(403);
  });
  it("un comprador (organizacion que no es proveedor): 403 FORBIDDEN, no un 200 vacio", async () => {
    const n = rangos.length;
    const r = await get("/estadisticas/proveedor", 6);
    expect(r.statusCode).toBe(403);
    expect(r.json().error.code).toBe("FORBIDDEN");
    expect(rangos).toHaveLength(n);
  });
});
