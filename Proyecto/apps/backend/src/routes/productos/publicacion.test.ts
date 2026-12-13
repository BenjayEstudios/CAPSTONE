import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";

// POST /productos/publicacion (2026-12-12): guardias, validacion y cableado
// con el repositorio (DrizzleProductoRepository reemplazado por uno en memoria).
const SECRET = "secreto-solo-para-test";
let app: FastifyInstance;

const usuarios: Record<number, Record<string, string>> = {
  1: { crear_producto: "total" },
  4: { crear_producto: "ninguno", ver_todas_ordenes: "total" }
};
const fichas = [
  { id: 14, nombre: "Palta Hass", sku: "FRU-0001", categoriaId: 4, precioReferencia: 4990, topeSobreReferenciaPct: 30, imagenes: [], estado: "publicado" },
  { id: 15, nombre: "Tomate", sku: "VER-0001", categoriaId: 4, precioReferencia: 1490, topeSobreReferenciaPct: 30, imagenes: [], estado: "publicado" }
];
const auditorias: unknown[] = [];

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      const p = usuarios[id];
      return p ? { usuario: { id, estado: "activo" }, rol: { permisos: p }, organizacion: {} } : null;
    }
  },
  DrizzleCategoriaRepository: class {
    async listar() {
      return [{ id: 4, padreId: null, nombre: "Frutas y verduras", slug: "frutas-y-verduras", orden: 4, estado: "activa" }];
    }
  },
  DrizzleProductoRepository: class {
    async fichasPorIds(ids: number[]) {
      return fichas.filter((f) => ids.includes(f.id));
    }
    async fichasPorSeleccion(f: { estado: string; categoriaIds?: number[] }) {
      return fichas.filter((x) => x.estado === f.estado && (!f.categoriaIds || f.categoriaIds.includes(x.categoriaId)));
    }
    async cambiarEstado(ids: number[], _desde: string[], hacia: string, auditoria: (id: number) => unknown) {
      for (const f of fichas) if (ids.includes(f.id)) f.estado = hacia;
      auditorias.push(...ids.map(auditoria));
      return ids;
    }
  }
}));

const bearer = (sub: string) => ({ authorization: `Bearer ${jwt.sign({ sub, organizacionId: 1, rol: "x" }, SECRET)}` });

beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { productoRoutes } = await import("./index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.setErrorHandler(errorHandler);
  productoRoutes.forEach((r) => app.route(r));
});

describe("POST /productos/publicacion", () => {
  it("401 sin token y 403 sin crear_producto", async () => {
    expect((await app.inject({ method: "POST", url: "/productos/publicacion", payload: {} })).statusCode).toBe(401);
    const res = await app.inject({ method: "POST", url: "/productos/publicacion", payload: {}, headers: bearer("4") });
    expect(res.statusCode).toBe(403);
  });

  it("400 VALIDACION sin motivo o sin ids/seleccion", async () => {
    for (const payload of [{ accion: "despublicar", ids: [14] }, { accion: "despublicar", motivo: "Motivo" }, { accion: "borrar", motivo: "Motivo", ids: [14] }]) {
      const res = await app.inject({ method: "POST", url: "/productos/publicacion", payload, headers: bearer("1") });
      expect(res.statusCode, JSON.stringify(payload)).toBe(400);
      expect(res.json().error.code).toBe("VALIDACION");
    }
  });

  it("despublica la categoria completa con su motivo en la auditoria", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/productos/publicacion",
      payload: { accion: "despublicar", motivo: "No corresponde al rubro", seleccion: { categoriaId: 4 } },
      headers: bearer("1")
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ accion: "despublicar", solicitados: 2, cambiados: [14, 15], omitidos: [] });
    expect(fichas.every((f) => f.estado === "archivado")).toBe(true);
    expect(auditorias).toHaveLength(2);
    expect(auditorias[0]).toMatchObject({ usuarioId: 1, entidad: "producto", entidadId: 14, datosDespues: { motivo: "No corresponde al rubro", masivo: true } });
  });
});
