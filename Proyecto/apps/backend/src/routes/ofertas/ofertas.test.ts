import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";

// Rutas de ofertas (KAN-146): guardias, codigos HTTP y cableado, con
// repositorios en memoria. Las reglas estan en ofertas.use-cases.test.ts.
const SECRET = "secreto-solo-para-test";
const PERMISOS: Record<number, Record<string, string>> = { 4: { publicar_precio_stock: "total" }, 8: { ver_ordenes_propias: "total" } };
const ofertas = new Map<number, Record<string, unknown>>();

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      const permisos = PERMISOS[id];
      return permisos
        ? { usuario: { id, estado: "activo" }, rol: { codigo: "proveedor", permisos }, organizacion: { id: 2, tipo: "proveedor", estado: "activa" } }
        : null;
    }
  },
  DrizzleOfertaRepository: class {
    async listarDeProveedor() { return { items: [...ofertas.values()], total: ofertas.size }; }
    async productosDisponibles() { return { items: [], total: 0 }; }
    async buscarPorId(id: number) { return ofertas.get(id) ?? null; }
    async buscarPorProductoYProveedor() { return null; }
    async productoParaOfertar(id: number) {
      // El 10 tiene referencia (por unidad) $5.490 con tope de 30 %: maximo $7.137 por unidad.
      return id === 10
        ? { id, nombre: "Crema", estado: "publicado", precioReferencia: 5490, topeSobreReferenciaPct: 30 }
        : { id, nombre: "P", estado: "publicado", precioReferencia: null, topeSobreReferenciaPct: null };
    }
    async tieneVentas() { return false; }
    async crear(n: Record<string, unknown>) {
      const o = { id: 50, ...n };
      ofertas.set(50, o);
      return o;
    }
    async actualizar(id: number, c: Record<string, unknown>) {
      ofertas.set(id, { ...ofertas.get(id), ...c });
      return ofertas.get(id);
    }
    async eliminar(id: number) { ofertas.delete(id); }
    async comparacion() {
      // Harina: mi saco a $22.490 contra $20.990 (alerta, KAN-213). Aceite: soy el mas barato.
      return [
        { ofertaId: 10, productoId: 5, producto: "Harina", formato: "Saco 25 kg", miPrecio: 22490, posicion: 2, total: 2, precioMasBajo: 20990, diferencia: 1500,
          unidadesPorCaja: 1, miPrecioPorUnidad: 22490, precioMasBajoPorUnidad: 20990, diferenciaPorUnidad: 1500 },
        { ofertaId: 1, productoId: 1, producto: "Aceite", formato: "Bidon 5 L", miPrecio: 49960, posicion: 1, total: 2, precioMasBajo: 49960, diferencia: 0,
          unidadesPorCaja: 4, miPrecioPorUnidad: 12490, precioMasBajoPorUnidad: 12490, diferenciaPorUnidad: 0 }
      ];
    }
  },
  DrizzleModeracionRepository: class {}
}));

let app: FastifyInstance;
beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { ofertaRoutes } = await import("./index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.decorate("db", {} as never);
  app.setErrorHandler(errorHandler);
  ofertaRoutes.forEach((r) => app.route(r));
});

const auth = (sub: number) => ({ authorization: `Bearer ${jwt.sign({ sub: String(sub), organizacionId: 2, rol: "x" }, SECRET)}` });
const PROVEEDOR = auth(4);

describe("rutas de ofertas", () => {
  it("sin token 401; sin publicar_precio_stock 403", async () => {
    expect((await app.inject({ method: "GET", url: "/ofertas" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/ofertas", headers: auth(8) })).statusCode).toBe(403);
  });

  it("crear 201, leer, editar, pausar y no borrar lo publicado", async () => {
    const c = await app.inject({
      method: "POST", url: "/ofertas", headers: PROVEEDOR,
      payload: { productoId: 15, precioUnitario: 1450, modalidadEntrega: "ambos" }
    });
    expect(c.statusCode).toBe(201);
    expect(c.json()).toMatchObject({ oferta: { id: 50, estado: "publicada" }, revisionPrecio: null });
    expect((await app.inject({ method: "GET", url: "/ofertas/50", headers: PROVEEDOR })).statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: "/ofertas/productos-disponibles", headers: PROVEEDOR })).statusCode).toBe(200);
    const p = await app.inject({ method: "PATCH", url: "/ofertas/50", headers: PROVEEDOR, payload: { estado: "pausada" } });
    expect(p.json().oferta.estado).toBe("pausada");
    const d = await app.inject({ method: "DELETE", url: "/ofertas/50", headers: PROVEEDOR });
    expect(d.statusCode).toBe(409);
    expect(d.json().error.code).toBe("OFERTA_NO_ELIMINABLE");
  });

  it("KAN-212: el tope compara el precio por unidad de la caja; el 409 trae el maximo por caja", async () => {
    const sobre = await app.inject({
      method: "POST", url: "/ofertas", headers: PROVEEDOR,
      payload: { productoId: 10, precioUnitario: 86400, unidadesPorCaja: 12, modalidadEntrega: "ambos" }
    });
    expect(sobre.statusCode).toBe(409);
    expect(sobre.json().error).toMatchObject({
      code: "PRECIO_SOBRE_TOPE",
      detalle: { precioMaximo: 7137, precioPorUnidad: 7200, unidadesPorCaja: 12, precioMaximoPorCaja: 85644 }
    });
    // La misma caja a $84.000 son $7.000 por unidad: se publica aunque supere la referencia.
    const bajo = await app.inject({
      method: "POST", url: "/ofertas", headers: PROVEEDOR,
      payload: { productoId: 10, precioUnitario: 84000, unidadesPorCaja: 12, modalidadEntrega: "ambos" }
    });
    expect(bajo.statusCode).toBe(201);
    expect(bajo.json().revisionPrecio).toBeNull();
    ofertas.delete(50);
  });

  it("KAN-213: /ofertas/comparacion marca la alerta de precio sobre la competencia", async () => {
    const r = await app.inject({ method: "GET", url: "/ofertas/comparacion", headers: PROVEEDOR });
    expect(r.statusCode).toBe(200);
    expect(r.json().items.map((c: { ofertaId: number; alerta: unknown }) => [c.ofertaId, c.alerta])).toEqual([
      [10, { umbral: 1049, diferenciaPct: 7.1 }],
      [1, null]
    ]);
  });

  it("borrador se elimina con 204; id invalido 400", async () => {
    ofertas.set(51, { id: 51, proveedorId: 2, estado: "borrador" });
    expect((await app.inject({ method: "DELETE", url: "/ofertas/51", headers: PROVEEDOR })).statusCode).toBe(204);
    expect((await app.inject({ method: "GET", url: "/ofertas/abc", headers: PROVEEDOR })).statusCode).toBe(400);
  });
});
