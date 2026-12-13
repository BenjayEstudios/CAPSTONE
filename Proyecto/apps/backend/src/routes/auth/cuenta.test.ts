import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";

// Rutas publicas de cuenta (KAN-144): login, registro y recuperacion de
// clave, con repositorios en memoria en lugar de MySQL.
const SECRET = "secreto-solo-para-test";
const CLAVE = "Cotizapp.2026";
// bcrypt (costo 4) de CLAVE; apps/backend no depende de bcryptjs.
const HASH_CLAVE = "$2b$04$4TPlaVbXbSd9fLZwpb0gPO1txXDd.Xpyd.kRDXaAh3jhRSRwgQyU2";
let app: FastifyInstance;
const enviados: Array<{ para: string; texto: string }> = [];
const auditorias: Array<{ datosDespues: unknown }> = [];

type Fila = {
  usuario: { id: number; organizacionId: number; nombre: string; email: string; hashClave: string; estado: string; mfaEstado: string };
  rol: { codigo: string; permisos: Record<string, string> };
  organizacion: { id: number; tipo: string; estado: string; nombre: string };
};
const filas: Fila[] = [];
const fila = (id: number, email: string, tipo: string, estadoOrg: string, rol: string): Fila => ({
  usuario: { id, organizacionId: id * 10, nombre: `U${id}`, email, hashClave: HASH_CLAVE, estado: "activo", mfaEstado: "inactivo" },
  rol: { codigo: rol, permisos: {} },
  organizacion: { id: id * 10, tipo, estado: estadoOrg, nombre: `Org ${id}` }
});

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorEmail(email: string) { return filas.find((f) => f.usuario.email === email) ?? null; }
    async buscarPorId(id: number) { return filas.find((f) => f.usuario.id === id) ?? null; }
    async registrarUltimoAcceso() {}
  },
  DrizzleCuentaRepository: class {
    async crear(c: { usuario: { email: string; hashClave: string }; organizacion: { tipo: string; estado: string }; rolCodigo: string }) {
      if (filas.some((f) => f.usuario.email === c.usuario.email)) return { ok: false, conflicto: "email" };
      const id = 100 + filas.length;
      const nueva = fila(id, c.usuario.email, c.organizacion.tipo, c.organizacion.estado, c.rolCodigo);
      nueva.usuario.hashClave = c.usuario.hashClave;
      filas.push(nueva);
      return { ok: true, usuarioId: id, organizacionId: id * 10 };
    }
    async actualizarClave(id: number, hash: string, auditoria?: { datosDespues: unknown }) {
      const f = filas.find((x) => x.usuario.id === id);
      if (f) f.usuario.hashClave = hash;
      if (auditoria) auditorias.push(auditoria);
    }
    async registrarAuditoria(a: { datosDespues: unknown }) {
      auditorias.push(a);
    }
  }
}));

beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  filas.push(fila(1, "compras@elfogon.test", "cliente", "activa", "comprador"));
  filas.push(fila(2, "contacto@laspalmas.test", "proveedor", "en_revision", "proveedor"));
  filas.push(fila(3, "ventas@suspendido.test", "proveedor", "suspendida", "proveedor"));
  const { authRoutes } = await import("./index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.decorate("db", {} as never);
  app.decorate("servicioCorreo", { enviar: async (c: { para: string; texto: string }) => void enviados.push(c) });
  app.decorate("adminSiteUrl", "http://panel");
  app.decorate("ecommerceUrl", "http://shop/");
  app.setErrorHandler(errorHandler);
  authRoutes.forEach((r) => app.route(r));
});

const post = (url: string, payload: unknown) => app.inject({ method: "POST", url, payload: payload as object });

describe("POST /auth/login", () => {
  it("200 con JWT verificable y organizacion en el usuario", async () => {
    const res = await post("/auth/login", { email: "compras@elfogon.test", clave: CLAVE });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(jwt.verify(body.token, SECRET)).toMatchObject({ sub: "1", organizacionId: 10, rol: "comprador" });
    expect(body.usuario.organizacion).toEqual({ id: 10, nombre: "Org 1", tipo: "cliente", estado: "activa" });
    expect(body.usuario.hashClave).toBeUndefined();
  });
  it("401 clave mala; proveedor en revision entra con estado en_revision (KAN-259); suspendido 403; 400 body vacio", async () => {
    expect((await post("/auth/login", { email: "compras@elfogon.test", clave: "x" })).json().error.code).toBe("CREDENCIALES_INVALIDAS");
    const r = await post("/auth/login", { email: "contacto@laspalmas.test", clave: CLAVE });
    expect(r.statusCode).toBe(200);
    expect(r.json().usuario.organizacion).toMatchObject({ tipo: "proveedor", estado: "en_revision" });
    const s = await post("/auth/login", { email: "ventas@suspendido.test", clave: CLAVE });
    expect([s.statusCode, s.json().error.code]).toEqual([403, "USUARIO_NO_ACTIVO"]);
    expect((await post("/auth/login", {})).statusCode).toBe(400);
  });
});

