import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { CourierSimulado } from "@cotizapp/infrastructure";

// Courier preparado via Envíame (KAN-215): rutas con el courier simulado y
// repositorios en memoria.
const SECRET = "secreto-solo-para-test";
let app: FastifyInstance;

const st = vi.hoisted(() => ({ registros: [] as Array<{ entidadId: number; datosDespues: Record<string, unknown> }>, estado: "en_preparacion" }));
const QUILICURA = { comunaId: 21, comuna: "Quilicura", comunaCodigo: "13125", regionCodigo: "13" };
const NUNOA = { comunaId: 20, comuna: "Ñuñoa", comunaCodigo: "13120", regionCodigo: "13" };

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      return id === 3
        ? { usuario: { id, estado: "activo", organizacionId: 2 }, rol: { codigo: "proveedor", permisos: { ver_ordenes_propias: "total" } }, organizacion: { id: 2, tipo: "proveedor", estado: "activa" } }
        : { usuario: { id, estado: "activo", organizacionId: 4 }, rol: { codigo: "comprador", permisos: { ver_ordenes_propias: "total" } }, organizacion: { id: 4, tipo: "cliente", estado: "activa" } };
    }
  },
  DrizzleDespachoRepository: class {
    async comuna(id: number) {
      return id === 20 ? NUNOA : null;
    }
    async origenProveedor(id: number) {
      return id === 2 ? QUILICURA : null;
    }
    async datosEnvio(id: number) {
      return id === 1
        ? { envioId: 1, ordenId: 100, ordenCodigo: "CM-90100", proveedorId: 2, modalidad: "despacho", origen: QUILICURA, destino: NUNOA,
            destinatario: { nombre: "El Fogón", email: null, telefono: null, direccion: "Av. Irarrázaval 3450", referencia: null }, cajas: 2, subtotal: 5000 }
        : null;
    }
    async envioCourier(id: number) {
      const r = [...st.registros].reverse().find((x) => x.entidadId === id)?.datosDespues;
      return r ? { envioId: id, courier: r.courier, codigoSeguimiento: r.codigoSeguimiento, idExterno: r.idExterno, etiquetaUrl: null, creadoEn: new Date() } : null;
    }
    async registrarEnvioCourier(r: { entidadId: number; datosDespues: Record<string, unknown> }) {
      st.registros.push(r);
    }
  },
  DrizzleOrdenRepository: class {
    private envio() {
      return { id: 1, ordenId: 100, proveedorId: 2, modalidad: "despacho", estado: st.estado, plazoHoras: 48, subtotal: 5000, costoDespacho: 1000, comisionPct: "10", comisionMonto: 500 };
    }
    async buscarEnvio(id: number) {
      return id === 1 ? this.envio() : null;
    }
    private orden() {
      return { id: 100, codigo: "CM-90100", usuarioId: 5, organizacionId: 4, estado: "pagada", estadoPago: "pagado", total: 6000, subtotal: 5000, costoDespachoTotal: 1000, comisionTotal: 500, creadaEn: new Date(), pagadoEn: new Date() };
    }
    async buscarPorId(id: number, a: { tipo: string; usuarioId?: number }) {
      if (id !== 100 || (a.tipo === "cliente" && a.usuarioId !== 5)) return null;
      return { orden: this.orden(), envios: [{ ...this.envio(), proveedorNombre: "P2", lineas: [] }], clienteNombre: "C", organizacionNombre: "O", direccionEntrega: null };
    }
    async cambiarEstadoEnvio(_id: number, planificar: (c: unknown) => Promise<{ estadoEnvio: string }>) {
      const plan = await planificar({ envio: this.envio(), orden: this.orden(), hermanos: [this.envio()], entregadosProveedor: async () => [] });
      st.estado = plan.estadoEnvio;
    }
  }
}));

const bearer = (sub: string) => ({ authorization: `Bearer ${jwt.sign({ sub, organizacionId: sub === "3" ? 2 : 4, rol: "x" }, SECRET)}` });

beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { despachoRoutes } = await import("./index.js");
  const { ordenRoutes } = await import("../ordenes/index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.setErrorHandler(errorHandler);
  app.decorate("servicioCourier", new CourierSimulado(() => new Date("2026-12-08T12:00:00Z")));
  app.decorate("courierCrearAlDespachar", true);
  [...despachoRoutes, ...ordenRoutes].forEach((r) => app.route(r));
});

describe("courier (KAN-215)", () => {
  it("GET /despachos/cotizar exige sesion y cotiza con el courier simulado", async () => {
    expect((await app.inject({ method: "GET", url: "/despachos/cotizar?comunaDestino=20&proveedorId=2" })).statusCode).toBe(401);
    const r = await app.inject({ method: "GET", url: "/despachos/cotizar?comunaDestino=20&proveedorId=2&bultos=2", headers: bearer("5") });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({
      referencial: true, integracion: "simulado", courier: "SIMULADO", servicio: "normal", tarifa: 4990, plazoHoras: 48, proveedorId: 2,
      origen: { comunaId: 21, comuna: "Quilicura" }, destino: { comunaId: 20, comuna: "Ñuñoa" }, bultos: 2, pesoKg: 20
    });
    const sinBodega = await app.inject({ method: "GET", url: "/despachos/cotizar?comunaDestino=20&proveedorId=9", headers: bearer("5") });
    expect(sinBodega.statusCode).toBe(404);
    expect(sinBodega.json().error.code).toBe("PROVEEDOR_SIN_ORIGEN");
    expect((await app.inject({ method: "GET", url: "/despachos/cotizar?proveedorId=2", headers: bearer("5") })).statusCode).toBe(400);
  });

  it("PATCH a despachado crea el envio en el courier y devuelve el codigo; el comprador ve el seguimiento", async () => {
    const sin = await app.inject({ method: "GET", url: "/ordenes/envios/1/seguimiento", headers: bearer("5") });
    expect(sin.json().error.code).toBe("SIN_ENVIO_COURIER");

    const r = await app.inject({ method: "PATCH", url: "/ordenes/envios/1/estado", headers: bearer("3"), payload: { estado: "despachado" } });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({
      id: 1, estado: "despachado",
      envioCourier: { integracion: "simulado", courier: "SIMULADO", codigoSeguimiento: expect.stringMatching(/^SIM-/), etiquetaUrl: null }
    });
    const codigo = r.json().envioCourier.codigoSeguimiento;
    expect(st.registros[0]!.datosDespues).toMatchObject({ operacion: "crear_envio_courier", codigoSeguimiento: codigo });

    const seg = await app.inject({ method: "GET", url: "/ordenes/envios/1/seguimiento", headers: bearer("5") });
    expect(seg.statusCode).toBe(200);
    expect(seg.json()).toMatchObject({ envioId: 1, ordenId: 100, courier: "SIMULADO", codigoSeguimiento: codigo, estado: "creado" });
  });
});
