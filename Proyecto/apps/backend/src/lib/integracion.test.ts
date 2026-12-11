import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ColaTrabajos, TrabajoEnCola } from "@cotizapp/domain";

// avisarVentaPagada (KAN-228 + KAN-237): con una cola con Redis, cada entrega
// nueva del outbox se despacha como job "webhooks:entregar"; sin Redis, el
// primer envio sale en el momento, como siempre.

const enviados: string[] = [];
let filas: Array<{ id: number; estado: string; proximo: Date }> = [];

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleWebhookProveedorRepository: class {
    async datosVentaPagada() {
      return { ordenId: 1, folio: "CM-1", pagadaEn: new Date(), envios: [{ envioId: 1, proveedorId: 2, modalidad: "despacho", comuna: "X", region: null, plazoHoras: 24, costoDespacho: 0, subtotal: 10, lineas: [] }] };
    }
    async activosDe() {
      return [{ organizacionId: 2, url: "https://erp.example.cl/h", secreto: "s", activo: true, actualizadoEn: new Date() }];
    }
    async encolar() {
      filas.push({ id: filas.length + 1, estado: "pendiente", proximo: new Date(Date.now() - 1000) });
      return [filas.length];
    }
    async tomar(id: number) {
      const f = filas.find((x) => x.id === id);
      if (!f || f.estado !== "pendiente") return null;
      f.estado = "enviando";
      return { id, organizacionId: 2, evento: "venta.pagada", payload: "{}", intentos: 0, webhook: { url: "https://erp.example.cl/h", secreto: "s" } };
    }
    async registrarResultado(id: number, r: { estado: string }) {
      filas.find((x) => x.id === id)!.estado = r.estado;
    }
  }
}));

const emisor = { enviar: vi.fn(async (s: { url: string }) => (enviados.push(s.url), { ok: true, codigoHttp: 200, error: null })) };

beforeEach(() => {
  enviados.length = 0;
  filas = [];
  emisor.enviar.mockClear();
});

describe("avisarVentaPagada", () => {
  it("con Redis: encola un job inmediato por entrega y no envia en el momento", async () => {
    const { avisarVentaPagada } = await import("./integracion.js");
    const encolados: TrabajoEnCola[] = [];
    const cola = { modo: "redis", encolar: async (t: TrabajoEnCola) => void encolados.push(t) } as unknown as ColaTrabajos;
    await avisarVentaPagada({ db: {} as never, emisorWebhook: emisor, colaTrabajos: cola })(1);
    expect(encolados).toEqual([{ cola: "webhooks", nombre: "entregar", datos: { entregaId: 1 }, retrasoMs: 0, idUnico: "webhook-1-0" }]);
    expect(emisor.enviar).not.toHaveBeenCalled();
  });

  it("sin Redis (cola en memoria o sin cola): el primer envio sale en el momento, como antes", async () => {
    const { avisarVentaPagada } = await import("./integracion.js");
    const memoria = { modo: "memoria", encolar: vi.fn() } as unknown as ColaTrabajos;
    await avisarVentaPagada({ db: {} as never, emisorWebhook: emisor, colaTrabajos: memoria })(1);
    await vi.waitFor(() => expect(enviados).toEqual(["https://erp.example.cl/h"]));
    expect(memoria.encolar).not.toHaveBeenCalled();
    expect(filas[0]!.estado).toBe("entregada");
  });

  it("con Redis caido: encolar falla y el envio sale en el momento; el pago no se entera", async () => {
    const { avisarVentaPagada } = await import("./integracion.js");
    const caida = { modo: "redis", encolar: async () => Promise.reject(new Error("Redis no disponible")) } as unknown as ColaTrabajos;
    await expect(avisarVentaPagada({ db: {} as never, emisorWebhook: emisor, colaTrabajos: caida })(1)).resolves.toBeUndefined();
    await vi.waitFor(() => expect(enviados).toHaveLength(1));
  });
});
