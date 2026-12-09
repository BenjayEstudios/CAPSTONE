import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { PasarelaEnMemoria } from "@cotizapp/infrastructure";

const SECRET = "secreto-solo-para-test";
let app: FastifyInstance;
let pasarela: PasarelaEnMemoria;

// Orden en memoria compartida por los repositorios falsos.
const st = vi.hoisted(() => ({
  orden: null as null | Record<string, unknown>,
  documentos: [] as number[]
}));
const ordenInicial = () => ({
  id: 12, codigo: "CM-90012", usuarioId: 8, organizacionId: 6, total: 80150, estado: "pendiente_pago", estadoPago: "autorizado",
  medioPago: null, referenciaPasarela: null
});

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      return { usuario: { id, estado: "activo", organizacionId: 6 }, rol: { codigo: "comprador", permisos: { ver_ordenes_propias: "total" } }, organizacion: { id: 6, tipo: "cliente", estado: "activa" } };
    }
  },
  DrizzleOrdenRepository: class {
    async buscarPorId(id: number, alcance: { usuarioId?: number }) {
      const o = st.orden!;
      return id === o.id && alcance.usuarioId === o.usuarioId ? { orden: o, envios: [], clienteNombre: "", organizacionNombre: "", direccionEntrega: null } : null;
    }
    async buscarPorReferenciaPasarela(ref: string) {
      return st.orden!.referenciaPasarela === ref ? st.orden : null;
    }
    async registrarInicioPago(_id: number, ref: string) {
      st.orden = { ...st.orden!, referenciaPasarela: ref };
    }
    async registrarResultadoPago(_id: number, r: { aprobado: boolean }) {
      if (st.orden!.estado !== "pendiente_pago") return false;
      st.orden = r.aprobado ? { ...st.orden!, estado: "pagada", estadoPago: "pagado" } : { ...st.orden!, estadoPago: "fallido" };
      return true;
    }
  },
  DrizzleDocumentoTributarioRepository: class {},
  DrizzleComunaRepository: class {
    async listar() {
      return [{ id: 20, nombre: "Ñuñoa", regionCodigo: "13", regionNombre: "Metropolitana de Santiago" }];
    }
  }
}));

// La emision de documentos se reemplaza: solo se registra que se pidio.
vi.mock("@cotizapp/application", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/application")>()),
  emitirDocumentosOrden: () => async (ordenId: number) => void st.documentos.push(ordenId)
}));

const bearer = (sub: string) => ({ authorization: `Bearer ${jwt.sign({ sub, organizacionId: 6, rol: "comprador" }, SECRET)}` });

beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { pagoRoutes } = await import("./index.js");
  const { comunaRoutes } = await import("../comunas/index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.setErrorHandler(errorHandler);
  pasarela = new PasarelaEnMemoria();
  app.decorate("pasarelaPago", pasarela);
  app.decorate("publicBaseUrl", "http://api.test");
  app.decorate("ecommerceUrl", "http://shop.test/");
  app.addContentTypeParser("application/x-www-form-urlencoded", { parseAs: "string" }, (_r, cuerpo, listo) => {
    listo(null, Object.fromEntries(new URLSearchParams(cuerpo as string)));
  });
  [...pagoRoutes, ...comunaRoutes].forEach((r) => app.route(r));
});

beforeEach(() => {
  st.orden = ordenInicial();
  st.documentos = [];
});

