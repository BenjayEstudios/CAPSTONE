import Fastify, { type FastifyInstance } from "fastify";
import jwt from "jsonwebtoken";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Producto } from "@cotizapp/domain";

// KAN-222: la atribucion CC BY-SA de una foto ajena entra por
// PUT /productos/:id/imagenes (aditiva) y sale en la ficha publica.
const SECRET = "secreto-solo-para-test";
const OFF = {
  fuente: "Open Food Facts",
  autor: "contribuidor-off",
  licencia: "CC BY-SA 3.0",
  licenciaUrl: "https://creativecommons.org/licenses/by-sa/3.0/deed.es",
  urlFuente: "https://world.openfoodfacts.org/product/7801234567890"
};
const producto: Producto = {
  id: 1, categoriaId: 8, sku: "ACE-1", ean: null, nombre: "Aceite", marca: null, formato: null, contenido: null, unidad: "L",
  descripcion: null, precioReferencia: 1000, topeSobreReferenciaPct: null, imagenes: [], estado: "borrador", creadoPor: 1, creadoEn: new Date()
};

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      return { usuario: { id, estado: "activo" }, rol: { permisos: { crear_producto: "total", cargar_imagenes: "total" } }, organizacion: {} };
    }
  },
  DrizzleProductoRepository: class {
    async buscarPorId(id: number) {
      return id === 1 ? producto : null;
    }
    async actualizar(_id: number, cambios: Partial<Producto>) {
      return Object.assign(producto, cambios);
    }
  },
  DrizzleCatalogoRepository: class {
    async zonaDeOrganizacion() {
      return null;
    }
    async obtenerFicha() {
      const { imagenes, ...resto } = producto;
      const principal = imagenes.find((i) => i.esPrincipal);
      return {
        ...resto,
        imagenUrl: principal?.url ?? null,
        imagenAtribucion: principal?.atribucion ?? null,
        categoria: { id: 8, nombre: "Aceites", padre: null },
        ofertas: []
      };
    }
  },
  DrizzleCalificacionRepository: class {
    async resumenPorProveedor() {
      return [];
    }
  }
}));

let app: FastifyInstance;
const admin = { authorization: `Bearer ${jwt.sign({ sub: "1", organizacionId: 1, rol: "administrador" }, SECRET)}` };
const url = "https://cotizapp.test/uploads/productos/1/a.jpg";

beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { productoRoutes } = await import("./index.js");
  const { catalogoRoutes } = await import("../catalogo/index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.setErrorHandler(errorHandler);
  [...productoRoutes, ...catalogoRoutes].forEach((r) => app.route(r));
});

describe("atribucion de imagenes (KAN-222)", () => {
  it("PUT /productos/:id/imagenes guarda la atribucion y la ficha publica la entrega", async () => {
    const put = await app.inject({
      method: "PUT", url: "/productos/1/imagenes", headers: admin,
      payload: { imagenes: [{ url, esPrincipal: true, ancho: 1500, alto: 1800, atribucion: OFF }] }
    });
    expect(put.statusCode).toBe(200);
    expect(put.json()[0].atribucion).toEqual(OFF);

    const ficha = await app.inject({ method: "GET", url: "/catalogo/productos/1" });
    expect(ficha.statusCode).toBe(200);
    expect(ficha.json()).toMatchObject({ imagenUrl: url, imagenAtribucion: OFF });
  });

  it("es aditiva: un PUT sin atribucion (admin-site) la conserva", async () => {
    const put = await app.inject({ method: "PUT", url: "/productos/1/imagenes", headers: admin, payload: { imagenes: [{ url, esPrincipal: true, textoAlt: "Aceite" }] } });
    expect(put.statusCode).toBe(200);
    expect(put.json()[0]).toMatchObject({ textoAlt: "Aceite", atribucion: OFF });
  });

  it("atribucion con URL no http(s) -> 400 VALIDACION", async () => {
    const put = await app.inject({
      method: "PUT", url: "/productos/1/imagenes", headers: admin,
      payload: { imagenes: [{ url, esPrincipal: true, atribucion: { ...OFF, urlFuente: "javascript:alert(1)" } }] }
    });
    expect(put.statusCode).toBe(400);
    expect(put.json().error.code).toBe("VALIDACION");
  });
});
