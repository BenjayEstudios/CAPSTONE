import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { PasarelaEnMemoria } from "@cotizapp/infrastructure";

// POST /ordenes/:id/reembolsos devuelve el dinero por la pasarela activa y
// guarda el resultado (KAN-148). Repositorios en memoria; la pasarela es
// PasarelaEnMemoria (sin red).
const SECRET = "secreto-solo-para-test";
let app: FastifyInstance;
let pasarela: PasarelaEnMemoria;

const st = vi.hoisted(() => ({ notas: [] as Array<{ id: number; total: number }>, devoluciones: [] as Array<Record<string, unknown>> }));
const orden = { id: 10, codigo: "CM-10", usuarioId: 5, organizacionId: 4, total: 10000, estado: "pagada", estadoPago: "pagado", requiereFactura: false, referenciaPasarela: "tok-webpay", pagadoEn: new Date() };
const boleta = { id: 1, tipoDte: 39, folio: 1, ordenId: 10, ordenEnvioId: null, emisorRut: "76000000-0", receptorRut: "1-9", neto: 1, iva: 1, total: 10000, estadoSii: "aceptado", trackIdSii: "S", emitidoEn: new Date() };

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      return { usuario: { id, estado: "activo", organizacionId: 1 }, rol: { permisos: { emitir_reembolso: "total" } }, organizacion: { id: 1, tipo: "interna", estado: "activa" } };
    }
  },
  DrizzleModeracionRepository: class {
    async buscarAbierto() {
      return { id: 1 };
    }
  },
  DrizzleDocumentoTributarioRepository: class {
    async contextoOrden() {
      return {
        orden, clienteRut: "1-9", clienteNombre: "C", organizacionRut: "7-7", organizacionNombre: "O", envios: [],
        documentos: [boleta, ...st.notas.map((n) => ({ ...boleta, id: n.id, tipoDte: 61, total: n.total }))]
      };
    }
    async emitirParaOrden() {
      return [];
    }
    async registrarReembolso(_id: number, plan: (c: unknown) => Promise<{ nota: { total: number } }>) {
      const p = await plan(await this.contextoOrden());
      const n = { ...boleta, id: 100 + st.notas.length, tipoDte: 61, folio: st.notas.length + 1, total: p.nota.total };
      st.notas.push({ id: n.id, total: n.total });
      return n;
    }
    async registrarDevolucion(a: { datosDespues: Record<string, unknown> }) {
      st.devoluciones.push(a.datosDespues);
    }
    async listarReembolsos() {
      return st.notas.map((n) => {
        const d = [...st.devoluciones].reverse().find((x) => x.notaCreditoId === n.id);
        return {
          nota: { ...boleta, id: n.id, tipoDte: 61, total: n.total },
          motivo: "m",
          usuarioId: 1,
          creadoEn: new Date(),
          devolucion: d ? { resultado: d.resultado, pasarela: d.pasarela, referencia: d.referenciaDevolucion, tipo: d.tipo, error: d.error, creadoEn: new Date() } : null
        };
      });
    }
  }
}));

const bearer = { authorization: `Bearer ${jwt.sign({ sub: "1", organizacionId: 1, rol: "administrador" }, SECRET)}` };
const reembolsar = (monto: number) => app.inject({ method: "POST", url: "/ordenes/10/reembolsos", headers: bearer, payload: { monto, motivo: "producto danado" } });

beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { reembolsoRoutes } = await import("./index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.setErrorHandler(errorHandler);
  pasarela = new PasarelaEnMemoria();
  app.decorate("pasarelaPago", pasarela);
  reembolsoRoutes.forEach((r) => app.route(r));
});

beforeEach(() => {
  st.notas = [];
  st.devoluciones = [];
  pasarela.falloDevolucion = null;
});

describe("devolucion por pasarela al reembolsar (KAN-148)", () => {
  it("devuelve el monto con la referencia de la orden y guarda ok con la referencia de la devolucion", async () => {
    const r = await reembolsar(2500);
    expect(r.statusCode).toBe(201);
    expect(pasarela.devoluciones).toEqual([{ referencia: "tok-webpay", monto: 2500, ordenCompra: "CM-10" }]);
    expect(r.json()).toMatchObject({ devolucionPasarela: "ok", reembolsado: 2500 });
    expect(r.json().items[0].devolucion).toMatchObject({ resultado: "ok", pasarela: "memoria", referencia: "dev-1", tipo: "NULLIFIED" });
    expect(st.devoluciones[0]).toMatchObject({ resultado: "ok", referenciaPasarela: "tok-webpay", referenciaDevolucion: "dev-1" });
  });

  it("si la pasarela rechaza, el reembolso queda registrado (201) y la devolucion queda error con el motivo", async () => {
    pasarela.falloDevolucion = new Error("Webpay 422: Invalid value for parameter: amount");
    const r = await reembolsar(1000);
    expect(r.statusCode).toBe(201);
    expect(r.json()).toMatchObject({ devolucionPasarela: "error", reembolsado: 1000, saldo: 9000 });
    expect(r.json().items[0].devolucion).toMatchObject({ resultado: "error", error: "Webpay 422: Invalid value for parameter: amount" });
  });
});
