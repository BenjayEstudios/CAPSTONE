import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { describe, expect, it } from "vitest";
import type {
  ColaTrabajos,
  DatosVentaPagada,
  EmisorWebhook,
  EntregaPorEnviar,
  EventoVentaPagada,
  NuevaEntregaWebhook,
  ResultadoEntregaWebhook,
  RespuestaWebhook,
  SolicitudWebhook,
  WebhookConfigurado,
  WebhookProveedorRepository
} from "@cotizapp/domain";
import {
  ABANDONO_ENVIO_MS,
  MAX_INTENTOS_WEBHOOK,
  backoffWebhook,
  despacharEntregasWebhook,
  encolarAvisoVenta,
  encolarEventoPrueba,
  entregarWebhook,
  HUERFANA_TRAS_MS,
  manejadorEntregarWebhook,
  MARGEN_PROGRAMACION_MS,
  procesarEntregasWebhook,
  programarEnCola
} from "./aviso-venta.use-cases.js";
import type { CriptoIntegracion } from "./integracion.use-cases.js";

// Aviso de venta por webhook (KAN-228): encolado, firma, envio con
// reintentos y el job.

const cripto: CriptoIntegracion = {
  aleatorio: (n) => randomBytes(n).toString("base64url"),
  sha256: (t) => createHash("sha256").update(t).digest("hex"),
  hmacSha256: (s, t) => createHmac("sha256", s).update(t).digest("hex")
};

const VENTA: DatosVentaPagada = {
  ordenId: 90,
  folio: "CM-10090",
  pagadaEn: new Date("2026-12-10T13:00:00Z"),
  envios: [
    {
      envioId: 501, proveedorId: 2, modalidad: "despacho", comuna: "Providencia", region: "Metropolitana de Santiago", plazoHoras: 24, costoDespacho: 3990, subtotal: 99920,
      lineas: [{ productoId: 1, sku: "ACE-001", ean: "7801234567890", producto: "Aceite vegetal", formato: "Bidon 5 L", ofertaId: 11, cajas: 2, precioPorCaja: 49960, total: 99920 }]
    },
    {
      envioId: 502, proveedorId: 3, modalidad: "retiro", comuna: "Quilicura", region: "Metropolitana de Santiago", plazoHoras: 48, costoDespacho: 0, subtotal: 38670,
      lineas: [{ productoId: 1, sku: "ACE-001", ean: "7801234567890", producto: "Aceite vegetal", formato: "Bidon 5 L", ofertaId: 12, cajas: 1, precioPorCaja: 38670, total: 38670 }]
    },
    {
      envioId: 503, proveedorId: 4, modalidad: "despacho", comuna: "Providencia", region: null, plazoHoras: null, costoDespacho: 0, subtotal: 1000,
      lineas: [{ productoId: 9, sku: "X", ean: null, producto: "Sal", formato: null, ofertaId: 13, cajas: 1, precioPorCaja: 1000, total: 1000 }]
    }
  ]
};

interface Fila extends NuevaEntregaWebhook {
  id: number;
  estado: "pendiente" | "enviando" | "entregada" | "fallida";
  intentos: number;
  proximoIntentoEn: Date | null;
  resultado?: ResultadoEntregaWebhook;
}