describe("rutas de pago (KAN-95)", () => {
  it("POST /ordenes/:id/pago exige sesion e inicia la transaccion con el retorno publico del backend", async () => {
    expect((await app.inject({ method: "POST", url: "/ordenes/12/pago" })).statusCode).toBe(401);
    const r = await app.inject({ method: "POST", url: "/ordenes/12/pago", headers: bearer("8"), payload: { medioPago: "tarjeta" } });
    expect(r.statusCode).toBe(201);
    expect(r.json()).toMatchObject({ ordenId: 12, codigo: "CM-90012", total: 80150, urlPago: "https://pasarela.test/pagar" });
    expect(pasarela.solicitudes.at(-1)).toMatchObject({ monto: 80150, urlRetorno: "http://api.test/pagos/webpay/retorno" });
  });

  it("el retorno de Webpay por POST (formulario) confirma, emite documentos y redirige al resultado en el ecommerce", async () => {
    await app.inject({ method: "POST", url: "/ordenes/12/pago", headers: bearer("8"), payload: {} });
    const token = String(st.orden!.referenciaPasarela);
    const r = await app.inject({
      method: "POST",
      url: "/pagos/webpay/retorno",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: `token_ws=${token}`
    });
    expect(r.statusCode).toBe(303);
    expect(r.headers.location).toBe("http://shop.test/checkout/resultado?orden=12&pago=aprobado");
    expect(st.orden).toMatchObject({ estado: "pagada", estadoPago: "pagado" });
    expect(st.documentos).toEqual([12]);
  });

  it("el retorno por GET con TBK_TOKEN (anulado) redirige con pago=anulado; sin datos vuelve al carro", async () => {
    await app.inject({ method: "POST", url: "/ordenes/12/pago", headers: bearer("8"), payload: {} });
    const token = String(st.orden!.referenciaPasarela);
    const anulado = await app.inject({ method: "GET", url: `/pagos/webpay/retorno?TBK_TOKEN=${token}&TBK_ID_SESION=orden-12&TBK_ORDEN_COMPRA=CM-90012` });
    expect(anulado.headers.location).toBe("http://shop.test/checkout/resultado?orden=12&pago=anulado");
    expect(st.orden!.estadoPago).toBe("fallido");
    const vacio = await app.inject({ method: "GET", url: "/pagos/webpay/retorno" });
    expect(vacio.headers.location).toBe("http://shop.test/carro?pago=anulado");
  });

  it("GET /comunas es publico", async () => {
    const r = await app.inject({ method: "GET", url: "/comunas" });
    expect(r.statusCode).toBe(200);
    expect(r.json()[0]).toMatchObject({ nombre: "Ñuñoa", regionCodigo: "13" });
  });
});

