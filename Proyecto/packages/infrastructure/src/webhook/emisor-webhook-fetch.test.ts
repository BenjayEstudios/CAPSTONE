import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EmisorWebhookFetch, esDireccionLocal } from "./emisor-webhook-fetch.js";

// Emisor de webhooks (KAN-228): reglas de URL (https, sin red local) y envio
// real contra un servidor HTTP local levantado por el test.

describe("esDireccionLocal", () => {
  it("privadas, loopback, link-local y CGNAT son locales; publicas no", () => {
    for (const ip of ["10.1.2.3", "127.0.0.1", "172.16.0.1", "172.31.255.255", "192.168.1.10", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "no-es-ip"]) {
      expect(esDireccionLocal(ip), ip).toBe(true);
    }
    for (const ip of ["8.8.8.8", "172.32.0.1", "200.1.2.3", "2001:4860:4860::8888"]) expect(esDireccionLocal(ip), ip).toBe(false);
  });
});

describe("EmisorWebhookFetch.revisarUrl", () => {
  const publico = new EmisorWebhookFetch({ resolver: async (h) => (h === "interno.example.cl" ? ["10.0.0.5"] : ["200.1.2.3"]) });
  it("exige https y rechaza hosts que resuelven a la red local", async () => {
    expect(await publico.revisarUrl("https://erp.example.cl/hook")).toBeNull();
    expect(await publico.revisarUrl("http://erp.example.cl/hook")).toBe("Solo se permite https");
    expect(await publico.revisarUrl("https://interno.example.cl/hook")).toBe("El host apunta a una red local");
    expect(await publico.revisarUrl("https://127.0.0.1/hook")).toBe("El host apunta a una red local");
    expect(await publico.revisarUrl("https://[::1]/hook")).toBe("El host apunta a una red local");
    expect(await publico.revisarUrl("nada")).toBe("URL invalida");
  });
  it("con permitirRedLocal (desarrollo) acepta http y localhost", async () => {
    expect(await new EmisorWebhookFetch({ permitirRedLocal: true }).revisarUrl("http://127.0.0.1:9/x")).toBeNull();
  });
  it("una URL no permitida no se envia y vuelve como fallo, sin lanzar", async () => {
    expect(await publico.enviar({ url: "https://127.0.0.1/x", cuerpo: "{}", cabeceras: {} })).toEqual({ ok: false, codigoHttp: null, error: "El host apunta a una red local" });
  });
});

// Determinista bajo carga (2026-12-12, docs/cambios/2026-12-12-test-webhook-intermitente.md):
// antes todo el bloque usaba timeoutMs: 200 y el primer envio del proceso,
// que inicializa undici (el fetch de Node) en frio, pasaba de 200 ms en CI y
// volvia "Sin respuesta en 200 ms". Ahora los envios que deben responder usan
// el timeout de produccion (10 s), y el timeout se prueba contra una ruta que
// nunca responde: el corte es el unico desenlace posible, sin carrera de relojes.
describe("EmisorWebhookFetch.enviar (servidor local)", { timeout: 20_000 }, () => {
  let servidor: Server;
  let base: string;
  const recibidos: Array<{ url: string; cuerpo: string; cabeceras: Record<string, unknown> }> = [];
  // Respuestas de /colgado: quedan abiertas hasta el afterAll.
  const colgadas: ServerResponse[] = [];
  beforeAll(async () => {
    servidor = createServer((req, res) => {
      let cuerpo = "";
      req.on("data", (c) => (cuerpo += c));
      req.on("end", () => {
        recibidos.push({ url: req.url!, cuerpo, cabeceras: req.headers });
        if (req.url === "/colgado") return void colgadas.push(res);
        if (req.url === "/redirige") return void res.writeHead(302, { Location: "http://169.254.169.254/" }).end();
        res.writeHead(req.url === "/caido" ? 503 : 204).end();
      });
    });
    await new Promise<void>((r) => servidor.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    for (const res of colgadas) res.destroy();
    servidor.closeAllConnections();
    await new Promise<void>((r) => servidor.close(() => r()));
  });

  // Timeout de produccion: un servidor local que responde no puede agotarlo.
  const emisor = new EmisorWebhookFetch({ permitirRedLocal: true });

  it("POST con el cuerpo exacto y las cabeceras; 2xx = ok", async () => {
    const r = await emisor.enviar({ url: `${base}/ok`, cuerpo: '{"b":1,"a":2}', cabeceras: { "X-Cotizapp-Firma": "sha256=abc" } });
    expect(r).toEqual({ ok: true, codigoHttp: 204, error: null });
    expect(recibidos.at(-1)).toMatchObject({ url: "/ok", cuerpo: '{"b":1,"a":2}' });
    expect(recibidos.at(-1)!.cabeceras).toMatchObject({ "content-type": "application/json", "x-cotizapp-firma": "sha256=abc" });
  });

  it("no 2xx, redireccion (no se sigue) y conexion rechazada son fallos", async () => {
    expect(await emisor.enviar({ url: `${base}/caido`, cuerpo: "{}", cabeceras: {} })).toEqual({ ok: false, codigoHttp: 503, error: "Respuesta HTTP 503" });
    expect(await emisor.enviar({ url: `${base}/redirige`, cuerpo: "{}", cabeceras: {} })).toMatchObject({ ok: false, codigoHttp: 302 });
    expect((await emisor.enviar({ url: "http://127.0.0.1:1/x", cuerpo: "{}", cabeceras: {} })).error).toMatch(/^Error de conexion/);
  });

  it("sin respuesta dentro de timeoutMs: corta y es fallo, sin lanzar", async () => {
    const apurado = new EmisorWebhookFetch({ permitirRedLocal: true, timeoutMs: 100 });
    const inicio = performance.now();
    expect(await apurado.enviar({ url: `${base}/colgado`, cuerpo: "{}", cabeceras: {} })).toEqual({ ok: false, codigoHttp: null, error: "Sin respuesta en 100 ms" });
    // Corta por el reloj, no antes (holgura de 5 ms por el redondeo de timers).
    expect(performance.now() - inicio).toBeGreaterThanOrEqual(95);
  });
});
