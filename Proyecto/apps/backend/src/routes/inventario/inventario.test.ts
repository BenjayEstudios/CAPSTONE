import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";

// Rutas del inventario (KAN-230): guardias, codigos HTTP, cableado y
// aislamiento entre proveedores, con repositorios en memoria. Las reglas
// estan en inventario.use-cases.test.ts.
const SECRET = "secreto-solo-para-test";
// 4 = Los Andes (org 2), 5 = Valle Central (org 3), 8 = comprador sin el permiso.
const USUARIOS: Record<number, { org: number; permisos: Record<string, string> }> = {
  4: { org: 2, permisos: { publicar_precio_stock: "total" } },
  5: { org: 3, permisos: { publicar_precio_stock: "total" } },
  8: { org: 6, permisos: { ver_ordenes_propias: "total" } }
};
const PRODUCTO = { id: 1, sku: "ACE-1", ean: "7801234000017", nombre: "Aceite", marca: null, formato: "Bidon 5 L", unidad: "L", estado: "publicado" };
const stock = new Map<string, number>();
const ofertas = new Map<number, Record<string, unknown>>([
  [10, { id: 10, productoId: 1, proveedorId: 2, precioUnitario: 49960, unidadesPorCaja: 4, cajasDisponibles: 50, estado: "publicada" }]
]);
const auditoria: unknown[] = [];

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      const u = USUARIOS[id];
      return u
        ? { usuario: { id, estado: "activo" }, rol: { codigo: "x", permisos: u.permisos }, organizacion: { id: u.org, tipo: u.org === 6 ? "cliente" : "proveedor", estado: "activa" } }
        : null;
    }
  },
  DrizzleInventarioRepository: class {
    async buscarProductoPorCodigo(codigos: string[]) { return codigos.includes(PRODUCTO.ean) ? PRODUCTO : null; }
    async buscarProducto(id: number) { return id === 1 ? PRODUCTO : null; }
    async fila(proveedorId: number, p: typeof PRODUCTO) {
      const cajas = stock.get(`${proveedorId}:${p.id}`) ?? null;
      const o = [...ofertas.values()].find((x) => x.proveedorId === proveedorId);
      const of = o ? { id: o.id, estado: o.estado, cajasDisponibles: o.cajasDisponibles, unidadesPorCaja: 4 } : null;
      return { producto: p, cajas, reservadas: 0, cupoLibre: cajas, actualizadoEn: null, oferta: of, diferencia: of && cajas !== null ? (of.cajasDisponibles as number) - cajas : null };
    }
    async listarStock(proveedorId: number) {
      return stock.has(`${proveedorId}:1`) ? [await this.fila(proveedorId, PRODUCTO)] : [];
    }
    async listarMovimientos() { return []; }
    async registrarMovimiento(m: { proveedorId: number; productoId: number; tipo: string }, calcular: (s: number) => number, aud: (mov: unknown, antes: number) => unknown) {
      const key = `${m.proveedorId}:${m.productoId}`;
      const antes = stock.get(key) ?? 0;
      const v = calcular(antes);
      stock.set(key, antes + v);
      const mov = { id: 1, productoId: m.productoId, producto: "Aceite", tipo: m.tipo, cantidad: v, cajasResultantes: antes + v, nota: null, ordenId: null, usuario: "Ventas", creadoEn: new Date() };
      auditoria.push(aud(mov, antes));
      return mov;
    }
    async ventasCotizappPendientes() { return []; }
  },
  DrizzleOfertaRepository: class {
    async buscarPorId(id: number) { return ofertas.get(id) ?? null; }
    async productoParaOfertar() { return null; }
    async actualizar(id: number, c: Record<string, unknown>, _h: unknown, a?: unknown) {
      ofertas.set(id, { ...ofertas.get(id), ...c });
      if (a) auditoria.push(a);
      return ofertas.get(id);
    }
  },
  DrizzleModeracionRepository: class {}
}));

let app: FastifyInstance;
beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { inventarioRoutes } = await import("./index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.decorate("db", {} as never);
  app.setErrorHandler(errorHandler);
  inventarioRoutes.forEach((r) => app.route(r));
});

const auth = (sub: number) => ({ authorization: `Bearer ${jwt.sign({ sub: String(sub), organizacionId: USUARIOS[sub]?.org ?? 0, rol: "x" }, SECRET)}` });
const LOS_ANDES = auth(4);
const VALLE = auth(5);

