import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import type { FiltrosOrdenesAdmin } from "@cotizapp/domain";

// GET /admin/ordenes (2026-12-12): guardias, validacion de filtros y que el
// rango de fechas llegue al repositorio como [desde, hasta + 1 dia).
const SECRET = "secreto-solo-para-test";
let app: FastifyInstance;

const u = (id: number, tipo: string, permisos: Record<string, string>) => ({
  usuario: { id, estado: "activo", organizacionId: id },
  rol: { permisos },
  organizacion: { id, tipo, estado: "activa" }
});
const usuarios: Record<number, unknown> = {
  1: u(1, "interna", { ver_todas_ordenes: "parcial" }),
  5: u(5, "cliente", { ver_ordenes_propias: "total" })
};
const recibidos: FiltrosOrdenesAdmin[] = [];

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      return usuarios[id] ?? null;
    }
  },
  DrizzleAdminOrdenesRepository: class {
    async listarOrdenes(f: FiltrosOrdenesAdmin) {
      recibidos.push(f);
      return {
        items: [{ id: 7, codigo: "CM-7", estado: "pagada", estadoPago: "pagado", medioPago: "tarjeta", total: 1000, envios: 2 }],
        total: 41
      };
    }
    async comunasConOrdenes() {
      return [{ id: 13101, nombre: "Ñuñoa", ordenes: 3 }];
    }
  }
}));

const auth = (sub: number) => ({ authorization: `Bearer ${jwt.sign({ sub: String(sub), organizacionId: sub, rol: "x" }, SECRET)}` });

beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { listOrdenesAdminRoute } = await import("./admin-list.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.setErrorHandler(errorHandler);
  app.route(listOrdenesAdminRoute);
});
beforeEach(() => {
  recibidos.length = 0;
});

describe("GET /admin/ordenes", () => {
  it("401 sin token y 403 para un comprador", async () => {
    expect((await app.inject({ method: "GET", url: "/admin/ordenes" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/admin/ordenes", headers: auth(5) })).statusCode).toBe(403);
  });

  it("pasa los filtros al repositorio y responde paginado con las comunas", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/admin/ordenes?estado=pagada&medioPago=tarjeta&comunaId=13101&desde=2026-11-01&hasta=2026-11-30&q=%20fog%C3%B3n%20&pagina=2&tamano=20",
      headers: auth(1)
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toMatchObject({ pagina: 2, tamano: 20, total: 41, totalPaginas: 3, comunas: [{ id: 13101, nombre: "Ñuñoa" }] });
    expect(body.items[0].codigo).toBe("CM-7");
    const f = recibidos[0]!;
    expect(f).toMatchObject({ estado: "pagada", medioPago: "tarjeta", comunaId: 13101, q: "fogón", pagina: 2, tamano: 20 });
    expect(f.desde?.toISOString()).toBe("2026-11-01T00:00:00.000Z");
    expect(f.hastaExclusivo?.toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });

  it("los filtros vacios (selects sin valor) se ignoran", async () => {
    const res = await app.inject({ method: "GET", url: "/admin/ordenes?estado=&medioPago=&comunaId=&desde=&hasta=&q=", headers: auth(1) });
    expect(res.statusCode).toBe(200);
    expect(recibidos[0]).toEqual({ pagina: 1, tamano: 20, desde: undefined, hastaExclusivo: undefined, estado: undefined, medioPago: undefined, comunaId: undefined, q: undefined });
  });

  it("400 con estado o medio de pago desconocido o rango invertido", async () => {
    for (const q of ["estado=perdida", "medioPago=cheque", "desde=2026-12-10&hasta=2026-12-01", "desde=2026-02-30"]) {
      const res = await app.inject({ method: "GET", url: `/admin/ordenes?${q}`, headers: auth(1) });
      expect(res.statusCode, q).toBe(400);
    }
    expect(recibidos).toHaveLength(0);
  });
});

describe("GET /admin/ordenes?problema=1 (2026-12-12)", () => {
  it("pide al repositorio las ordenes con problema (48 h, igual que el menu); sin el parametro no", async () => {
    await app.inject({ method: "GET", url: "/admin/ordenes?problema=1", headers: auth(1) });
    expect(recibidos[0]!.conProblema?.horasAtraso).toBe(48);
    await app.inject({ method: "GET", url: "/admin/ordenes?problema=", headers: auth(1) });
    expect(recibidos[1]!.conProblema).toBeUndefined();
    expect((await app.inject({ method: "GET", url: "/admin/ordenes?problema=quizas", headers: auth(1) })).statusCode).toBe(400);
  });
});
