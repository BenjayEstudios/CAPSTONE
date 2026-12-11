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

// KAN-233: varias pasarelas habilitadas (PASARELAS=webpay,paypal). Fakes con
// tokens de la forma real de cada pasarela (64 hex para Webpay, 17 caracteres
// para PayPal), que es como el retorno reconoce con cual se inicio el pago.
describe("el comprador elige la pasarela (KAN-233)", () => {
  const TOKEN_WEBPAY = "a".repeat(64);
  const TOKEN_PAYPAL = "5O190127TN364715T";
  const confirmadas: string[] = [];
  const iniciadas: Array<{ pasarela: string; urlRetorno: string }> = [];
  let app2: FastifyInstance;

  const fake = (nombre: "webpay" | "paypal") => ({
    nombre,
    async iniciar(s: { urlRetorno: string }) {
      iniciadas.push({ pasarela: nombre, urlRetorno: s.urlRetorno });
      return nombre === "paypal"
        ? { token: TOKEN_PAYPAL, url: "https://paypal.test/aprobar", metodo: "GET" as const }
        : { token: TOKEN_WEBPAY, url: "https://webpay.test/formulario" };
    },
    urlFormulario: nombre === "webpay" ? () => "https://webpay.test/formulario" : undefined,
    async confirmar(token: string) {
      confirmadas.push(`${nombre}:${token}`);
      return { aprobado: true, ordenCompra: "CM-90012", sesionId: "orden-12", monto: 80150, codigoAutorizacion: "1", codigoRespuesta: 0, tipoTarjeta: null, ultimosDigitos: null, cuotas: null };
    }
  });

  beforeAll(async () => {
    const { pagoRoutes } = await import("./index.js");
    const { errorHandler } = await import("../../lib/error-handler.js");
    app2 = Fastify();
    app2.setErrorHandler(errorHandler);
    const pasarelas = [fake("webpay"), fake("paypal")];
    app2.decorate("pasarelasPago", pasarelas);
    app2.decorate("pasarelaPago", pasarelas[0]);
    app2.decorate("publicBaseUrl", "http://api.test");
    app2.decorate("ecommerceUrl", "http://shop.test");
    pagoRoutes.forEach((r) => app2.route(r));
  });

  beforeEach(() => {
    confirmadas.length = 0;
    iniciadas.length = 0;
  });

  it("GET /pagos/metodos es publico y lista las habilitadas con su nombre visible", async () => {
    const r = await app2.inject({ method: "GET", url: "/pagos/metodos" });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ metodos: [{ codigo: "webpay", nombre: "Webpay Plus" }, { codigo: "paypal", nombre: "PayPal" }], porDefecto: "webpay" });
  });

  it("con una sola pasarela: GET /pagos/metodos trae solo esa y elegir otra es 400 PASARELA_NO_HABILITADA", async () => {
    expect((await app.inject({ method: "GET", url: "/pagos/metodos" })).json()).toEqual({ metodos: [{ codigo: "memoria", nombre: "memoria" }], porDefecto: "memoria" });
    const r = await app.inject({ method: "POST", url: "/ordenes/12/pago", headers: bearer("8"), payload: { pasarela: "paypal" } });
    expect(r.statusCode).toBe(400);
    expect(r.json().error.code).toBe("PASARELA_NO_HABILITADA");
    expect(st.orden!.referenciaPasarela).toBeNull();
    const desconocida = await app.inject({ method: "POST", url: "/ordenes/12/pago", headers: bearer("8"), payload: { pasarela: "bitcoin" } });
    expect(desconocida.statusCode).toBe(400);
    expect(desconocida.json().error.code).toBe("VALIDACION");
  });

  it("sin elegir, la por defecto (Webpay) con su retorno, como antes", async () => {
    const r = await app2.inject({ method: "POST", url: "/ordenes/12/pago", headers: bearer("8"), payload: { medioPago: "tarjeta" } });
    expect(r.statusCode).toBe(201);
    expect(r.json()).toMatchObject({ pasarela: "webpay", metodo: "POST", token: TOKEN_WEBPAY });
    expect(iniciadas).toEqual([{ pasarela: "webpay", urlRetorno: "http://api.test/pagos/webpay/retorno" }]);
    const ret = await app2.inject({ method: "GET", url: `/pagos/webpay/retorno?token_ws=${TOKEN_WEBPAY}` });
    expect(ret.headers.location).toBe("http://shop.test/checkout/resultado?orden=12&pago=aprobado");
    expect(confirmadas).toEqual([`webpay:${TOKEN_WEBPAY}`]);
  });

  it("eligiendo PayPal: GET a la aprobacion, vuelve a /pagos/paypal/retorno y confirma con PayPal", async () => {
    const r = await app2.inject({ method: "POST", url: "/ordenes/12/pago", headers: bearer("8"), payload: { medioPago: "tarjeta", pasarela: "paypal" } });
    expect(r.statusCode).toBe(201);
    expect(r.json()).toMatchObject({ pasarela: "paypal", metodo: "GET", urlPago: "https://paypal.test/aprobar", token: TOKEN_PAYPAL });
    expect(iniciadas).toEqual([{ pasarela: "paypal", urlRetorno: "http://api.test/pagos/paypal/retorno" }]);
    const ret = await app2.inject({ method: "GET", url: `/pagos/paypal/retorno?resultado=ok&token=${TOKEN_PAYPAL}&PayerID=P1` });
    expect(ret.statusCode).toBe(303);
    expect(ret.headers.location).toBe("http://shop.test/checkout/resultado?orden=12&pago=aprobado");
    expect(confirmadas).toEqual([`paypal:${TOKEN_PAYPAL}`]);
    expect(st.orden).toMatchObject({ estado: "pagada", estadoPago: "pagado" });
  });

  it("PayPal desde la app: retorno marcado con ?origen=app y pagina de vuelta a la app", async () => {
    await app2.inject({ method: "POST", url: "/ordenes/12/pago", headers: bearer("8"), payload: { pasarela: "paypal", urlRetorno: "cotizapp://app/comprador/pedidos/12/pago" } });
    expect(iniciadas[0]!.urlRetorno).toBe("http://api.test/pagos/paypal/retorno?origen=app");
    const ret = await app2.inject({ method: "GET", url: `/pagos/paypal/retorno?origen=app&resultado=ok&token=${TOKEN_PAYPAL}&PayerID=P1` });
    expect(ret.statusCode).toBe(200);
    expect(ret.body).toContain("cotizapp://app/comprador/pedidos/12/pago");
    expect(confirmadas).toEqual([`paypal:${TOKEN_PAYPAL}`]);
  });
});
