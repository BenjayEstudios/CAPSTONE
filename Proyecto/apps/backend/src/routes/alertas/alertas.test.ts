import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { umbralAlertaPrecio } from "../../lib/umbral-alerta-precio.js";

// GET /alertas/proveedor (KAN-101, KAN-137) con la alerta de precio sobre la
// competencia (KAN-213), con repositorios en memoria. La regla esta en
// packages/application/src/use-cases/alerta-precio.test.ts.
const SECRET = "secreto-solo-para-test";
const usuarios: Record<number, Record<string, string>> = { 4: { ver_ordenes_propias: "total" }, 8: { crear_producto: "total" } };
const pedidas: number[] = [];

// Los Andes: harina $22.490 contra $20.990 (alerta) y posta $12.490 contra $11.490 (en el borde, sin alerta).
const fila = (ofertaId: number, producto: string, mio: number, masBajo: number) => ({
  ofertaId, productoId: ofertaId + 100, producto, formato: null, miPrecio: mio * 10, posicion: 2, total: 2, precioMasBajo: masBajo * 10,
  diferencia: (mio - masBajo) * 10, unidadesPorCaja: 10, miPrecioPorUnidad: mio, precioMasBajoPorUnidad: masBajo, diferenciaPorUnidad: mio - masBajo
});

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      const p = usuarios[id];
      return p ? { usuario: { id, estado: "activo" }, rol: { permisos: p }, organizacion: { id: 2, tipo: "proveedor", estado: "activa" } } : null;
    }
  },
  DrizzleProveedorRepository: class {
    async listarDocumentos() { return []; }
  },
  DrizzleAnaliticaRepository: class {
    async pendientesProveedor() {
      return { stockBajo: [], entregadoSinLiquidar: 0, liquidacionesPendientes: 0, enviosPorDespachar: 0, ofertasPublicadas: 2, ofertasBorrador: 0 };
    }
  },
  DrizzleOfertaRepository: class {
    async comparacion(proveedorId: number) {
      pedidas.push(proveedorId);
      return [fila(10, "Harina sin polvos de hornear", 22490, 20990), fila(25, "Posta negra de vacuno", 12490, 11490)];
    }
  }
}));

let app: FastifyInstance;
beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { alertaRoutes } = await import("./index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.decorate("db", {} as never);
  app.setErrorHandler(errorHandler);
  alertaRoutes.forEach((r) => app.route(r));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv("JWT_SECRET", SECRET);
});

const auth = (sub: number) => ({ authorization: `Bearer ${jwt.sign({ sub: String(sub), organizacionId: 2, rol: "x" }, SECRET)}` });

describe("GET /alertas/proveedor", () => {
  it("sin token 401; sin ver_ordenes_propias 403", async () => {
    expect((await app.inject({ method: "GET", url: "/alertas/proveedor" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/alertas/proveedor", headers: auth(8) })).statusCode).toBe(403);
  });

  it("KAN-213: trae precios sobre la competencia por unidad, sin la oferta en el borde ni el proveedor mas barato", async () => {
    pedidas.length = 0;
    const r = await app.inject({ method: "GET", url: "/alertas/proveedor", headers: auth(4) });
    expect(r.statusCode).toBe(200);
    expect(pedidas).toEqual([2]);
    const alertas = r.json().preciosSobreCompetencia;
    expect(alertas).toEqual([
      {
        ofertaId: 10, productoId: 110, producto: "Harina sin polvos de hornear", formato: null, unidadesPorCaja: 10, miPrecio: 224900,
        miPrecioPorUnidad: 22490, precioMasBajoPorUnidad: 20990, diferenciaPorUnidad: 1500, diferenciaPct: 7.1, umbral: 1049, posicion: 2, total: 2
      }
    ]);
    expect(JSON.stringify(alertas)).not.toMatch(/proveedor/i);
  });

  it("KAN-213: el umbral se configura con ALERTA_PRECIO_UMBRAL_CLP y ALERTA_PRECIO_UMBRAL_PCT", async () => {
    vi.stubEnv("ALERTA_PRECIO_UMBRAL_CLP", "500");
    const r = await app.inject({ method: "GET", url: "/alertas/proveedor", headers: auth(4) });
    expect(r.json().preciosSobreCompetencia.map((a: { ofertaId: number; umbral: number }) => [a.ofertaId, a.umbral])).toEqual([[25, 574], [10, 1049]]); // de mayor a menor diferencia en %
  });
});

describe("umbralAlertaPrecio (env)", () => {
  it("default de la decision; valores del entorno; vacios o invalidos vuelven al default", () => {
    expect(umbralAlertaPrecio({})).toEqual({ clp: 1000, pct: 5 });
    expect(umbralAlertaPrecio({ ALERTA_PRECIO_UMBRAL_CLP: "1500", ALERTA_PRECIO_UMBRAL_PCT: "3" })).toEqual({ clp: 1500, pct: 3 });
    expect(umbralAlertaPrecio({ ALERTA_PRECIO_UMBRAL_CLP: "", ALERTA_PRECIO_UMBRAL_PCT: "abc" })).toEqual({ clp: 1000, pct: 5 });
    expect(umbralAlertaPrecio({ ALERTA_PRECIO_UMBRAL_CLP: "-1" })).toEqual({ clp: 1000, pct: 5 });
  });
});
