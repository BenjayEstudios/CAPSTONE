import Fastify, { type FastifyInstance, type RouteOptions } from "fastify";
import multipart from "@fastify/multipart";
import jwt from "jsonwebtoken";
import { beforeAll, describe, expect, it, vi } from "vitest";

// KAN-259: un proveedor "en_revision" entra con acceso restringido. Esta
// prueba recorre TODAS las rutas registradas (routes/index.ts) y exige:
// - toda ruta con requireAuth responde 403 PROVEEDOR_EN_REVISION, salvo la
//   lista blanca (documentos, perfil y /auth/me);
// - toda ruta sin requireAuth esta en la lista de publicas o con otra
//   autenticacion, para que una ruta nueva no se cuele sin clasificar.
// El usuario de prueba tiene TODOS los permisos en "total": si el bloqueo
// dependiera de la matriz de permisos y no del estado de la organizacion,
// la prueba fallaria.
const SECRET = "secreto-solo-para-test";
const ORG = 40;
let estadoOrg: "en_revision" | "activa" | "suspendida" = "en_revision";

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      if (id !== 77) return null;
      return {
        usuario: { id, organizacionId: ORG, nombre: "Nuevo", email: "nuevo@prov.test", estado: "activo" },
        rol: { codigo: "proveedor", permisos: new Proxy({}, { get: () => "total" }) },
        organizacion: { id: ORG, tipo: "proveedor", estado: estadoOrg, nombre: "Proveedor Nuevo" }
      };
    }
  },
  DrizzleProveedorRepository: class {
    async listarDocumentos() {
      return [];
    }
    async buscarDocumento() {
      return null;
    }
    async perfil() {
      return null;
    }
  },
  DrizzleComunaRepository: class {}
}));

// Lo que el proveedor en revision SI puede usar: lo que necesita el panel en
// revision para subir sus documentos y completar su perfil.
const LISTA_BLANCA = [
  "GET /auth/me",
  "GET /proveedor/documentos",
  "POST /proveedor/documentos",
  "GET /proveedor/documentos/:id/archivo",
  "GET /proveedor/perfil",
  "PATCH /proveedor/perfil"
];

// Rutas sin requireAuth: publicas o con su propia autenticacion. Si se
// agrega una ruta sin requireAuth, hay que clasificarla aca a conciencia.
const SIN_SESION_JWT = [
  "GET /health-check",
  "GET /categorias", // publica; ?incluirOcultas=true exige requireAuth + requirePermiso dentro del preHandler
  "POST /auth/login",
  "POST /auth/admin/login",
  "POST /auth/admin/mfa",
  "POST /auth/admin/mfa/enrolar",
  "POST /auth/admin/mfa/confirmar",
  "POST /auth/registro/comprador",
  "POST /auth/registro/proveedor",
  "POST /auth/recuperar",
  "POST /auth/restablecer"
];
const PREFIJOS_SIN_SESION_JWT = ["/catalogo", "/comunas", "/eventos", "/pagos/", "/integracion/v1/"];

const SUB = "77";
const auth = { authorization: `Bearer ${jwt.sign({ sub: SUB, organizacionId: ORG, rol: "proveedor" }, SECRET)}` };
let app: FastifyInstance;
let rutas: RouteOptions[];
let requireAuthFn: unknown;

const clave = (r: RouteOptions, m: string) => `${m} ${r.url}`;
const metodos = (r: RouteOptions) => (Array.isArray(r.method) ? r.method : [r.method]).filter((m) => m !== "HEAD");
const conSesion = (r: RouteOptions) => (Array.isArray(r.preHandler) ? r.preHandler : [r.preHandler]).includes(requireAuthFn as never);
const urlConcreta = (url: string) => url.replace(/:[A-Za-z]+/g, "1");

beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { routes } = await import("./index.js");
  const { requireAuth } = await import("../plugins/auth.js");
  const { errorHandler } = await import("../lib/error-handler.js");
  rutas = routes;
  requireAuthFn = requireAuth;
  app = Fastify();
  app.setErrorHandler(errorHandler);
  app.decorate("db", {} as never);
  app.decorate("almacenArchivos", {} as never);
  app.decorate("uploadsMaxBytes", 1024);
  await app.register(multipart, { limits: { fileSize: 1024, files: 1 } });
  routes.forEach((r) => app.route(r));
  await app.ready();
});

