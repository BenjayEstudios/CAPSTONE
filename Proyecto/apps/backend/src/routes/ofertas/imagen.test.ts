import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";

// KAN-229: GET /ofertas trae producto.imagenUrl (la imagen principal del
// producto) y el PATCH responde la oferta con el mismo campo, porque la app
// reemplaza la oferta de su lista con esa respuesta. Repositorios en memoria.
const SECRET = "secreto-solo-para-test";
const IMAGEN = "http://localhost:8000/uploads/productos/1/aceite.jpg";
const oferta = {
  id: 1, productoId: 1, proveedorId: 2, precioUnitario: 49960, precioPorUnidad: 12490, unidadesPorCaja: 4,
  cajasDisponibles: 40, cajasIniciales: 47, minimoCompra: 1, plazoHoras: 24, modalidadEntrega: "ambos",
  notasCliente: null, estado: "publicada", actualizadaEn: new Date("2026-12-10T12:13:29.000Z"),
  producto: {
    id: 1, sku: "ACE-0001", ean: null, nombre: "Aceite vegetal maravilla", formato: "Bidón 5 L", unidad: "L",
    contenido: 5, precioReferencia: 12990, topeSobreReferenciaPct: 30, imagenUrl: IMAGEN
  }
};
const ofertas = new Map<number, Record<string, unknown>>([[1, oferta]]);

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      return id === 4
        ? { usuario: { id, estado: "activo" }, rol: { codigo: "proveedor", permisos: { publicar_precio_stock: "total" } }, organizacion: { id: 2, tipo: "proveedor", estado: "activa" } }
        : null;
    }
  },
  DrizzleOfertaRepository: class {
    async listarDeProveedor() { return { items: [...ofertas.values()], total: ofertas.size }; }
    async buscarPorId(id: number) { return ofertas.get(id) ?? null; }
    async tieneVentas() { return false; }
    async actualizar(id: number, c: Record<string, unknown>) {
      ofertas.set(id, { ...ofertas.get(id), ...c });
      return ofertas.get(id);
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
const PROVEEDOR = { authorization: `Bearer ${jwt.sign({ sub: "4", organizacionId: 2, rol: "x" }, SECRET)}` };

describe("imagen del producto en las ofertas del proveedor (KAN-229)", () => {
  it("GET /ofertas trae producto.imagenUrl sin cambiar el resto de la forma", async () => {
    const r = await app.inject({ method: "GET", url: "/ofertas?pagina=1&tamano=100", headers: PROVEEDOR });
    expect(r.statusCode).toBe(200);
    const body = r.json();
    expect(body).toMatchObject({ total: 1, pagina: 1, tamano: 100 });
    expect(body.items[0].producto).toEqual({
      id: 1, sku: "ACE-0001", ean: null, nombre: "Aceite vegetal maravilla", formato: "Bidón 5 L", unidad: "L",
      contenido: 5, precioReferencia: 12990, topeSobreReferenciaPct: 30, imagenUrl: IMAGEN
    });
  });

  it("PATCH /ofertas/:id responde la oferta con la misma imagenUrl (la app reemplaza su item con ella)", async () => {
    const r = await app.inject({ method: "PATCH", url: "/ofertas/1", headers: PROVEEDOR, payload: { estado: "pausada" } });
    expect(r.statusCode).toBe(200);
    expect(r.json().oferta).toMatchObject({ estado: "pausada", producto: { imagenUrl: IMAGEN } });
  });
});