describe("registro", () => {
  it("comprador: 201 con sesion; repetido 409", async () => {
    const body = { nombre: "Ana", email: "ana@test.cl", clave: "Clave#Segura2026", rut: "11.111.111-1" };
    const res = await post("/auth/registro/comprador", body);
    expect(res.statusCode).toBe(201);
    expect(jwt.verify(res.json().token, SECRET)).toMatchObject({ rol: "comprador" });
    const dup = await post("/auth/registro/comprador", body);
    expect(dup.statusCode).toBe(409);
    expect(dup.json().error.code).toBe("EMAIL_EN_USO");
  });
  it("proveedor: 201 en revision sin token; ya puede ingresar con acceso restringido (KAN-259)", async () => {
    const res = await post("/auth/registro/proveedor", {
      nombre: "Pedro", email: "ventas@andes.cl", clave: "Clave#Segura2026",
      empresa: { razonSocial: "Los Andes Ltda", rut: "76086428-5" }
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ estado: "en_revision" });
    expect(res.json().token).toBeUndefined();
    const login = await post("/auth/login", { email: "ventas@andes.cl", clave: "Clave#Segura2026" });
    expect(login.statusCode).toBe(200);
    expect(login.json().usuario.organizacion.estado).toBe("en_revision");
  });
  it("clave que no cumple la politica (12, mayuscula, minuscula, numero, simbolo) -> 400 con el detalle", async () => {
    const res = await post("/auth/registro/comprador", { nombre: "A", email: "debil@t.cl", clave: "Clave1234", rut: "11.111.111-1" });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.message).toContain("al menos 12 caracteres");
    expect(res.json().error.message).toContain("símbolo");
  });
  it("telefono invalido -> 400; valido se acepta en cualquier formato chileno", async () => {
    const malo = await post("/auth/registro/comprador", { nombre: "A", email: "tel@t.cl", clave: "Clave#Segura2026", rut: "11.111.111-1", telefono: "123" });
    expect([malo.statusCode, malo.json().error.message]).toEqual([400, "telefono: Teléfono inválido: usa el formato +56 9 1234 5678"]);
    const ok = await post("/auth/registro/comprador", { nombre: "A", email: "tel@t.cl", clave: "Clave#Segura2026", rut: "11.111.111-1", telefono: "9 1234 5678" });
    expect(ok.statusCode).toBe(201);
  });
  it("RUT invalido -> 400 VALIDACION", async () => {
    const res = await post("/auth/registro/comprador", { nombre: "A", email: "a@t.cl", clave: "Clave#Segura2026", rut: "1-2" });
    expect(res.statusCode).toBe(400);
  });
});

describe("recuperacion de clave", () => {
  it("202 siempre; el enlace del correo permite fijar una clave nueva una sola vez", async () => {
    enviados.length = 0;
    expect((await post("/auth/recuperar", { email: "nadie@x.cl" })).statusCode).toBe(202);
    expect(enviados).toHaveLength(0);
    expect((await post("/auth/recuperar", { email: "compras@elfogon.test" })).statusCode).toBe(202);
    expect(enviados).toHaveLength(1);
    const url = /http:\/\/shop\/restablecer-clave\?token=(\S+)/.exec(enviados[0].texto);
    expect(url).not.toBeNull();
    const token = decodeURIComponent(url![1]);

    expect((await post("/auth/restablecer", { token, clave: "Nueva#Clave2026" })).statusCode).toBe(200);
    expect((await post("/auth/login", { email: "compras@elfogon.test", clave: "Nueva#Clave2026" })).statusCode).toBe(200);
    const otraVez = await post("/auth/restablecer", { token, clave: "Otra#Clave2026x" });
    expect(otraVez.statusCode).toBe(400);
    expect(otraVez.json().error.code).toBe("ENLACE_INVALIDO");
    expect(auditorias.map((a) => a.datosDespues)).toEqual([{ operacion: "solicitar_recuperacion_clave" }, { operacion: "restablecer_clave" }]);
  });

  it("clave nueva debil -> 400 VALIDACION", async () => {
    const res = await post("/auth/restablecer", { token: "x".repeat(20), clave: "corta" });
    expect([res.statusCode, res.json().error.code]).toEqual([400, "VALIDACION"]);
  });

  it("rate limit por correo: la 4a solicitud al mismo correo en 15 min -> 429 (aunque no exista)", async () => {
    const codigos: number[] = [];
    for (let i = 0; i < 4; i++) {
      const res = await app.inject({ method: "POST", url: "/auth/recuperar", payload: { email: "Limite@X.cl" }, remoteAddress: `10.0.0.${i + 1}` });
      codigos.push(res.statusCode);
    }
    expect(codigos).toEqual([202, 202, 202, 429]);
  });
});