function montar(o: { webhooks?: WebhookConfigurado[]; fallaBase?: boolean; respuestas?: RespuestaWebhook[] } = {}) {
  const webhooks = o.webhooks ?? [
    { organizacionId: 2, url: "https://erp-andes.example.cl/cotizapp", secreto: "whsec_andes", activo: true, actualizadoEn: new Date() },
    { organizacionId: 3, url: "https://valle.example.cl/hook", secreto: "whsec_valle", activo: true, actualizadoEn: new Date() }
  ];
  const filas: Fila[] = [];
  let reloj = new Date("2026-12-10T13:00:05Z");
  const repo = {
    datosVentaPagada: async (id: number) => {
      if (o.fallaBase) throw new Error("ECONNRESET");
      return id === VENTA.ordenId ? VENTA : null;
    },
    activosDe: async (ids: number[]) => webhooks.filter((w) => ids.includes(w.organizacionId) && w.activo),
    obtener: async (org: number) => webhooks.find((w) => w.organizacionId === org) ?? null,
    encolar: async (es: NuevaEntregaWebhook[]) => {
      const ids: number[] = [];
      for (const e of es) {
        if (e.ordenId !== null && filas.some((f) => f.organizacionId === e.organizacionId && f.evento === e.evento && f.ordenId === e.ordenId)) continue;
        const id = filas.length + 1;
        filas.push({ ...e, id, estado: "pendiente", intentos: 0, proximoIntentoEn: reloj });
        ids.push(id);
      }
      return ids;
    },
    pendientes: async (ahora: Date) =>
      filas.filter((f) => (f.estado === "pendiente" || f.estado === "enviando") && f.proximoIntentoEn! <= ahora).map((f) => f.id),
    tomar: async (id: number, ahora: Date, abandono: number): Promise<EntregaPorEnviar | null> => {
      const f = filas.find((x) => x.id === id);
      if (!f || !(f.estado === "pendiente" || f.estado === "enviando") || f.proximoIntentoEn! > ahora) return null;
      f.estado = "enviando";
      f.proximoIntentoEn = new Date(ahora.getTime() + abandono);
      const w = webhooks.find((x) => x.organizacionId === f.organizacionId && x.activo);
      return { id: f.id, organizacionId: f.organizacionId, evento: f.evento, payload: f.payload, intentos: f.intentos, webhook: w ? { url: w.url, secreto: w.secreto } : null };
    },
    registrarResultado: async (id: number, r: ResultadoEntregaWebhook) => {
      const f = filas.find((x) => x.id === id)!;
      Object.assign(f, { estado: r.estado, intentos: r.intentos, proximoIntentoEn: r.proximoIntentoEn, resultado: r });
    }
  } as unknown as WebhookProveedorRepository;
  const enviados: SolicitudWebhook[] = [];
  const respuestas = [...(o.respuestas ?? [])];
  const emisor: EmisorWebhook = {
    enviar: async (s) => {
      enviados.push(s);
      return respuestas.shift() ?? { ok: true, codigoHttp: 200, error: null };
    }
  };
  const errores: string[] = [];
  const deps = { webhookRepository: repo, emisor, cripto, ahora: () => reloj, log: (m: string) => void errores.push(m) };
  return { deps, filas, enviados, errores, avanzar: (ms: number) => (reloj = new Date(reloj.getTime() + ms)) };
}

/** Verificacion como la haria el proveedor (ejemplo de API-PARA-PROVEEDORES.md). */
function firmaValida(secreto: string, cuerpo: string, cabecera: string | undefined): boolean {
  const esperada = Buffer.from("sha256=" + createHmac("sha256", secreto).update(cuerpo).digest("hex"));
  const recibida = Buffer.from(cabecera ?? "");
  return esperada.length === recibida.length && timingSafeEqual(esperada, recibida);
}

