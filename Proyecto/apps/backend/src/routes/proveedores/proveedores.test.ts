import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";

const SECRET = "secreto-solo-para-test";
let app: FastifyInstance;

const usuarios: Record<number, { estado: string; permisos: Record<string, string> }> = {
  1: { estado: "activo", permisos: { aprobar_proveedor: "total" } },
  2: { estado: "activo", permisos: { crear_producto: "total" } }
};
vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      const u = usuarios[id];
      return u ? { usuario: { id, estado: u.estado }, rol: { permisos: u.permisos }, organizacion: {} } : null;
    }
  },
  DrizzleProveedorRepository: class {
    // Solo la 6 es proveedor (en revision, con sus tres documentos aprobados).
    async buscarPorId(id: number) {
      return id === 6 ? { ...proveedor6 } : null;
    }
    async listar() {
      return { items: [], total: 0 };
    }
    async listarDocumentos() {
      return ["carpeta_tributaria", "resolucion_sanitaria", "vigencia"].map((tipo, i) => ({
        id: i + 1, proveedorId: 6, tipo, url: "u", venceEn: null, vigencia: "al_dia", revisionEstado: "aprobado",
        motivoRechazo: null, revisadoPor: null, revisadoEn: null
      }));
    }
    // KAN-259: el 3 es de otro proveedor; el 2 tiene una URL del seed (no del almacen).
    async buscarDocumento(id: number) {
      const urls: Record<number, [number, string]> = {
        1: [6, "http://localhost/uploads/proveedores/6/documentos/carpeta_tributaria-a.pdf"],
        2: [6, "https://storage.cotizapp.test/proveedores/6/resolucion_sanitaria.pdf"],
        3: [7, "http://localhost/uploads/proveedores/7/documentos/vigencia-b.pdf"]
      };
      const u = urls[id];
      return u ? { id, proveedorId: u[0], tipo: "carpeta_tributaria", url: u[1] } : null;
    }
    async cambiarEstado(id: number, estado: string) {
      return { ...proveedor6, id, estado };
    }
  },
  DrizzleModeracionRepository: class {
    async buscarAbierto(tipo: string, entidad: string, entidadId: number) {
      return casoAlta.estado === "abierto" && tipo === "alta_proveedor" && entidad === "organizacion" && entidadId === 6 ? { ...casoAlta } : null;
    }
    async buscarPorId(id: number) {
      return id === casoAlta.id ? { ...casoAlta } : null;
    }
    async cambiar(_id: number, cambio: { estado?: string }) {
      Object.assign(casoAlta, { estado: cambio.estado });
      return { ...casoAlta };
    }
  }
}));

const proveedor6 = { id: 6, tipo: "proveedor", razonSocial: "Prov 6", estado: "en_revision", comisionPct: null };
const casoAlta = { id: 40, tipo: "alta_proveedor", entidad: "organizacion", entidadId: 6, estado: "abierto", asignadoA: null };

const bearer = (sub: string) => ({
  authorization: `Bearer ${jwt.sign({ sub, organizacionId: 1, rol: "admin_general" }, SECRET)}`
});

beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { proveedorRoutes } = await import("./index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.setErrorHandler(errorHandler);
  app.decorate("almacenArchivos", {
    guardar: async () => ({ url: "", clave: "" }),
    eliminar: async () => {},
    leer: async () => PNG,
    claveDeUrl: (url: string) => url.split("/uploads/")[1] ?? null
  });
  proveedorRoutes.forEach((r) => app.route(r));
});
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

describe("rutas de proveedores", () => {
  it("sin token -> 401", async () => {
    expect((await app.inject({ method: "GET", url: "/proveedores" })).statusCode).toBe(401);
  });
  it("sin aprobar_proveedor -> 403", async () => {
    expect((await app.inject({ method: "GET", url: "/proveedores", headers: bearer("2") })).statusCode).toBe(403);
  });
  it("lista paginada con permiso -> 200", async () => {
    const res = await app.inject({ method: "GET", url: "/proveedores?pagina=1&tamano=5", headers: bearer("1") });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ items: [], total: 0, totalPaginas: 1, tamano: 5 });
  });
  it("organizacion que no es proveedor -> 404 PROVEEDOR_NO_ENCONTRADO", async () => {
    const res = await app.inject({ method: "POST", url: "/proveedores/5/aprobar", headers: bearer("1"), payload: {} });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe("PROVEEDOR_NO_ENCONTRADO");
  });
  it("aprobar un proveedor resuelve su caso alta_proveedor abierto (KAN-217)", async () => {
    const res = await app.inject({ method: "POST", url: "/proveedores/6/aprobar", headers: bearer("1"), payload: {} });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id: 6, estado: "activa" });
    expect(casoAlta.estado).toBe("resuelto");
  });
  it("motivo faltante al rechazar -> 400; id invalido -> 400 VALIDACION", async () => {
    const a = await app.inject({ method: "POST", url: "/proveedores/5/rechazar", headers: bearer("1"), payload: {} });
    expect(a.statusCode).toBe(400);
    const b = await app.inject({ method: "GET", url: "/proveedores/abc", headers: bearer("1") });
    expect(b.statusCode).toBe(400);
    expect(b.json().error.code).toBe("VALIDACION");
  });

  it("GET archivo de un documento (KAN-259): admin con aprobar_proveedor lo abre inline y sin cache", async () => {
    const r = await app.inject({ method: "GET", url: "/proveedores/6/documentos/1/archivo", headers: bearer("1") });
    expect(r.statusCode).toBe(200);
    expect(r.headers["content-type"]).toBe("image/png");
    expect(r.headers["content-disposition"]).toBe('inline; filename="carpeta-tributaria-1.png"');
    expect(r.headers["cache-control"]).toBe("no-store");
  });

  it("GET archivo: sin permiso 403, sin token 401, documento de otro proveedor o URL del seed 404", async () => {
    expect((await app.inject({ method: "GET", url: "/proveedores/6/documentos/1/archivo" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/proveedores/6/documentos/1/archivo", headers: bearer("2") })).statusCode).toBe(403);
    const ajeno = await app.inject({ method: "GET", url: "/proveedores/6/documentos/3/archivo", headers: bearer("1") });
    expect([ajeno.statusCode, ajeno.json().error.code]).toEqual([404, "DOCUMENTO_NO_ENCONTRADO"]);
    const seed = await app.inject({ method: "GET", url: "/proveedores/6/documentos/2/archivo", headers: bearer("1") });
    expect([seed.statusCode, seed.json().error.code]).toEqual([404, "ARCHIVO_NO_DISPONIBLE"]);
  });
});
