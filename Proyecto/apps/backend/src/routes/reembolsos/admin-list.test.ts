import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import type { FiltrosReembolsosAdmin } from "@cotizapp/domain";

// GET /reembolsos (2026-12-12): listado de reembolsos (notas de credito) del panel.
const SECRET = "secreto-solo-para-test";
let app: FastifyInstance;

const u = (id: number, tipo: string, permisos: Record<string, string>) => ({
  usuario: { id, estado: "activo", organizacionId: id },
  rol: { permisos },
  organizacion: { id, tipo, estado: "activa" }
});
const usuarios: Record<number, unknown> = {
  1: u(1, "interna", { emitir_reembolso: "parcial" }),
  2: u(2, "interna", { ver_todas_ordenes: "total" })
};
const recibidos: FiltrosReembolsosAdmin[] = [];

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      return usuarios[id] ?? null;
    }
  },
  DrizzleAdminOrdenesRepository: class {
    async listarReembolsos(f: FiltrosReembolsosAdmin) {
      recibidos.push(f);
      return {
        items: [{ notaCreditoId: 55, folio: 3, monto: 5000, tipo: "parcial", devolucion: "fallido", orden: { id: 10, codigo: "CM-10" } }],
        total: 1,
        resumen: { cantidad: 1, monto: 5000, porDevolverAMano: 1 }
      };
    }
  }
}));

const auth = (sub: number) => ({ authorization: `Bearer ${jwt.sign({ sub: String(sub), organizacionId: sub, rol: "x" }, SECRET)}` });

beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { listReembolsosAdminRoute } = await import("./index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.setErrorHandler(errorHandler);
  app.route(listReembolsosAdminRoute);
});
beforeEach(() => {
  recibidos.length = 0;
});

describe("GET /reembolsos", () => {
  it("401 sin token y 403 sin emitir_reembolso", async () => {
    expect((await app.inject({ method: "GET", url: "/reembolsos" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/reembolsos", headers: auth(2) })).statusCode).toBe(403);
  });

  it("con emitir_reembolso parcial lista, agrega el PDF y pasa los filtros", async () => {
    const res = await app.inject({ method: "GET", url: "/reembolsos?devolucion=fallido&tipo=parcial&desde=2026-12-01&hasta=2026-12-12&q=CM-10", headers: auth(1) });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.items[0]).toMatchObject({ notaCreditoId: 55, pdfUrl: "/documentos-tributarios/55/pdf" });
    expect(body).toMatchObject({ total: 1, totalPaginas: 1, resumen: { cantidad: 1, monto: 5000, porDevolverAMano: 1 } });
    expect(recibidos[0]).toMatchObject({ devolucion: "fallido", tipo: "parcial", q: "CM-10", pagina: 1, tamano: 20 });
    expect(recibidos[0]!.hastaExclusivo?.toISOString()).toBe("2026-12-13T00:00:00.000Z");
  });

  it("400 con un estado de devolucion desconocido", async () => {
    expect((await app.inject({ method: "GET", url: "/reembolsos?devolucion=pendiente", headers: auth(1) })).statusCode).toBe(400);
  });
});