describe("rutas de inventario (KAN-230)", () => {
  it("sin token 401; sin publicar_precio_stock 403", async () => {
    expect((await app.inject({ method: "GET", url: "/inventario" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/inventario", headers: auth(8) })).statusCode).toBe(403);
    expect((await app.inject({ method: "GET", url: "/inventario/codigo/7801234000017", headers: auth(8) })).statusCode).toBe(403);
  });

  it("codigo escaneado: el producto con su cupo; inexistente 404 con mensaje; mal leido 400", async () => {
    const ok = await app.inject({ method: "GET", url: "/inventario/codigo/7801234000017", headers: LOS_ANDES });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ producto: { id: 1, nombre: "Aceite" }, cajas: null, oferta: { id: 10, cajasDisponibles: 50 } });
    const no = await app.inject({ method: "GET", url: "/inventario/codigo/7800000000000", headers: LOS_ANDES });
    expect(no.statusCode).toBe(404);
    expect(no.json().error).toMatchObject({ code: "CODIGO_NO_ENCONTRADO", message: expect.stringContaining("no esta en el catalogo maestro") });
    expect((await app.inject({ method: "GET", url: "/inventario/codigo/abc", headers: LOS_ANDES })).statusCode).toBe(400);
  });

  it("movimientos: 201 con el stock; venta sobre el stock 409 STOCK_INSUFICIENTE", async () => {
    const e = await app.inject({ method: "POST", url: "/inventario/movimientos", headers: LOS_ANDES, payload: { productoId: 1, tipo: "entrada", cantidad: 12 } });
    expect(e.statusCode).toBe(201);
    expect(e.json()).toMatchObject({ movimiento: { tipo: "entrada", cantidad: 12, cajasResultantes: 12 }, stock: { cajas: 12, diferencia: 38 } });
    const v = await app.inject({ method: "POST", url: "/inventario/movimientos", headers: LOS_ANDES, payload: { productoId: 1, tipo: "venta_local", cantidad: 13 } });
    expect(v.statusCode).toBe(409);
    expect(v.json().error).toMatchObject({ code: "STOCK_INSUFICIENTE", detalle: { stockActual: 12 } });
    const mal = await app.inject({ method: "POST", url: "/inventario/movimientos", headers: LOS_ANDES, payload: { productoId: 1, tipo: "venta_cotizapp", cantidad: 1 } });
    expect(mal.statusCode).toBe(400);
  });

  it("aislamiento: otro proveedor no ve el stock ni la oferta de Los Andes", async () => {
    expect((await app.inject({ method: "GET", url: "/inventario", headers: LOS_ANDES })).json().items).toHaveLength(1);
    expect((await app.inject({ method: "GET", url: "/inventario", headers: VALLE })).json().items).toEqual([]);
    const r = await app.inject({ method: "POST", url: "/inventario/productos/1/igualar-cupo", headers: VALLE, payload: {} });
    expect(r.statusCode).toBe(409);
    expect(r.json().error.code).toBe("SIN_INVENTARIO");
    await app.inject({ method: "POST", url: "/inventario/movimientos", headers: VALLE, payload: { productoId: 1, tipo: "ajuste", cantidad: 3 } });
    const sinOferta = await app.inject({ method: "POST", url: "/inventario/productos/1/igualar-cupo", headers: VALLE, payload: {} });
    expect(sinOferta.statusCode).toBe(404);
    expect(ofertas.get(10)!.cajasDisponibles).toBe(50);
  });

  it("igualar cupo: deja la oferta en el stock y lo audita; sobre el stock 409", async () => {
    const r = await app.inject({ method: "POST", url: "/inventario/productos/1/igualar-cupo", headers: LOS_ANDES, payload: {} });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ oferta: { id: 10, cajasDisponibles: 12 }, stock: { cajas: 12, diferencia: 0 } });
    expect(auditoria.at(-1)).toMatchObject({ entidad: "oferta", entidadId: 10, datosDespues: { operacion: "igualar_cupo_inventario", cajasDisponibles: 12 } });
    const sobre = await app.inject({ method: "POST", url: "/inventario/productos/1/igualar-cupo", headers: LOS_ANDES, payload: { cajas: 13 } });
    expect(sobre.statusCode).toBe(409);
    expect(sobre.json().error.code).toBe("CUPO_SOBRE_STOCK");
    expect((await app.inject({ method: "GET", url: "/inventario/movimientos?limite=5", headers: LOS_ANDES })).statusCode).toBe(200);
  });
});
