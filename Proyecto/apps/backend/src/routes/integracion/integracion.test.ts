import { createHash } from "node:crypto";
import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";

// Rutas de la API para proveedores (KAN-228): guardias (JWT del panel vs.
// token de API), 401/403, aislamiento entre organizaciones, token revocado y
// limite por token. Las reglas estan en integracion.use-cases.test.ts.
const SECRET = "secreto-solo-para-test";
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
const TOKEN_ANDES = "ctz_" + "A".repeat(43);
const TOKEN_VALLE = "ctz_" + "V".repeat(43);
const TOKEN_REVOCADO = "ctz_" + "R".repeat(43);
const TOKEN_SUSPENDIDO = "ctz_" + "S".repeat(43);
const TOKEN_LIMITE = "ctz_" + "L".repeat(43);

// usuario -> [organizacion, tipo, nivel de publicar_precio_stock]
const USUARIOS: Record<number, [number, string, string]> = { 4: [2, "proveedor", "total"], 5: [2, "proveedor", "parcial"], 8: [6, "cliente", "ninguno"], 9: [3, "proveedor", "total"] };
const tokens = new Map<string, { id: number; organizacionId: number; revocadoEn: Date | null; estado: string; creadoPor: number }>([
  [sha(TOKEN_ANDES), { id: 1, organizacionId: 2, revocadoEn: null, estado: "activa", creadoPor: 4 }],
  [sha(TOKEN_VALLE), { id: 2, organizacionId: 3, revocadoEn: null, estado: "activa", creadoPor: 9 }],
  [sha(TOKEN_REVOCADO), { id: 3, organizacionId: 2, revocadoEn: new Date(), estado: "activa", creadoPor: 4 }],
  [sha(TOKEN_SUSPENDIDO), { id: 4, organizacionId: 7, revocadoEn: null, estado: "suspendida", creadoPor: 4 }],
  [sha(TOKEN_LIMITE), { id: 5, organizacionId: 2, revocadoEn: null, estado: "activa", creadoPor: 4 }]
]);
const oferta = (id: number, proveedorId: number) => ({
  id, productoId: 10 + id, proveedorId, precioUnitario: 10000, precioPorUnidad: 10000, unidadesPorCaja: null, cajasDisponibles: 5, cajasIniciales: 5,
  minimoCompra: null, plazoHoras: 24, modalidadEntrega: "ambos", notasCliente: null, estado: "publicada", actualizadaEn: new Date(),
  producto: { id: 10 + id, sku: `SKU-${id}`, ean: null, nombre: `P${id}`, formato: null, unidad: "unidad", contenido: null, precioReferencia: null, topeSobreReferenciaPct: null }
});
const ofertas = new Map<number, ReturnType<typeof oferta>>([[1, oferta(1, 2)], [2, oferta(2, 2)], [3, oferta(3, 3)]]);
const tokensCreados: Array<{ organizacionId: number; nombre: string; tokenHash: string }> = [];
const webhooks = new Map<number, { organizacionId: number; url: string; secreto: string; activo: boolean; actualizadoEn: Date }>();

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      const u = USUARIOS[id];
      return u
        ? { usuario: { id, estado: "activo" }, rol: { codigo: u[1], permisos: { publicar_precio_stock: u[2] } }, organizacion: { id: u[0], tipo: u[1], estado: "activa" } }
        : null;
    }
  },
  DrizzleTokenApiRepository: class {
    async buscarPorHash(h: string) {
      const t = tokens.get(h);
      return t ? { ...t, nombre: "ERP", prefijo: "ctz_xxxxxxxx", organizacion: { tipo: "proveedor", estado: t.estado } } : null;
    }
    async marcarUso() {}
    async contarActivos() { return 0; }
    async crear(t: { organizacionId: number; nombre: string; prefijo: string; tokenHash: string }) {
      tokensCreados.push(t);
      return { id: 10 + tokensCreados.length, nombre: t.nombre, prefijo: t.prefijo, creadoEn: new Date(), creadoPor: "Ventas", ultimoUsoEn: null, revocadoEn: null, estado: "activo" };
    }
    async listar(org: number) {
      return tokensCreados.filter((t) => t.organizacionId === org).map((t, i) => ({ id: 11 + i, nombre: t.nombre, prefijo: "ctz_x", estado: "activo" }));
    }
    async revocar(org: number, id: number) { return org === 2 && id === 11; }
  },
  DrizzleOfertaRepository: class {
    async listarDeProveedor(pid: number) {
      const items = [...ofertas.values()].filter((o) => o.proveedorId === pid);
      return { items, total: items.length };
    }
    async buscarPorId(id: number) { return ofertas.get(id) ?? null; }
    async buscarDeProveedorPorCodigo(pid: number, c: { sku?: string }) {
      return [...ofertas.values()].find((o) => o.proveedorId === pid && o.producto.sku === c.sku) ?? null;
    }
    async productoParaOfertar(id: number) { return { id, nombre: "P", estado: "publicado", precioReferencia: null, topeSobreReferenciaPct: null }; }
    async actualizar(id: number, c: Record<string, unknown>) {
      ofertas.set(id, { ...ofertas.get(id)!, ...c });
      return ofertas.get(id);
    }
  },
  DrizzleModeracionRepository: class {},
  DrizzleWebhookProveedorRepository: class {
    async obtener(org: number) { return webhooks.get(org) ?? null; }
    async guardar(org: number, d: { url: string; secreto: string; activo: boolean }) {
      webhooks.set(org, { organizacionId: org, ...d, actualizadoEn: new Date() });
      return webhooks.get(org);
    }
    async encolar() { return [77]; }
    async tomar(id: number) {
      const w = webhooks.get(2)!;
      return { id, organizacionId: 2, evento: "prueba", payload: "{}", intentos: 0, webhook: { url: w.url, secreto: w.secreto } };
    }
    async registrarResultado() {}
    async ultimas() { return [{ id: 77, evento: "prueba", ordenId: null, estado: "entregada", intentos: 1 }]; }
  }
}));