describe("encolar el aviso de venta (KAN-228)", () => {
  it("una entrega por proveedor con webhook activo, solo con su envio y sin datos del comprador", async () => {
    const { deps, filas } = montar();
    const ids = await encolarAvisoVenta(deps)(VENTA.ordenId);
    expect(ids).toEqual([1, 2]); // el proveedor 4 no tiene webhook
    const andes = JSON.parse(filas[0]!.payload) as EventoVentaPagada;
    expect(filas[0]).toMatchObject({ organizacionId: 2, evento: "venta.pagada", ordenId: 90 });
    expect(andes).toMatchObject({
      evento: "venta.pagada",
      datos: {
        ordenId: 90, folio: "CM-10090", envioId: 501, pagadaEn: "2026-12-10T13:00:00.000Z", modalidad: "despacho",
        comuna: "Providencia", subtotal: 99920, costoDespacho: 3990, moneda: "CLP",
        lineas: [{ sku: "ACE-001", ean: "7801234567890", cajas: 2, precioPorCaja: 49960 }]
      }
    });
    expect(andes.id).toMatch(/^evt_/);
    // Solo las lineas de ese proveedor, nada del comprador.
    expect(filas[0]!.payload).not.toContain("38670");
    expect(Object.keys(andes.datos).sort()).toEqual(
      ["comuna", "costoDespacho", "envioId", "folio", "lineas", "modalidad", "moneda", "ordenId", "pagadaEn", "plazoHoras", "region", "subtotal"].sort()
    );
  });

  it("no duplica una venta ya encolada; sin webhooks no encola", async () => {
    const { deps } = montar();
    await encolarAvisoVenta(deps)(VENTA.ordenId);
    expect(await encolarAvisoVenta(deps)(VENTA.ordenId)).toEqual([]);
    expect(await encolarAvisoVenta(montar({ webhooks: [] }).deps)(VENTA.ordenId)).toEqual([]);
    expect(await encolarAvisoVenta(deps)(12345)).toEqual([]);
  });

  it("nunca lanza: un fallo de la base se registra y devuelve vacio", async () => {
    const { deps, errores } = montar({ fallaBase: true });
    await expect(encolarAvisoVenta(deps)(VENTA.ordenId)).resolves.toEqual([]);
    expect(errores[0]).toContain("orden 90");
  });
});

describe("envio firmado y reintentos (KAN-228)", () => {
  it("firma el cuerpo exacto con el secreto del proveedor y manda las cabeceras", async () => {
    const { deps, filas, enviados } = montar();
    const [id] = await encolarAvisoVenta(deps)(VENTA.ordenId);
    const r = await entregarWebhook(deps)(id!);
    expect(r).toMatchObject({ estado: "entregada", intentos: 1, codigoHttp: 200 });
    const s = enviados[0]!;
    expect(s.url).toBe("https://erp-andes.example.cl/cotizapp");
    expect(s.cuerpo).toBe(filas[0]!.payload);
    expect(s.cabeceras).toMatchObject({ "X-Cotizapp-Evento": "venta.pagada", "X-Cotizapp-Entrega": "1", "X-Cotizapp-Intento": "1" });
    expect(firmaValida("whsec_andes", s.cuerpo, s.cabeceras["X-Cotizapp-Firma"])).toBe(true);
    expect(firmaValida("whsec_valle", s.cuerpo, s.cabeceras["X-Cotizapp-Firma"])).toBe(false);
    expect(firmaValida("whsec_andes", s.cuerpo.replace("99920", "1"), s.cabeceras["X-Cotizapp-Firma"])).toBe(false);
    // Ya entregada: no se vuelve a tomar.
    expect(await entregarWebhook(deps)(id!)).toBeNull();
  });

  it("backoff exponencial con tope y fallida al llegar al maximo de intentos", async () => {
    expect([1, 2, 3, 4].map(backoffWebhook)).toEqual([60_000, 120_000, 240_000, 480_000]);
    expect(backoffWebhook(20)).toBe(6 * 60 * 60_000);

    const caida = { ok: false, codigoHttp: 503, error: "Respuesta HTTP 503" };
    const { deps, filas, avanzar } = montar({ respuestas: Array(MAX_INTENTOS_WEBHOOK).fill(caida) });
    const [id] = await encolarAvisoVenta(deps)(VENTA.ordenId);
    const r1 = await entregarWebhook(deps)(id!);
    expect(r1).toMatchObject({ estado: "pendiente", intentos: 1, codigoHttp: 503, error: "Respuesta HTTP 503" });
    expect(r1!.proximoIntentoEn!.getTime() - deps.ahora().getTime()).toBe(60_000);
    // Antes de que venza el proximo intento, no se toma.
    expect(await entregarWebhook(deps)(id!)).toBeNull();
    for (let i = 2; i <= MAX_INTENTOS_WEBHOOK; i++) {
      avanzar(backoffWebhook(i - 1));
      await entregarWebhook(deps)(id!);
    }
    expect(filas[0]).toMatchObject({ estado: "fallida", intentos: MAX_INTENTOS_WEBHOOK, proximoIntentoEn: null });
  });

  it("una entrega abandonada en 'enviando' se retoma despues del plazo", async () => {
    const { deps, filas, avanzar } = montar();
    const [id] = await encolarAvisoVenta(deps)(VENTA.ordenId);
    await deps.webhookRepository.tomar(id!, deps.ahora(), ABANDONO_ENVIO_MS); // el proceso "muere" aca
    expect(await entregarWebhook(deps)(id!)).toBeNull();
    avanzar(ABANDONO_ENVIO_MS);
    expect(await entregarWebhook(deps)(id!)).toMatchObject({ estado: "entregada" });
    expect(filas[0]!.estado).toBe("entregada");
  });

  it("sin webhook activo al enviar queda fallida; el evento de prueba tiene un solo intento", async () => {
    const webhooks: WebhookConfigurado[] = [{ organizacionId: 2, url: "https://x.example.cl", secreto: "s", activo: true, actualizadoEn: new Date() }];
    const { deps, filas } = montar({ webhooks, respuestas: [{ ok: false, codigoHttp: null, error: "Sin respuesta en 10000 ms" }] });
    const id = await encolarEventoPrueba(deps)(2);
    expect(JSON.parse(filas[0]!.payload)).toMatchObject({ evento: "prueba" });
    expect(await entregarWebhook(deps)(id)).toMatchObject({ estado: "fallida", intentos: 1, error: "Sin respuesta en 10000 ms" });

    const [venta] = await encolarAvisoVenta(deps)(VENTA.ordenId);
    webhooks[0]!.activo = false;
    expect(await entregarWebhook(deps)(venta!)).toMatchObject({ estado: "fallida", error: "El proveedor no tiene un webhook activo" });
  });

  it("un emisor que lanza cuenta como fallo de envio, no rompe", async () => {
    const { deps } = montar();
    deps.emisor.enviar = async () => {
      throw new Error("boom");
    };
    const [id] = await encolarAvisoVenta(deps)(VENTA.ordenId);
    expect(await entregarWebhook(deps)(id!)).toMatchObject({ estado: "pendiente", error: "boom" });
  });
});

