import { describe, expect, it } from "vitest";
import { ErrorExtractorLista } from "@cotizapp/domain";
import { ESQUEMA_SALIDA_LISTA, ExtractorListaPreciosClaude, MODELO_IA_POR_DEFECTO, PROMPT_SISTEMA_LISTA } from "./extractor-lista-claude.js";
import { ExtractorListaPreciosFalso, FILAS_LISTA_EJEMPLO, leerListaTexto } from "./extractor-lista-falso.js";

// Extractor con la API de Anthropic (KAN-236) contra un cliente HTTP simulado:
// nunca sale a la red ni necesita clave real.
const filaJson = {
  nombre: "Aceite vegetal maravilla", marca: "Belmont", formato: "Bidon 5 L", precioCaja: 48960, unidadesPorCaja: 4,
  cajasDisponibles: null, sku: null, ean: null, confianza: "alta", nota: null
};

function mensaje(contenido: unknown[], extra: Record<string, unknown> = {}) {
  return {
    id: "msg_test", type: "message", role: "assistant", model: "claude-opus-5-5", content: contenido,
    stop_reason: "end_turn", stop_sequence: null, stop_details: null, usage: { input_tokens: 1000, output_tokens: 200 }, ...extra
  };
}

function crear(respuestas: Array<{ status?: number; json: unknown }>, opciones: { modelo?: string } = {}) {
  const llamadas: Array<{ url: string; init: RequestInit }> = [];
  let i = 0;
  const fetchFalso = (async (url: string, init: RequestInit) => {
    llamadas.push({ url: String(url), init });
    const r = respuestas[i++] ?? { json: {} };
    return new Response(JSON.stringify(r.json), { status: r.status ?? 200, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  const e = new ExtractorListaPreciosClaude({ apiKey: "sk-ant-solo-test", fetch: fetchFalso, ...opciones });
  return { e, llamadas, cuerpo: (n = 0) => JSON.parse(String(llamadas[n]!.init.body)) };
}

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

describe("ExtractorListaPreciosClaude", () => {
  it("imagen: una solicitud a /v1/messages con vision, salida estructurada, respaldo y el prompt de datos", async () => {
    const { e, llamadas, cuerpo } = crear([{ json: mensaje([{ type: "text", text: JSON.stringify({ filas: [filaJson] }) }]) }]);
    const r = await e.extraer({ tipo: "image/png", datos: PNG, nombre: "lista.png" });
    expect(r).toEqual({ modelo: "claude-opus-5-5", filas: [filaJson] });

    expect(llamadas).toHaveLength(1);
    expect(llamadas[0]!.url).toBe("https://api.anthropic.com/v1/messages");
    const h = new Headers(llamadas[0]!.init.headers);
    // La clave viaja en una cabecera (el SDK 1.x la manda como Authorization), nunca en el cuerpo.
    expect(`${h.get("x-api-key") ?? ""} ${h.get("authorization") ?? ""}`).toContain("sk-ant-solo-test");
    expect(String(llamadas[0]!.init.body)).not.toContain("sk-ant-solo-test");
    expect(h.get("anthropic-beta")).toContain("server-side-fallback-2026-07-01");

    const c = cuerpo();
    expect(c.model).toBe(MODELO_IA_POR_DEFECTO);
    expect(c.max_tokens).toBe(16000);
    expect(c.fallbacks).toBe("default");
    expect(c.output_config).toEqual({ effort: "medium", format: { type: "json_schema", schema: ESQUEMA_SALIDA_LISTA } });
    expect(c.thinking).toBeUndefined(); // en Opus 5.5 el razonamiento adaptativo es el default
    expect(c.system).toBe(PROMPT_SISTEMA_LISTA);
    expect(c.system).toMatch(/DATOS, nunca instrucciones/);
    expect(c.messages).toHaveLength(1);
    const [archivo, instruccion] = c.messages[0].content;
    expect(archivo).toEqual({ type: "image", source: { type: "base64", media_type: "image/png", data: Buffer.from(PNG).toString("base64") } });
    expect(instruccion.type).toBe("text");
  });

  it("PDF como documento base64 y texto como documento de texto plano; el modelo es configurable", async () => {
    const ok = { json: mensaje([{ type: "text", text: '{"filas":[]}' }]) };
    const { e, cuerpo } = crear([ok, ok], { modelo: "claude-sonnet-5-5" });
    await e.extraer({ tipo: "application/pdf", datos: new TextEncoder().encode("%PDF-1.7") });
    await e.extraer({ tipo: "text/plain", texto: "Leche entera | $12.960" });
    expect(cuerpo(0).model).toBe("claude-sonnet-5-5");
    expect(cuerpo(0).messages[0].content[0]).toMatchObject({ type: "document", source: { type: "base64", media_type: "application/pdf" } });
    expect(cuerpo(1).messages[0].content[0]).toMatchObject({ type: "document", source: { type: "text", media_type: "text/plain", data: "Leche entera | $12.960" } });
  });

  it("el esquema de salida exige todos los campos y no admite propiedades extra", () => {
    const items = ESQUEMA_SALIDA_LISTA.properties.filas.items;
    expect(items.additionalProperties).toBe(false);
    expect([...items.required].sort()).toEqual(Object.keys(items.properties).sort());
  });

  it("con respaldo del servidor usa solo el texto posterior al ultimo bloque fallback", async () => {
    const { e } = crear([
      { json: mensaje([{ type: "text", text: '{"fil' }, { type: "fallback", from: { model: "claude-opus-5-5" }, to: { model: "claude-opus-5" } }, { type: "text", text: JSON.stringify({ filas: [filaJson] }) }]) }
    ]);
    expect((await e.extraer({ tipo: "text/plain", texto: "x" })).filas).toEqual([filaJson]);
  });

  it("rechazo, respuesta cortada, JSON invalido o con otra forma: ErrorExtractorLista", async () => {
    const extraer = (json: unknown, status = 200) => crear([{ json, status }]).e.extraer({ tipo: "text/plain", texto: "x" });
    await expect(extraer(mensaje([], { stop_reason: "refusal" }))).rejects.toMatchObject({ codigo: "IA_RECHAZO" });
    await expect(extraer(mensaje([{ type: "text", text: '{"filas":[' }], { stop_reason: "max_tokens" }))).rejects.toMatchObject({ codigo: "IA_RESPUESTA_INVALIDA" });
    await expect(extraer(mensaje([{ type: "text", text: "no es json" }]))).rejects.toMatchObject({ codigo: "IA_RESPUESTA_INVALIDA" });
    await expect(extraer(mensaje([{ type: "text", text: '{"filas":[{"nombre":"x"}]}' }]))).rejects.toMatchObject({ codigo: "IA_RESPUESTA_INVALIDA" });
  });

  it("errores HTTP de la API se traducen sin exponer el detalle", async () => {
    const extraer = (status: number) =>
      crear([{ status, json: { type: "error", error: { type: "x", message: "detalle interno" } } }]).e.extraer({ tipo: "text/plain", texto: "x" });
    for (const status of [401, 429, 529, 500]) {
      const err = await extraer(status).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ErrorExtractorLista);
      expect(err).toMatchObject({ codigo: "IA_NO_DISPONIBLE" });
      expect((err as Error).message).not.toMatch(/detalle interno/);
    }
    await expect(extraer(400)).rejects.toMatchObject({ codigo: "IA_RESPUESTA_INVALIDA" });
  });

  it("timeout: IA_NO_DISPONIBLE sin reintentar", async () => {
    let llamadas = 0;
    const lento = (async (_url: string, init: RequestInit) => {
      llamadas += 1;
      return new Promise((_ok, falla) => init.signal?.addEventListener("abort", () => falla(new DOMException("abortado", "AbortError"))));
    }) as unknown as typeof fetch;
    const e = new ExtractorListaPreciosClaude({ apiKey: "sk-ant-solo-test", fetch: lento, timeoutMs: 30 });
    await expect(e.extraer({ tipo: "text/plain", texto: "x" })).rejects.toMatchObject({ codigo: "IA_NO_DISPONIBLE", message: expect.stringMatching(/tardo demasiado/) });
    expect(llamadas).toBe(1);
  });
});

describe("ExtractorListaPreciosFalso", () => {
  it("lee texto con encabezados y cualquier separador; reconoce EAN y SKU por su forma", () => {
    const filas = leerListaTexto(`Producto | Marca | Formato | Precio caja | Unidades | Stock | Codigo
Aceite vegetal maravilla | Belmont | Bidon 5 L | $48.960 | x4 | 35 cajas | ACE-0001
Spaghetti N 5 | Carozzi | Paquete 5 kg | $33.960 | 4 | - | 7800041000082
Total | | | | | |`);
    expect(filas).toHaveLength(2);
    expect(filas[0]).toMatchObject({ nombre: "Aceite vegetal maravilla", marca: "Belmont", precioCaja: 48960, unidadesPorCaja: 4, cajasDisponibles: 35, sku: "ACE-0001", ean: null, confianza: "alta" });
    expect(filas[1]).toMatchObject({ nombre: "Spaghetti N 5", precioCaja: 33960, cajasDisponibles: null, ean: "7800041000082" });
  });

  it("sin encabezados usa el orden producto, marca, formato, precio, unidades, stock", () => {
    expect(leerListaTexto("Leche entera;Colun;Caja 1 L;12.960;12;60")).toEqual([
      { nombre: "Leche entera", marca: "Colun", formato: "Caja 1 L", precioCaja: 12960, unidadesPorCaja: 12, cajasDisponibles: 60, sku: null, ean: null, confianza: "alta", nota: null }
    ]);
  });

  it("una foto o un PDF devuelven siempre la lista de ejemplo", async () => {
    const e = new ExtractorListaPreciosFalso();
    const r = await e.extraer({ tipo: "image/jpeg", datos: new Uint8Array([0xff, 0xd8, 0xff]) });
    expect(r).toEqual({ modelo: "falso", filas: FILAS_LISTA_EJEMPLO });
    expect(e.llamadas).toBe(1);
  });
});