describe("proveedor en revision (KAN-259)", () => {
  it("toda ruta con sesion responde 403 PROVEEDOR_EN_REVISION, salvo la lista blanca", async () => {
    estadoOrg = "en_revision";
    const bloqueadas: string[] = [];
    const fallas: string[] = [];
    for (const r of rutas.filter(conSesion)) {
      for (const m of metodos(r)) {
        const k = clave(r, m);
        if (LISTA_BLANCA.includes(k)) continue;
        const res = await app.inject({ method: m as never, url: urlConcreta(r.url as string), headers: auth });
        if (res.statusCode === 403 && res.json().error?.code === "PROVEEDOR_EN_REVISION") bloqueadas.push(k);
        else fallas.push(`${k} -> ${res.statusCode} ${res.body.slice(0, 120)}`);
      }
    }
    expect(fallas).toEqual([]);
    // Las del pedido de KAN-259, por nombre, para que no dependan solo del recorrido.
    for (const k of [
      "POST /ofertas",
      "PATCH /ofertas/:id",
      "POST /ofertas/importar",
      "POST /ofertas/importar-ia",
      "GET /proveedor/ventas",
      "GET /proveedor/demanda",
      "GET /proveedor/cobertura",
      "POST /proveedor/cobertura/zonas",
      "GET /inventario",
      "GET /proveedor/clientes",
      "POST /proveedor/integracion/tokens",
      "PUT /proveedor/integracion/webhook",
      "GET /calificaciones/recibidas",
      "GET /alertas/proveedor",
      "GET /estadisticas/proveedor",
      "GET /liquidaciones/mias",
      "GET /despachos/cotizar"
    ]) {
      expect(bloqueadas, k).toContain(k);
    }
    expect(bloqueadas.length).toBeGreaterThan(80);
  });

  it("la lista blanca pasa el guard (ni 401 ni PROVEEDOR_EN_REVISION) y /auth/me expone el estado", async () => {
    estadoOrg = "en_revision";
    const rutasConSesion = rutas.filter(conSesion).flatMap((r) => metodos(r).map((m) => clave(r, m)));
    for (const k of LISTA_BLANCA) {
      expect(rutasConSesion, `${k} debe existir y llevar requireAuth`).toContain(k);
      const [m, url] = k.split(" ") as [string, string];
      const res = await app.inject({ method: m as never, url: urlConcreta(url), headers: auth });
      // El handler puede fallar por los datos falsos (404, 400...), pero el guard dejo pasar.
      const code = res.statusCode >= 400 ? res.json().error?.code : null;
      expect([401, "PROVEEDOR_EN_REVISION"], `${k} -> ${res.statusCode} ${res.body.slice(0, 120)}`).not.toContain(res.statusCode === 401 ? 401 : code);
    }
    const me = await app.inject({ method: "GET", url: "/auth/me", headers: auth });
    expect(me.json().organizacion).toEqual({ id: ORG, nombre: "Proveedor Nuevo", tipo: "proveedor", estado: "en_revision" });
  });

  it("suspendido: 403 PROVEEDOR_SUSPENDIDO incluso en la lista blanca", async () => {
    estadoOrg = "suspendida";
    for (const k of ["GET /proveedor/documentos", "GET /proveedor/perfil", "POST /ofertas"]) {
      const [m, url] = k.split(" ") as [string, string];
      const res = await app.inject({ method: m as never, url, headers: auth });
      expect([res.statusCode, res.json().error?.code], k).toEqual([403, "PROVEEDOR_SUSPENDIDO"]);
    }
    estadoOrg = "en_revision";
  });

  it("toda ruta sin requireAuth esta clasificada como publica o con otra autenticacion", () => {
    const sinClasificar = rutas
      .filter((r) => !conSesion(r))
      .flatMap((r) => metodos(r).map((m) => clave(r, m)))
      .filter((k) => !SIN_SESION_JWT.includes(k) && !PREFIJOS_SIN_SESION_JWT.some((p) => k.split(" ")[1]!.startsWith(p)));
    expect(sinClasificar).toEqual([]);
  });
});
