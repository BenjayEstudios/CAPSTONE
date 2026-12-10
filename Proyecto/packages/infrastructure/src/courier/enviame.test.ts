import { describe, expect, it } from "vitest";
import { ENVIAME_URL_STAGE, Enviame } from "./enviame.js";

// Envíame con fetch simulado (KAN-215): nunca sale a la red.
function crear(respuestas: Array<{ status?: number; json: unknown }>, opciones: { empresaId?: string } = { empresaId: "777" }) {
  const llamadas: Array<{ url: string; init: RequestInit }> = [];
  let i = 0;
  const fetchFalso = (async (url: string, init: RequestInit) => {
    llamadas.push({ url, init });
    const r = respuestas[i++] ?? { json: {} };
    return new Response(JSON.stringify(r.json), { status: r.status ?? 200 });
  }) as unknown as typeof fetch;
  const e = new Enviame({ apiKey: "clave", baseUrl: ENVIAME_URL_STAGE, fetch: fetchFalso, ...opciones });
  return { e, llamadas };
}
const quilicura = { comunaId: 21, comuna: "Quilicura", comunaCodigo: "13125", regionCodigo: "13" };
const nunoa = { comunaId: 20, comuna: "Ñuñoa", comunaCodigo: "13120", regionCodigo: "13" };
const envio = {
  origen: quilicura, destino: nunoa, bultos: 2, pesoKg: 20, referencia: "CM-90012-E21", descripcion: "Pedido CM-90012: 2 cajas", valorDeclarado: 28920,
  destinatario: { nombre: "El Fogón", email: "compras@elfogon.test", telefono: "+56911111111", direccion: "Av. Irarrázaval 3450, Local 2", referencia: "Portón negro" }
};

describe("Enviame (KAN-215, esqueleto)", () => {
  it("cotizar: GET /api/v1/prices con los codigos CUT, el peso y el carrier BLX; elige la tarifa mas baja", async () => {
    const { e, llamadas } = crear([
      { json: { data: [{ carrier: "BLX", service: "express", price: 5990, days: 1 }, { carrier: "BLX", service: "normal", price: 3990, days: 2 }] } }
    ]);
    expect(await e.cotizar({ origen: quilicura, destino: nunoa, bultos: 2, pesoKg: 20 })).toEqual({ courier: "BLX", servicio: "normal", tarifa: 3990, plazoHoras: 48 });
    const u = new URL(llamadas[0]!.url);
    expect(`${u.origin}${u.pathname}`).toBe("https://stage.api.enviame.io/api/v1/prices");
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ from_place_code: "13125", to_place_code: "13120", weight: "20", carrier: "BLX" });
    expect(llamadas[0]!.init.method).toBe("GET");
    expect(llamadas[0]!.init.headers).toMatchObject({ "x-api-key": "clave", "api-key": "clave" });
  });

  it("cotizar lanza si no hay tarifas o Envíame responde un error", async () => {
    await expect(crear([{ json: { data: [] } }]).e.cotizar({ origen: quilicura, destino: nunoa, bultos: 1, pesoKg: 10 })).rejects.toThrow(/sin tarifas/);
    await expect(crear([{ status: 401, json: { message: "Unauthenticated." } }]).e.cotizar({ origen: quilicura, destino: nunoa, bultos: 1, pesoKg: 10 })).rejects.toThrow(
      /Enviame 401: Unauthenticated/
    );
  });

  it("crearEnvio: POST /api/s2/v2/companies/{empresa}/deliveries con la forma de la doc; lee id, tracking y etiqueta", async () => {
    const { e, llamadas } = crear([
      { json: { data: { identifier: 987654, tracking_number: "BLX0001", carrier: { code: "BLX" }, label: { PDF: "https://enviame.test/label.pdf" } } } }
    ]);
    expect(await e.crearEnvio(envio)).toEqual({ courier: "BLX", codigoSeguimiento: "BLX0001", idExterno: "987654", etiquetaUrl: "https://enviame.test/label.pdf" });
    expect(llamadas[0]!.url).toBe("https://stage.api.enviame.io/api/s2/v2/companies/777/deliveries");
    expect(llamadas[0]!.init.method).toBe("POST");
    const cuerpo = JSON.parse(String(llamadas[0]!.init.body));
    expect(cuerpo.shipping_order).toEqual({ imported_id: "CM-90012-E21", n_packages: 2, weight: 20, order_price: 28920, content_description: "Pedido CM-90012: 2 cajas", type: "delivery" });
    expect(cuerpo.shipping_destination).toEqual({
      customer: { name: "El Fogón", email: "compras@elfogon.test", phone: "+56911111111" },
      delivery_address: { place: "Ñuñoa", full_address: "Av. Irarrázaval 3450, Local 2", information: "Portón negro" }
    });
    expect(cuerpo.carrier).toEqual({ carrier_code: "BLX" });
  });

  it("crearEnvio sin ENVIAME_EMPRESA_ID no llama a la red", async () => {
    const { e, llamadas } = crear([], {});
    await expect(e.crearEnvio(envio)).rejects.toThrow(/ENVIAME_EMPRESA_ID/);
    expect(llamadas).toHaveLength(0);
  });

  it("seguimiento: GET /api/s2/v2/deliveries/{id}/tracking y mapea status.code", async () => {
    const { e, llamadas } = crear([
      { json: { data: { status: { id: 3, name: "En tránsito", code: "IN_TRANSIT", created_at: "2026-12-08T15:00:00Z" } } } },
      { json: { data: { status: { code: "ALGO_NUEVO" } } } }
    ]);
    expect(await e.seguimiento("987654")).toEqual({ estado: "en_transito", detalle: "En tránsito", actualizadoEn: new Date("2026-12-08T15:00:00Z") });
    expect(llamadas[0]!.url).toBe("https://stage.api.enviame.io/api/s2/v2/deliveries/987654/tracking");
    expect((await e.seguimiento("1")).estado).toBe("desconocido");
  });
});