let app: FastifyInstance;
const enviados: Array<{ url: string; cabeceras: Record<string, string> }> = [];
beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  vi.stubEnv("INTEGRACION_RATE_LIMIT_MAX", "3");
  const { integracionRoutes } = await import("./index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.decorate("db", {} as never);
  app.decorate("emisorWebhook", { enviar: async (s: { url: string; cabeceras: Record<string, string> }) => (enviados.push(s), { ok: true, codigoHttp: 200, error: null }) } as never);
  app.decorate("webhookPermitirRedLocal", false);
  app.setErrorHandler(errorHandler);
  integracionRoutes.forEach((r) => app.route(r));
});

const jwtDe = (sub: number) => ({ authorization: `Bearer ${jwt.sign({ sub: String(sub), organizacionId: USUARIOS[sub]?.[0] ?? 0, rol: "x" }, SECRET)}` });
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });

describe("API de integracion /integracion/v1 (token de API)", () => {
  it("sin token, con formato invalido, desconocido o con un JWT de sesion: 401", async () => {
    for (const headers of [{}, bearer("abc"), bearer("ctz_" + "Z".repeat(43)), jwtDe(4)]) {
      const r = await app.inject({ method: "GET", url: "/integracion/v1/ofertas", headers });
      expect(r.statusCode).toBe(401);
      expect(r.json().error.code).toBe("TOKEN_INVALIDO");
    }
  });

  it("revocado 401; proveedor suspendido 403", async () => {
    const r = await app.inject({ method: "GET", url: "/integracion/v1/yo", headers: bearer(TOKEN_REVOCADO) });
    expect([r.statusCode, r.json().error.code]).toEqual([401, "TOKEN_REVOCADO"]);
    const s = await app.inject({ method: "GET", url: "/integracion/v1/yo", headers: bearer(TOKEN_SUSPENDIDO) });
    expect([s.statusCode, s.json().error.code]).toEqual([403, "PROVEEDOR_SUSPENDIDO"]);
  });

  it("cada token ve y toca solo las ofertas de su organizacion", async () => {
    const yo = await app.inject({ method: "GET", url: "/integracion/v1/yo", headers: bearer(TOKEN_ANDES) });
    expect(yo.json()).toMatchObject({ organizacionId: 2, estado: "activa" });
    const andes = await app.inject({ method: "GET", url: "/integracion/v1/ofertas", headers: bearer(TOKEN_ANDES) });
    expect(andes.json().items.map((o: { ofertaId: number }) => o.ofertaId)).toEqual([1, 2]);
    const valle = await app.inject({ method: "GET", url: "/integracion/v1/ofertas", headers: bearer(TOKEN_VALLE) });
    expect(valle.json().items.map((o: { ofertaId: number }) => o.ofertaId)).toEqual([3]);

    const p = await app.inject({
      method: "PATCH", url: "/integracion/v1/ofertas", headers: bearer(TOKEN_VALLE),
      payload: { ofertas: [{ ofertaId: 1, cajasDisponibles: 0 }, { sku: "SKU-1", cajasDisponibles: 0 }, { ofertaId: 3, cajasDisponibles: 9, estado: "pausada" }] }
    });
    expect(p.statusCode).toBe(200);
    expect(p.json()).toMatchObject({ actualizadas: 1, fallidas: 2 });
    expect(p.json().resultados.map((r: { ok: boolean; error?: { code: string } }) => (r.ok ? "ok" : r.error!.code))).toEqual([
      "OFERTA_NO_ENCONTRADA", "OFERTA_NO_ENCONTRADA", "ok"
    ]);
    expect(ofertas.get(1)!.cajasDisponibles).toBe(5); // la de Los Andes no cambio
    expect(ofertas.get(3)).toMatchObject({ cajasDisponibles: 9, estado: "pausada" });
  });

  it("body invalido 400", async () => {
    const r = await app.inject({ method: "PATCH", url: "/integracion/v1/ofertas", headers: bearer(TOKEN_ANDES), payload: { ofertas: "x" } });
    expect([r.statusCode, r.json().error.code]).toEqual([400, "VALIDACION"]);
  });

  it("limite de solicitudes por token: 429 con Retry-After, sin afectar a otro token", async () => {
    const pedir = (t: string) => app.inject({ method: "GET", url: "/integracion/v1/yo", headers: bearer(t) });
    for (let i = 0; i < 3; i++) expect((await pedir(TOKEN_LIMITE)).statusCode).toBe(200);
    const r = await pedir(TOKEN_LIMITE);
    expect(r.statusCode).toBe(429);
    expect(r.headers["retry-after"]).toBeDefined();
    expect((await pedir(TOKEN_VALLE)).statusCode).toBe(200);
  });
});