describe("job:webhooks (KAN-228)", () => {
  it("envia las pendientes vencidas y cuenta el resultado", async () => {
    const { deps, filas, avanzar } = montar({ respuestas: [{ ok: true, codigoHttp: 204, error: null }, { ok: false, codigoHttp: 500, error: "Respuesta HTTP 500" }] });
    await encolarAvisoVenta(deps)(VENTA.ordenId);
    expect(await procesarEntregasWebhook(deps)()).toEqual({ procesadas: 2, entregadas: 1, reprogramadas: 1, fallidas: 0, errores: 0 });
    // Nada vencido: no hace nada.
    expect((await procesarEntregasWebhook(deps)()).procesadas).toBe(0);
    avanzar(60_000);
    expect(await procesarEntregasWebhook(deps)()).toMatchObject({ procesadas: 1, entregadas: 1 });
    expect(filas.map((f) => f.estado)).toEqual(["entregada", "entregada"]);
  });
});

// ---------------------------------------------------------------------------
// KAN-237: outbox + cola "webhooks". Una cola falsa que guarda los jobs
// agendados (con su retraso e id unico) y un "worker" que los corre cuando el
// reloj llega a su hora, con el manejador real.

function conCola(o: Parameters<typeof montar>[0] = {}) {
  const m = montar(o);
  const jobs: Array<{ entregaId: number; retrasoMs: number; idUnico: string; corre: number }> = [];
  const vistos = new Set<string>();
  let caida = false;
  const cola = {
    modo: "redis",
    encolar: async (t: { datos: Record<string, unknown>; retrasoMs?: number; idUnico?: string }) => {
      if (caida) throw new Error("Redis no disponible");
      if (t.idUnico && vistos.has(t.idUnico)) return;
      if (t.idUnico) vistos.add(t.idUnico);
      jobs.push({ entregaId: Number(t.datos.entregaId), retrasoMs: t.retrasoMs ?? 0, idUnico: t.idUnico ?? "", corre: m.deps.ahora().getTime() + (t.retrasoMs ?? 0) });
    }
  } as unknown as ColaTrabajos;
  const deps = { ...m.deps, programar: programarEnCola(cola, m.deps.ahora) };
  const worker = manejadorEntregarWebhook(deps);
  /** Corre el proximo job agendado, avanzando el reloj hasta su hora. */
  const correrSiguiente = async () => {
    const j = jobs.shift();
    if (!j) return false;
    const falta = j.corre - deps.ahora().getTime();
    if (falta > 0) m.avanzar(falta);
    await worker({ entregaId: j.entregaId });
    return true;
  };
  return { ...m, deps, jobs, correrSiguiente, caer: (v: boolean) => (caida = v) };
}

