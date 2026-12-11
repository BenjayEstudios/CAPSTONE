import { describe, expect, it } from "vitest";
import type { Orden, OrdenRepository, PasarelaPago, RegistroAuditoria, ResultadoPagoOrden, SolicitudPago, UsuarioRepository } from "@cotizapp/domain";
import {
  confirmarRetornoPago,
  devolverConPasarelaDelPago,
  formularioPago,
  iniciarPago,
  listarMetodosPago,
  pasarelaParaOrden
} from "./pagos.use-cases.js";

// KAN-233: el comprador elige la pasarela (varias habilitadas a la vez).

const falla = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as { statusCode: number; code: string });

// Tokens con la forma real de cada pasarela (pasarelaDeOrden los reconoce por su forma).
const TOKENS: Record<string, string> = {
  webpay: "e".repeat(64),
  paypal: "5O190127TN364715T",
  simulada: "sim-12345678-1234-1234-1234-123456789012"
};

function fakePasarela(nombre: string, registro: { iniciadas: SolicitudPago[]; confirmadas: string[] }, monto = 80150): PasarelaPago {
  return {
    nombre,
    async iniciar(s) {
      registro.iniciadas.push(s);
      return { token: TOKENS[nombre] ?? `tok-${nombre}`, url: `https://${nombre}.test/pagar`, ...(nombre === "paypal" ? { metodo: "GET" as const } : {}) };
    },
    ...(nombre === "paypal" ? {} : { urlFormulario: () => `https://${nombre}.test/formulario` }),
    async confirmar(token) {
      registro.confirmadas.push(`${nombre}:${token}`);
      return { aprobado: true, ordenCompra: "CM-90012", sesionId: "orden-12", monto, codigoAutorizacion: "1", codigoRespuesta: 0, tipoTarjeta: null, ultimosDigitos: null, cuotas: null };
    },
    async devolver() {
      return { referencia: `${nombre}-dev`, tipo: "OK" };
    }
  };
}

function setup(nombres: string[], ordenExtra: Partial<Orden> = {}) {
  const st = {
    orden: {
      id: 12, codigo: "CM-90012", usuarioId: 8, organizacionId: 6, direccionEntregaId: 6, subtotal: 67170, costoDespachoTotal: 12980,
      comisionTotal: 5000, total: 80150, requiereFactura: false, estado: "pendiente_pago", medioPago: null, estadoPago: "autorizado",
      referenciaPasarela: null, creadaEn: new Date(), pagadoEn: null, ...ordenExtra
    } as Orden,
    auditoria: [] as RegistroAuditoria[]
  };
  const registro = { iniciadas: [] as SolicitudPago[], confirmadas: [] as string[] };
  const pasarelas = nombres.map((n) => fakePasarela(n, registro));
  const ordenRepository = {
    async buscarPorId(id: number) {
      return id === st.orden.id ? { orden: st.orden, envios: [] } : null;
    },
    async buscarPorReferenciaPasarela(ref: string) {
      return st.orden.referenciaPasarela === ref ? st.orden : null;
    },
    async registrarInicioPago(_id: number, ref: string) {
      st.orden = { ...st.orden, referenciaPasarela: ref };
    },
    async registrarResultadoPago(_id: number, r: ResultadoPagoOrden, a: RegistroAuditoria) {
      st.auditoria.push(a);
      st.orden = { ...st.orden, estado: r.aprobado ? "pagada" : st.orden.estado, estadoPago: r.aprobado ? "pagado" : "fallido", medioPago: r.medioPago };
      return true;
    }
  } as unknown as OrdenRepository;
  const usuarioRepository = {
    async buscarPorId(id: number) {
      return { usuario: { id, estado: "activo" }, organizacion: { tipo: "cliente" } };
    }
  } as unknown as UsuarioRepository;
  const urlRetorno = (p: string) => `http://api.test/pagos/${p === "paypal" ? "paypal" : "webpay"}/retorno`;
  const inicio = iniciarPago({
    ordenRepository,
    usuarioRepository,
    pasarela: pasarelas[0]!,
    pasarelas,
    urlRetorno,
    urlRetornoApp: (p) => `${urlRetorno(p)}?origen=app`
  });
  return { st, registro, pasarelas, ordenRepository, inicio };
}

describe("iniciarPago con varias pasarelas (KAN-233)", () => {
  it("sin eleccion usa la por defecto (la primera), como antes", async () => {
    const { inicio, registro } = setup(["webpay", "paypal"]);
    const r = await inicio(8, 12, { medioPago: "tarjeta" });
    expect(r.pasarela).toBe("webpay");
    expect(r.metodo).toBe("POST");
    expect(registro.iniciadas[0]!.urlRetorno).toBe("http://api.test/pagos/webpay/retorno");
  });

  it("con pasarela=paypal inicia en PayPal, vuelve a su ruta y responde GET", async () => {
    const { inicio, registro, st } = setup(["webpay", "paypal"]);
    const r = await inicio(8, 12, { medioPago: "tarjeta", pasarela: "paypal" });
    expect(r).toMatchObject({ pasarela: "paypal", metodo: "GET", urlPago: "https://paypal.test/pagar", token: TOKENS.paypal });
    expect(registro.iniciadas[0]!.urlRetorno).toBe("http://api.test/pagos/paypal/retorno");
    expect(st.orden.referenciaPasarela).toBe(TOKENS.paypal);
  });

  it("desde la app, PayPal vuelve a su ruta marcada con ?origen=app", async () => {
    const { inicio, registro } = setup(["webpay", "paypal"]);
    await inicio(8, 12, { pasarela: "paypal", urlRetorno: "cotizapp://app/comprador/pedidos/12/pago" });
    expect(registro.iniciadas[0]!.urlRetorno).toBe("http://api.test/pagos/paypal/retorno?origen=app");
  });

  it("una pasarela conocida pero no habilitada es 400 PASARELA_NO_HABILITADA; una desconocida, 400 VALIDACION", async () => {
    const solo = setup(["webpay"]);
    expect(await falla(solo.inicio(8, 12, { pasarela: "paypal" }))).toMatchObject({ statusCode: 400, code: "PASARELA_NO_HABILITADA" });
    expect(await falla(solo.inicio(8, 12, { pasarela: "bitcoin" }))).toMatchObject({ statusCode: 400, code: "VALIDACION" });
    expect(solo.registro.iniciadas).toHaveLength(0);
    // Con una sola, elegir esa misma funciona igual que no elegir.
    expect((await solo.inicio(8, 12, { pasarela: "webpay" })).pasarela).toBe("webpay");
  });
});