describe("gestion desde el panel (JWT)", () => {
  it("sin sesion 401; comprador o proveedor con publicar_precio_stock parcial 403; un token de API no sirve", async () => {
    expect((await app.inject({ method: "GET", url: "/proveedor/integracion/tokens" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/proveedor/integracion/tokens", headers: jwtDe(8) })).statusCode).toBe(403);
    expect((await app.inject({ method: "POST", url: "/proveedor/integracion/tokens", headers: jwtDe(5), payload: { nombre: "x" } })).statusCode).toBe(403);
    expect((await app.inject({ method: "GET", url: "/proveedor/integracion/webhook", headers: bearer(TOKEN_ANDES) })).statusCode).toBe(401);
  });

  it("crear 201 (token una vez, no-store), listar y revocar 204; uno ajeno 404", async () => {
    const c = await app.inject({ method: "POST", url: "/proveedor/integracion/tokens", headers: jwtDe(4), payload: { nombre: "ERP Bsale" } });
    expect(c.statusCode).toBe(201);
    expect(c.headers["cache-control"]).toBe("no-store");
    expect(c.json().token).toMatch(/^ctz_[A-Za-z0-9_-]{43}$/);
    expect(tokensCreados[0]).toMatchObject({ organizacionId: 2, tokenHash: sha(c.json().token) });
    const l = await app.inject({ method: "GET", url: "/proveedor/integracion/tokens", headers: jwtDe(4) });
    expect(l.json().items).toHaveLength(1);
    expect(JSON.stringify(l.json())).not.toContain(c.json().token);
    expect((await app.inject({ method: "DELETE", url: "/proveedor/integracion/tokens/11", headers: jwtDe(4) })).statusCode).toBe(204);
    expect((await app.inject({ method: "DELETE", url: "/proveedor/integracion/tokens/11", headers: jwtDe(9) })).statusCode).toBe(404);
  });

  it("webhook: solo https, secreto generado, evento de prueba firmado", async () => {
    const http = await app.inject({ method: "PUT", url: "/proveedor/integracion/webhook", headers: jwtDe(4), payload: { url: "http://127.0.0.1/hook" } });
    expect([http.statusCode, http.json().error.code]).toEqual([400, "WEBHOOK_SOLO_HTTPS"]);
    expect((await app.inject({ method: "POST", url: "/proveedor/integracion/webhook/prueba", headers: jwtDe(9) })).json().error.code).toBe("WEBHOOK_NO_CONFIGURADO");
    const ok = await app.inject({ method: "PUT", url: "/proveedor/integracion/webhook", headers: jwtDe(4), payload: { url: "https://erp.example.cl/hook" } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().webhook.secreto).toMatch(/^whsec_/);
    const prueba = await app.inject({ method: "POST", url: "/proveedor/integracion/webhook/prueba", headers: jwtDe(4) });
    expect(prueba.statusCode).toBe(200);
    expect(prueba.json().entrega).toMatchObject({ id: 77, estado: "entregada" });
    expect(enviados[0]).toMatchObject({ url: "https://erp.example.cl/hook" });
    expect(enviados[0]!.cabeceras["X-Cotizapp-Firma"]).toMatch(/^sha256=[0-9a-f]{64}$/);
  });
});