describe("cola webhooks con Redis (KAN-237)", () => {
  it("al pagar se encola un job inmediato por entrega (id entrega+intento) y no se envia en el momento", async () => {
    const { deps, jobs, enviados } = conCola();
    const ids = await encolarAvisoVenta(deps)(VENTA.ordenId);
    await despacharEntregasWebhook(deps)(ids);
    expect(jobs.map((j) => [j.entregaId, j.retrasoMs, j.idUnico])).toEqual([[1, 0, "webhook-1-0"], [2, 0, "webhook-2-0"]]);
    expect(enviados).toHaveLength(0);
  });

  it("el worker envia firmado; si falla, agenda el siguiente intento con el mismo calendario (1, 2, 4... min) hasta fallida", async () => {
    const caida = { ok: false, codigoHttp: 503, error: "Respuesta HTTP 503" };
    const { deps, jobs, filas, enviados, correrSiguiente } = conCola({
      webhooks: [{ organizacionId: 2, url: "https://erp-andes.example.cl/cotizapp", secreto: "whsec_andes", activo: true, actualizadoEn: new Date() }],
      respuestas: Array(MAX_INTENTOS_WEBHOOK).fill(caida)
    });
    const [id] = await encolarAvisoVenta(deps)(VENTA.ordenId);
    await despacharEntregasWebhook(deps)([id!]);
    const retrasos: number[] = [];
    while (jobs.length) {
      retrasos.push(jobs[0]!.retrasoMs);
      await correrSiguiente();
    }
    expect(enviados).toHaveLength(MAX_INTENTOS_WEBHOOK);
    expect(firmaValida("whsec_andes", enviados[0]!.cuerpo, enviados[0]!.cabeceras["X-Cotizapp-Firma"])).toBe(true);
    expect(enviados.map((e) => e.cabeceras["X-Cotizapp-Intento"])).toEqual(Array.from({ length: MAX_INTENTOS_WEBHOOK }, (_, i) => String(i + 1)));
    // Primer job inmediato; despues, el backoff de KAN-228 mas el margen.
    expect(retrasos).toEqual([0, ...Array.from({ length: MAX_INTENTOS_WEBHOOK - 1 }, (_, i) => backoffWebhook(i + 1) + MARGEN_PROGRAMACION_MS)]);
    expect(filas[0]).toMatchObject({ estado: "fallida", intentos: MAX_INTENTOS_WEBHOOK });
  });

  it("si el receptor falla 2 veces y despues responde, queda entregada al tercer intento", async () => {
    const caida = { ok: false, codigoHttp: 500, error: "Respuesta HTTP 500" };
    const { deps, filas, correrSiguiente } = conCola({
      webhooks: [{ organizacionId: 2, url: "https://erp-andes.example.cl/cotizapp", secreto: "whsec_andes", activo: true, actualizadoEn: new Date() }],
      respuestas: [caida, caida]
    });
    const [id] = await encolarAvisoVenta(deps)(VENTA.ordenId);
    await despacharEntregasWebhook(deps)([id!]);
    while (await correrSiguiente());
    expect(filas[0]).toMatchObject({ estado: "entregada", intentos: 3 });
  });

  it("el barrido y el worker sobre la misma entrega vencida: se envia una sola vez", async () => {
    const { deps, jobs, enviados, filas } = conCola();
    const [id] = await encolarAvisoVenta(deps)(VENTA.ordenId);
    await despacharEntregasWebhook(deps)([id!]);
    const worker = manejadorEntregarWebhook(deps);
    const [, barrido] = await Promise.all([worker({ entregaId: jobs[0]!.entregaId }), procesarEntregasWebhook(deps)()]);
    expect(enviados.filter((e) => e.cabeceras["X-Cotizapp-Entrega"] === String(id))).toHaveLength(1);
    expect(filas[0]!.estado).toBe("entregada");
    // El barrido solo se llevo la otra entrega (proveedor 3).
    expect(barrido.procesadas).toBe(1);
    expect(enviados).toHaveLength(2);
  });

  it("un job que llega cuando la entrega ya no esta lista no envia nada; sin entregaId lanza", async () => {
    const { deps, enviados } = conCola();
    const [id] = await encolarAvisoVenta(deps)(VENTA.ordenId);
    await entregarWebhook(deps)(id!);
    await manejadorEntregarWebhook(deps)({ entregaId: id });
    expect(enviados).toHaveLength(1);
    await expect(manejadorEntregarWebhook(deps)({})).rejects.toThrow("falta entregaId");
  });

  it("con Redis el barrido solo toma huerfanas (vencidas hace mas de 5 min) y agenda su siguiente intento en la cola", async () => {
    const caida = { ok: false, codigoHttp: 502, error: "Respuesta HTTP 502" };
    const { deps, jobs, filas, avanzar, enviados } = conCola({ respuestas: [caida] });
    await encolarAvisoVenta(deps)(VENTA.ordenId); // sin despachar: como si Redis hubiera perdido los jobs
    avanzar(60_000);
    expect((await procesarEntregasWebhook(deps)({ soloHuerfanasMs: HUERFANA_TRAS_MS })).procesadas).toBe(0);
    avanzar(HUERFANA_TRAS_MS);
    expect(await procesarEntregasWebhook(deps)({ soloHuerfanasMs: HUERFANA_TRAS_MS })).toMatchObject({ procesadas: 2, entregadas: 1, reprogramadas: 1 });
    expect(enviados).toHaveLength(2);
    const pendiente = filas.find((f) => f.estado === "pendiente")!;
    expect(jobs).toEqual([expect.objectContaining({ entregaId: pendiente.id, idUnico: `webhook-${pendiente.id}-1`, retrasoMs: 60_000 + MARGEN_PROGRAMACION_MS })]);
  });

  it("Redis caido: el aviso se envia en el momento (como antes) y el intento que no se pudo agendar queda pendiente para el barrido", async () => {
    const caida = { ok: false, codigoHttp: 500, error: "Respuesta HTTP 500" };
    const { deps, filas, enviados, errores, caer, jobs } = conCola({ respuestas: [caida] });
    caer(true);
    const ids = await encolarAvisoVenta(deps)(VENTA.ordenId);
    await despacharEntregasWebhook(deps)(ids);
    await new Promise((r) => setTimeout(r, 0));
    expect(enviados).toHaveLength(2);
    expect(jobs).toHaveLength(0);
    expect(filas.map((f) => f.estado).sort()).toEqual(["entregada", "pendiente"]);
    expect(errores.some((e) => e.includes("se envia en el momento"))).toBe(true);
    expect(errores.some((e) => e.includes("lo recoge job:webhooks"))).toBe(true);
  });

  it("sin cola (sin REDIS_URL) todo como antes: envio en el momento y el barrido toma todas las vencidas", async () => {
    const { deps, enviados, avanzar } = montar({ respuestas: [{ ok: false, codigoHttp: 500, error: "x" }] });
    const ids = await encolarAvisoVenta(deps)(VENTA.ordenId);
    await despacharEntregasWebhook(deps)(ids);
    await new Promise((r) => setTimeout(r, 0));
    expect(enviados).toHaveLength(2);
    avanzar(60_000);
    expect((await procesarEntregasWebhook(deps)()).procesadas).toBe(1);
  });
});