describe("pago desde la app mobile (KAN-148)", () => {
  const APP = "cotizapp://app/comprador/pedidos/12/pago";
  const iniciar = (payload: Record<string, unknown>) =>
    app.inject({ method: "POST", url: "/ordenes/12/pago", headers: bearer("8"), payload });

  it("urlRetorno cotizapp://app/... marca la return_url con ?origen=app; cualquier otro se ignora", async () => {
    const r = await iniciar({ medioPago: "tarjeta", urlRetorno: APP });
    expect(r.statusCode).toBe(201);
    expect(r.json()).toMatchObject({ metodo: "POST", token: st.orden!.referenciaPasarela, urlPago: "https://pasarela.test/pagar" });
    expect(pasarela.solicitudes.at(-1)!.urlRetorno).toBe("http://api.test/pagos/webpay/retorno?origen=app");
    for (const urlRetorno of ["https://malo.test/x", "cotizapp://otra/x", "javascript:alert(1)"]) {
      st.orden = ordenInicial();
      expect((await iniciar({ urlRetorno })).statusCode).toBe(201);
      expect(pasarela.solicitudes.at(-1)!.urlRetorno).toBe("http://api.test/pagos/webpay/retorno");
    }
  });

  it("GET /pagos/webpay/ir arma el formulario auto-enviado con token_ws hacia la URL de Webpay", async () => {
    await iniciar({ urlRetorno: APP });
    const token = String(st.orden!.referenciaPasarela);
    const r = await app.inject({ method: "GET", url: `/pagos/webpay/ir?token_ws=${token}` });
    expect(r.statusCode).toBe(200);
    expect(r.headers["content-type"]).toMatch(/^text\/html/);
    expect(r.headers["cache-control"]).toBe("no-store");
    const nonce = /script-src 'nonce-([^']+)'/.exec(String(r.headers["content-security-policy"]))?.[1];
    expect(nonce).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(r.body).toContain('<form id="pago" method="POST" action="https://pasarela.test/pagar">');
    expect(r.body).toContain(`<input type="hidden" name="token_ws" value="${token}">`);
    expect(r.body).toContain(`<script nonce="${nonce}">document.getElementById("pago").submit();</script>`);
  });

  it("GET /pagos/webpay/ir: token con formato inseguro -> 400, ajeno o ya usado -> 404, sin reflejar el token", async () => {
    await iniciar({});
    const malo = await app.inject({ method: "GET", url: `/pagos/webpay/ir?token_ws=${encodeURIComponent('"><script>alert(1)</script>')}` });
    expect(malo.statusCode).toBe(400);
    expect(malo.headers["content-type"]).toMatch(/^text\/html/);
    expect(malo.body).not.toContain("alert(1)");
    expect(malo.body).toContain('href="cotizapp://app/comprador/pedidos"');
    expect((await app.inject({ method: "GET", url: "/pagos/webpay/ir" })).statusCode).toBe(400);
    expect((await app.inject({ method: "GET", url: "/pagos/webpay/ir?token_ws=tok-999" })).statusCode).toBe(404);
  });

  it("el retorno con origen=app confirma igual y responde la pagina de vuelta a la app (sin redirect)", async () => {
    await iniciar({ urlRetorno: APP });
    const token = String(st.orden!.referenciaPasarela);
    const r = await app.inject({
      method: "POST",
      url: "/pagos/webpay/retorno?origen=app",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: `token_ws=${token}`
    });
    expect(r.statusCode).toBe(200);
    expect(r.headers.location).toBeUndefined();
    expect(r.headers["content-type"]).toMatch(/^text\/html/);
    expect(r.body).toContain("Pago aprobado");
    expect(r.body).toContain(`<a class="boton" id="volver" href="${APP}">Volver a Cotizapp</a>`);
    expect(r.body).toContain(`window.location.href = "${APP}";`);
    expect(st.orden).toMatchObject({ estado: "pagada", estadoPago: "pagado" });
    expect(st.documentos).toEqual([12]);
  });

  it("anulado con origen=app: pagina con el resultado; el enlace siempre lo arma el backend", async () => {
    await iniciar({ urlRetorno: APP });
    const token = String(st.orden!.referenciaPasarela);
    const r = await app.inject({ method: "GET", url: `/pagos/webpay/retorno?origen=app&TBK_TOKEN=${token}&TBK_ID_SESION=orden-12&urlRetorno=https://malo.test` });
    expect(r.statusCode).toBe(200);
    expect(r.body).toContain("Pago anulado");
    expect(r.body).toContain(`href="${APP}"`);
    expect(r.body).not.toContain("malo.test");
    const vacio = await app.inject({ method: "GET", url: "/pagos/webpay/retorno?origen=app" });
    expect(vacio.body).toContain('href="cotizapp://app/comprador/pedidos"');
  });

  it("PayPal: el retorno con origen=app tambien vuelve a la app", async () => {
    await iniciar({ urlRetorno: APP });
    const token = String(st.orden!.referenciaPasarela);
    const r = await app.inject({ method: "GET", url: `/pagos/paypal/retorno?origen=app&resultado=ok&token=${token}&PayerID=P1` });
    expect(r.statusCode).toBe(200);
    expect(r.body).toContain("Pago aprobado");
    expect(r.body).toContain(`href="${APP}"`);
    const sinApp = await app.inject({ method: "GET", url: `/pagos/paypal/retorno?resultado=ok&token=${token}` });
    expect(sinApp.statusCode).toBe(303);
  });
});

describe("retorno de PayPal (KAN-148)", () => {
  it("traduce el retorno de PayPal a la forma de Webpay", async () => {
    const { datosRetornoPayPal } = await import("./index.js");
    expect(datosRetornoPayPal({ token: "ABC", PayerID: "P", resultado: "ok" })).toEqual({ token_ws: "ABC" });
    expect(datosRetornoPayPal({ token: "ABC", resultado: "cancelado" })).toEqual({ TBK_TOKEN: "ABC" });
    expect(datosRetornoPayPal({})).toEqual({});
    expect(datosRetornoPayPal(undefined)).toEqual({});
  });
});