describe("retorno y formulario con varias pasarelas (KAN-233)", () => {
  it("confirma con la pasarela que inicio el pago aunque la ruta sea otra, y la registra", async () => {
    const { inicio, ordenRepository, pasarelas, registro, st } = setup(["webpay", "paypal"]);
    await inicio(8, 12, { pasarela: "paypal" });
    const r = await confirmarRetornoPago({ ordenRepository, pasarela: pasarelas[0]!, pasarelas })({ token_ws: TOKENS.paypal });
    expect(r).toEqual({ ordenId: 12, resultado: "aprobado" });
    expect(registro.confirmadas).toEqual([`paypal:${TOKENS.paypal}`]);
    expect((st.auditoria[0]!.datosDespues as { pasarela: string }).pasarela).toBe("paypal");
  });

  it("un token que no se reconoce se confirma con la pasarela de la ruta", async () => {
    const { ordenRepository, pasarelas, registro } = setup(["webpay", "paypal"], { referenciaPasarela: "tok-raro" });
    await confirmarRetornoPago({ ordenRepository, pasarela: pasarelas[1]!, pasarelas })({ token_ws: "tok-raro" });
    expect(registro.confirmadas).toEqual(["paypal:tok-raro"]);
  });

  it("el formulario de la app usa la pasarela del token (simulada junto a Webpay)", async () => {
    const { ordenRepository, pasarelas } = setup(["webpay", "simulada"], { referenciaPasarela: TOKENS.simulada });
    const r = await formularioPago({ ordenRepository, pasarela: pasarelas[0]!, pasarelas })({ token_ws: TOKENS.simulada });
    expect(r.accion).toBe("https://simulada.test/formulario");
  });

  it("pasarelaParaOrden: la del token si esta habilitada; si no, el respaldo", () => {
    const { pasarelas } = setup(["webpay", "paypal"]);
    expect(pasarelaParaOrden(pasarelas, { medioPago: "tarjeta", referenciaPasarela: TOKENS.paypal }, pasarelas[0]!).nombre).toBe("paypal");
    expect(pasarelaParaOrden(pasarelas, { medioPago: "tarjeta", referenciaPasarela: TOKENS.simulada }, pasarelas[0]!).nombre).toBe("webpay");
  });
});

describe("listarMetodosPago y devolverConPasarelaDelPago (KAN-233)", () => {
  it("lista las habilitadas con su nombre visible, la primera por defecto", () => {
    const { pasarelas } = setup(["webpay", "paypal"]);
    expect(listarMetodosPago(pasarelas)).toEqual({
      metodos: [{ codigo: "webpay", nombre: "Webpay Plus" }, { codigo: "paypal", nombre: "PayPal" }],
      porDefecto: "webpay"
    });
    expect(listarMetodosPago(setup(["simulada"]).pasarelas)).toEqual({ metodos: [{ codigo: "simulada", nombre: "Pago de prueba" }], porDefecto: "simulada" });
  });

  it("devuelve por la pasarela del pago; con una sola, siempre esa; sin devolver, undefined", async () => {
    const dos = setup(["webpay", "paypal"]).pasarelas;
    const base = { monto: 100, ordenCodigo: "CM-1", referenciaPasarela: "ref" };
    expect(await devolverConPasarelaDelPago(dos)!({ ...base, pasarela: "paypal" })).toMatchObject({ pasarela: "paypal", referencia: "paypal-dev" });
    // Sin pasarela reconocida: la por defecto.
    expect(await devolverConPasarelaDelPago(dos)!({ ...base, pasarela: null })).toMatchObject({ pasarela: "webpay" });
    // Con una sola habilitada se usa esa aunque la orden se haya pagado con otra (como antes).
    const una = setup(["webpay"]).pasarelas;
    expect(await devolverConPasarelaDelPago(una)!({ ...base, pasarela: "paypal" })).toMatchObject({ pasarela: "webpay" });
    // Con varias, una que no esta habilitada lanza con el nombre de la que cobro.
    await expect(devolverConPasarelaDelPago(dos)!({ ...base, pasarela: "simulada" })).rejects.toMatchObject({ pasarela: "simulada" });
    expect(devolverConPasarelaDelPago([{ nombre: "x", iniciar: async () => ({ token: "", url: "" }), confirmar: async () => { throw new Error(); } }])).toBeUndefined();
  });
});
