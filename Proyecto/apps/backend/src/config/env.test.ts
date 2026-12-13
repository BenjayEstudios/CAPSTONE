import cors from "@fastify/cors";
import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import { loadEnv } from "./env.js";

const base = { DATABASE_URL: "mysql://x", JWT_SECRET: "s" };

describe("CORS_ORIGIN", () => {
  it("default incluye ambos frontends", () => {
    expect(loadEnv(base).CORS_ORIGIN).toEqual(["http://localhost:4200", "http://localhost:4300"]);
  });
  it("un solo origen sigue funcionando", () => {
    expect(loadEnv({ ...base, CORS_ORIGIN: "http://a.cl" }).CORS_ORIGIN).toEqual(["http://a.cl"]);
  });
  it("lista con espacios y vacios", () => {
    expect(loadEnv({ ...base, CORS_ORIGIN: " http://a.cl , ,http://b.cl," }).CORS_ORIGIN).toEqual(["http://a.cl", "http://b.cl"]);
  });
  it("preflight: origen permitido vs no permitido", async () => {
    const app = Fastify();
    await app.register(cors, { origin: loadEnv(base).CORS_ORIGIN });
    const pre = (origin: string) =>
      app.inject({
        method: "OPTIONS",
        url: "/auth/admin/login",
        headers: { origin, "access-control-request-method": "POST" }
      });
    expect((await pre("http://localhost:4300")).headers["access-control-allow-origin"]).toBe("http://localhost:4300");
    expect((await pre("http://evil.example")).headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("variables vacias", () => {
  it("una variable vacia del .env cuenta como no definida (el .env.example arranca)", () => {
    const env = loadEnv({ ...base, SMTP_HOST: "", SMTP_USER: "", SMTP_PASS: "", SMTP_FROM: "", MAIL_OUT_DIR: "", PORT: "" });
    expect(env.SMTP_HOST).toBeUndefined();
    expect(env.PORT).toBe(3000);
  });
  it("las obligatorias vacias siguen fallando", () => {
    expect(() => loadEnv({ ...base, JWT_SECRET: "" })).toThrow();
  });
});

describe("PASARELA (KAN-164)", () => {
  it("webpay por defecto; simulada solo fuera de produccion", async () => {
    expect(loadEnv(base).PASARELA).toBe("webpay");
    expect(loadEnv({ ...base, PASARELA: "simulada" }).PASARELA).toBe("simulada");
    expect(() => loadEnv({ ...base, PASARELA: "simulada", NODE_ENV: "production" })).toThrow(/simulada/);
    expect(() => loadEnv({ ...base, PASARELA: "simulada", WEBPAY_ENTORNO: "produccion", WEBPAY_CODIGO_COMERCIO: "1", WEBPAY_API_KEY: "k" })).toThrow(/simulada/);
    const { crearPasarelaPago } = await import("../lib/pasarela.js");
    expect(crearPasarelaPago(loadEnv({ ...base, PASARELA: "simulada" })).nombre).toBe("simulada");
    expect(crearPasarelaPago(loadEnv(base)).nombre).not.toBe("simulada");
  });
});

describe("PASARELA=paypal (KAN-148)", () => {
  it("exige las credenciales y arma el adaptador PayPal", async () => {
    expect(() => loadEnv({ ...base, PASARELA: "paypal" })).toThrow(/PAYPAL_CLIENT_ID/);
    const env = loadEnv({ ...base, PASARELA: "paypal", PAYPAL_CLIENT_ID: "id", PAYPAL_CLIENT_SECRET: "sec" });
    expect(env.PAYPAL_ENTORNO).toBe("sandbox");
    expect(env.PAYPAL_CLP_POR_USD).toBe(950);
    const { crearPasarelaPago } = await import("../lib/pasarela.js");
    expect(crearPasarelaPago(env).nombre).toBe("paypal");
  });
});

describe("PASARELAS (KAN-233)", () => {
  it("sin PASARELAS la unica es PASARELA, como antes", async () => {
    const { pasarelasHabilitadas } = await import("./env.js");
    expect(pasarelasHabilitadas(loadEnv(base))).toEqual(["webpay"]);
    expect(pasarelasHabilitadas(loadEnv({ ...base, PASARELA: "simulada" }))).toEqual(["simulada"]);
    expect(loadEnv(base).PASARELAS).toBeUndefined();
  });

  it("lista separada por comas, en orden de preferencia; manda sobre PASARELA", async () => {
    const { pasarelasHabilitadas } = await import("./env.js");
    const { crearPasarelaPago, crearPasarelasPago } = await import("../lib/pasarela.js");
    const env = loadEnv({ ...base, PASARELA: "paypal", PASARELAS: " simulada , webpay ", PAYPAL_CLIENT_ID: "id", PAYPAL_CLIENT_SECRET: "sec" });
    expect(pasarelasHabilitadas(env)).toEqual(["simulada", "webpay"]);
    expect(crearPasarelasPago(env).map((p) => p.nombre)).toEqual(["simulada", "webpay"]);
    expect(crearPasarelaPago(env).nombre).toBe("simulada");
  });

  it("valida: codigos conocidos, sin repetir, credenciales de PayPal y nada de simulada en produccion", () => {
    expect(() => loadEnv({ ...base, PASARELAS: "webpay,bitcoin" })).toThrow();
    expect(() => loadEnv({ ...base, PASARELAS: "," })).toThrow(/vacia/);
    expect(() => loadEnv({ ...base, PASARELAS: "webpay,webpay" })).toThrow(/repite/);
    expect(() => loadEnv({ ...base, PASARELAS: "webpay,paypal" })).toThrow(/PAYPAL_CLIENT_ID/);
    expect(() => loadEnv({ ...base, PASARELAS: "webpay,simulada", NODE_ENV: "production" })).toThrow(/PASARELAS=simulada/);
    // PASARELA queda sin efecto si PASARELAS no la incluye: no exige credenciales de PayPal.
    expect(() => loadEnv({ ...base, PASARELA: "paypal", PASARELAS: "webpay" })).not.toThrow();
  });
});

describe("FASTIFY_TRUST_PROXY", () => {
  it("false por defecto y acepta true", () => {
    expect(loadEnv(base).FASTIFY_TRUST_PROXY).toBe(false);
    expect(loadEnv({ ...base, FASTIFY_TRUST_PROXY: "true" }).FASTIFY_TRUST_PROXY).toBe(true);
    expect(() => loadEnv({ ...base, FASTIFY_TRUST_PROXY: "si" })).toThrow();
  });
});

describe("COURIER_DRIVER (KAN-215)", () => {
  it("simulado por defecto; enviame sin ENVIAME_API_KEY queda apagado y usa el simulado", async () => {
    const { crearServicioCourier } = await import("../lib/courier.js");
    const env = loadEnv(base);
    expect(env).toMatchObject({ COURIER_DRIVER: "simulado", ENVIAME_ENTORNO: "stage", ENVIAME_CARRIER: "BLX", COURIER_CREAR_AL_DESPACHAR: true });
    expect(crearServicioCourier(env).nombre).toBe("simulado");
    const avisos: string[] = [];
    expect(crearServicioCourier(loadEnv({ ...base, COURIER_DRIVER: "enviame" }), (m) => avisos.push(m)).nombre).toBe("simulado");
    expect(avisos[0]).toMatch(/apagado/);
    expect(crearServicioCourier(loadEnv({ ...base, COURIER_DRIVER: "enviame", ENVIAME_API_KEY: "k", ENVIAME_EMPRESA_ID: "1" })).nombre).toBe("enviame");
    expect(loadEnv({ ...base, COURIER_CREAR_AL_DESPACHAR: "false" }).COURIER_CREAR_AL_DESPACHAR).toBe(false);
    expect(() => loadEnv({ ...base, COURIER_DRIVER: "bluex" })).toThrow();
  });
});

describe("Carga con IA (KAN-236)", () => {
  it("claude por defecto y apagado sin ANTHROPIC_API_KEY (vacia cuenta como no definida); falso solo fuera de produccion", async () => {
    const { crearExtractorListaPrecios } = await import("../lib/ia.js");
    const { ExtractorListaPreciosClaude, ExtractorListaPreciosFalso, MODELO_IA_POR_DEFECTO } = await import("@cotizapp/infrastructure");
    const env = loadEnv({ ...base, ANTHROPIC_API_KEY: "" });
    expect(env).toMatchObject({ IA_EXTRACTOR: "claude", IA_TIMEOUT_MS: 55_000, IA_RATE_LIMIT_MAX: 10, IA_RATE_LIMIT_WINDOW_SEC: 600 });
    expect(crearExtractorListaPrecios(env)).toBeNull();
    const conClave = crearExtractorListaPrecios(loadEnv({ ...base, ANTHROPIC_API_KEY: "sk-ant-solo-test" }));
    expect(conClave).toBeInstanceOf(ExtractorListaPreciosClaude);
    expect((conClave as InstanceType<typeof ExtractorListaPreciosClaude>).modelo).toBe(MODELO_IA_POR_DEFECTO);
    const otroModelo = crearExtractorListaPrecios(loadEnv({ ...base, ANTHROPIC_API_KEY: "k", IA_MODELO: "claude-sonnet-5-5" }));
    expect((otroModelo as InstanceType<typeof ExtractorListaPreciosClaude>).modelo).toBe("claude-sonnet-5-5");
    expect(crearExtractorListaPrecios(loadEnv({ ...base, IA_EXTRACTOR: "falso" }))).toBeInstanceOf(ExtractorListaPreciosFalso);
    expect(() => loadEnv({ ...base, IA_EXTRACTOR: "falso", NODE_ENV: "production" })).toThrow(/IA_EXTRACTOR=falso/);
  });
});

describe("correo (KAN-234)", () => {
  it("consola por defecto; SMTP_SECURE automatico si viene vacio; MAIL_REDIRIGIR_A opcional", () => {
    const env = loadEnv({ ...base, SMTP_SECURE: "", MAIL_REDIRIGIR_A: "" });
    expect(env.MAIL_DRIVER).toBe("consola");
    expect(env.SMTP_SECURE).toBeUndefined();
    expect(env.MAIL_REDIRIGIR_A).toBeUndefined();
  });
  it("smtp con secure explicito y redireccion", () => {
    const env = loadEnv({
      ...base,
      MAIL_DRIVER: "smtp",
      SMTP_HOST: "smtp-relay.brevo.com",
      SMTP_PORT: "587",
      SMTP_SECURE: "false",
      SMTP_FROM: "Cotizapp <demo@gmail.com>",
      MAIL_REDIRIGIR_A: "demo@gmail.com"
    });
    expect(env).toMatchObject({ SMTP_PORT: 587, SMTP_SECURE: false, MAIL_REDIRIGIR_A: ["demo@gmail.com"] });
    expect(() => loadEnv({ ...base, MAIL_DRIVER: "smtp" })).toThrow(/SMTP_HOST/);
    expect(() => loadEnv({ ...base, MAIL_REDIRIGIR_A: "no-es-correo" })).toThrow(/MAIL_REDIRIGIR_A/);
    expect(() => loadEnv({ ...base, SMTP_SECURE: "si" })).toThrow();
  });
  it("MAIL_REDIRIGIR_A con varias casillas: separadas por coma, sin espacios ni duplicados, maximo 5", () => {
    expect(loadEnv({ ...base, MAIL_REDIRIGIR_A: "a@x.cl, b@y.cl ,c@z.cl" }).MAIL_REDIRIGIR_A).toEqual(["a@x.cl", "b@y.cl", "c@z.cl"]);
    expect(loadEnv({ ...base, MAIL_REDIRIGIR_A: "a@x.cl, A@x.cl, b@y.cl" }).MAIL_REDIRIGIR_A).toEqual(["a@x.cl", "b@y.cl"]);
    expect(() => loadEnv({ ...base, MAIL_REDIRIGIR_A: "a@x.cl, no-es-correo" })).toThrow(/MAIL_REDIRIGIR_A: Correo invalido: no-es-correo/);
    expect(() => loadEnv({ ...base, MAIL_REDIRIGIR_A: "a@x.cl,b@x.cl,c@x.cl,d@x.cl,e@x.cl,f@x.cl" })).toThrow(/Maximo 5 correos/);
  });
});

describe("SCHEDULER_ENABLED (KAN-235)", () => {
  it("apagado por defecto (local y tests no ejecutan nada); true lo enciende; intervalo 30 s", () => {
    expect(loadEnv(base).SCHEDULER_ENABLED).toBe(false);
    expect(loadEnv(base).SCHEDULER_INTERVAL_MS).toBe(30_000);
    expect(loadEnv({ ...base, SCHEDULER_ENABLED: "true" }).SCHEDULER_ENABLED).toBe(true);
    expect(loadEnv({ ...base, SCHEDULER_ENABLED: "" }).SCHEDULER_ENABLED).toBe(false);
    expect(() => loadEnv({ ...base, SCHEDULER_ENABLED: "si" })).toThrow();
    expect(() => loadEnv({ ...base, SCHEDULER_INTERVAL_MS: "10" })).toThrow();
  });
});
