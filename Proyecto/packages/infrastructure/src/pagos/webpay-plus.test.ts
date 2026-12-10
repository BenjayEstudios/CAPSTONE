import { describe, expect, it } from "vitest";
import { WEBPAY_URL_INTEGRACION, WebpayPlus } from "./webpay-plus.js";

// Devolucion por Webpay Plus (KAN-148) con un fetch simulado: nunca llama a Transbank.
function crear(respuesta: { status?: number; json: unknown }) {
  const llamadas: Array<{ url: string; init: RequestInit }> = [];
  const fetchFalso = (async (url: string, init: RequestInit) => {
    llamadas.push({ url, init });
    return new Response(JSON.stringify(respuesta.json), { status: respuesta.status ?? 200 });
  }) as unknown as typeof fetch;
  const w = new WebpayPlus({ codigoComercio: "597055555532", apiKey: "secreto", baseUrl: WEBPAY_URL_INTEGRACION, fetch: fetchFalso });
  return { w, llamadas };
}
const token = "01ab9f0e2c4d6b8a01ab9f0e2c4d6b8a01ab9f0e2c4d6b8a01ab9f0e2c4d6b8a";
const solicitud = { referencia: token, monto: 5000, ordenCompra: "CM-90012" };

describe("WebpayPlus.devolver (KAN-148)", () => {
  it("POST /transactions/{token}/refunds con { amount } y las cabeceras de Transbank; NULLIFIED devuelve su autorizacion", async () => {
    const { w, llamadas } = crear({
      json: { type: "NULLIFIED", authorization_code: "123456", authorization_date: "2026-12-08T12:00:00.000Z", nullified_amount: 5000, balance: 75150, response_code: 0 }
    });
    expect(await w.devolver(solicitud)).toEqual({ referencia: "123456", tipo: "NULLIFIED" });
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0]!.url).toBe(`${WEBPAY_URL_INTEGRACION}/rswebpaytransaction/api/webpay/v1.2/transactions/${token}/refunds`);
    expect(llamadas[0]!.init.method).toBe("POST");
    expect(llamadas[0]!.init.headers).toMatchObject({
      "Tbk-Api-Key-Id": "597055555532",
      "Tbk-Api-Key-Secret": "secreto",
      "Content-Type": "application/json"
    });
    expect(JSON.parse(String(llamadas[0]!.init.body))).toEqual({ amount: 5000 });
  });

  it("REVERSED (reversa del mismo dia) es una devolucion exitosa sin codigo de autorizacion", async () => {
    expect(await crear({ json: { type: "REVERSED" } }).w.devolver(solicitud)).toEqual({ referencia: null, tipo: "REVERSED" });
  });

  it("lanza si Transbank rechaza (HTTP 422), si la anulacion no se aprueba o si el tipo es desconocido", async () => {
    await expect(crear({ status: 422, json: { error_message: "Invalid value for parameter: amount" } }).w.devolver(solicitud)).rejects.toThrow(
      /Webpay 422: Invalid value for parameter: amount/
    );
    await expect(crear({ json: { type: "NULLIFIED", response_code: -1 } }).w.devolver(solicitud)).rejects.toThrow(/NULLIFIED.*-1/);
    await expect(crear({ json: {} }).w.devolver(solicitud)).rejects.toThrow(/estado desconocido/);
  });

  it("escapa el token en la ruta", async () => {
    const { w, llamadas } = crear({ json: { type: "REVERSED" } });
    await w.devolver({ ...solicitud, referencia: "a/b?c" });
    expect(llamadas[0]!.url).toMatch(/\/transactions\/a%2Fb%3Fc\/refunds$/);
  });
});
