import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";

// "Mi perfil" (2026-12-12): GET/PATCH /cuenta/perfil y POST /cuenta/contrasena
// con repositorios en memoria.
const SECRET = "secreto-solo-para-test";
const CLAVE = "Cotizapp.2026";
// bcrypt (costo 4) de CLAVE; apps/backend no depende de bcryptjs.
const HASH_CLAVE = "$2b$04$4TPlaVbXbSd9fLZwpb0gPO1txXDd.Xpyd.kRDXaAh3jhRSRwgQyU2";

const estado = {
  hash: HASH_CLAVE,
  tipoOrg: "cliente" as "cliente" | "proveedor",
  estadoOrg: "activa",
  perfil: {
    usuario: { id: 1, nombre: "Ana", email: "compras@elfogon.test", rut: "11111111-1", telefono: null as string | null },
    organizacion: {
      id: 10, tipo: "cliente", estado: "activa", razonSocial: "El Fogon SpA", rut: "76086428-5",
      nombreFantasia: null as string | null, giro: null as string | null, telefono: null as string | null, emailContacto: null, editable: true
    },
    direccion: null as unknown,
    direcciones: [] as unknown[]
  },
  llamadas: [] as unknown[]
};

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      if (id !== 1) return null;
      return {
        usuario: { id: 1, organizacionId: 10, nombre: "Ana", email: "compras@elfogon.test", hashClave: estado.hash, estado: "activo" },
        rol: { codigo: estado.tipoOrg === "cliente" ? "comprador" : "proveedor", permisos: {} },
        organizacion: { id: 10, tipo: estado.tipoOrg, estado: estado.estadoOrg, nombre: "El Fogon" }
      };
    }
  },
  DrizzleComunaRepository: class {
    async listar() {
      return [{ id: 20, nombre: "Nunoa", regionCodigo: "13", regionNombre: "RM" }];
    }
  },
  DrizzleCuentaRepository: class {
    async perfil(id: number) {
      if (id !== 1) return null;
      const p = structuredClone(estado.perfil);
      p.organizacion.tipo = estado.tipoOrg;
      p.organizacion.editable = estado.tipoOrg === "cliente";
      return p;
    }
    async actualizarPerfil(_u: number, _o: number, cambios: { usuario?: object; organizacion?: { rut?: string } }, auditorias: unknown[]) {
      if (cambios.organizacion?.rut === "77777777-7") return { ok: false, conflicto: "rut" };
      estado.llamadas.push({ cambios, auditorias });
      Object.assign(estado.perfil.usuario, cambios.usuario ?? {});
      Object.assign(estado.perfil.organizacion, cambios.organizacion ?? {});
      return { ok: true };
    }
    async actualizarClave(_id: number, hash: string) {
      estado.hash = hash;
    }
  }
}));

let app: FastifyInstance;
const token = jwt.sign({ sub: "1", organizacionId: 10, rol: "comprador" }, SECRET);
const headers = { authorization: `Bearer ${token}` };

beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { cuentaRoutes } = await import("./index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.decorate("db", {} as never);
  app.setErrorHandler(errorHandler);
  cuentaRoutes.forEach((r) => app.route(r));
});

describe("GET /cuenta/perfil", () => {
  it("200 con el perfil del usuario del token; 401 sin token", async () => {
    const res = await app.inject({ method: "GET", url: "/cuenta/perfil", headers });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ usuario: { id: 1, email: "compras@elfogon.test" }, organizacion: { editable: true } });
    expect((await app.inject({ method: "GET", url: "/cuenta/perfil" })).statusCode).toBe(401);
  });

  it("proveedor en revision -> 403 PROVEEDOR_EN_REVISION (no esta en la lista blanca)", async () => {
    estado.tipoOrg = "proveedor";
    estado.estadoOrg = "en_revision";
    const res = await app.inject({ method: "GET", url: "/cuenta/perfil", headers });
    expect([res.statusCode, res.json().error.code]).toEqual([403, "PROVEEDOR_EN_REVISION"]);
    estado.tipoOrg = "cliente";
    estado.estadoOrg = "activa";
  });
});

describe("PATCH /cuenta/perfil", () => {
  it("200 con el perfil actualizado; RUT y telefono normalizados", async () => {
    const res = await app.inject({
      method: "PATCH", url: "/cuenta/perfil", headers,
      payload: { telefono: "+56912345678", empresa: { rut: "76.086.428-5", giro: "Restaurante" } }
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().usuario.telefono).toBe("+56 9 1234 5678");
    expect(res.json().organizacion.giro).toBe("Restaurante");
  });

  it("400 VALIDACION (RUT, telefono, body vacio, campo desconocido); 409 RUT_EN_USO", async () => {
    const patch = (payload: object) => app.inject({ method: "PATCH", url: "/cuenta/perfil", headers, payload });
    for (const payload of [{ empresa: { rut: "76.086.428-9" } }, { telefono: "123" }, {}, { email: "otro@x.cl" }]) {
      const r = await patch(payload);
      expect([r.statusCode, r.json().error.code], JSON.stringify(payload)).toEqual([400, "VALIDACION"]);
    }
    const r = await patch({ empresa: { rut: "77.777.777-7" } });
    expect([r.statusCode, r.json().error.code]).toEqual([409, "RUT_EN_USO"]);
  });

  it("proveedor activo: 403 ORGANIZACION_NO_EDITABLE al tocar la empresa", async () => {
    estado.tipoOrg = "proveedor";
    const r = await app.inject({ method: "PATCH", url: "/cuenta/perfil", headers, payload: { empresa: { giro: "X" } } });
    expect([r.statusCode, r.json().error.code]).toEqual([403, "ORGANIZACION_NO_EDITABLE"]);
    estado.tipoOrg = "cliente";
  });
});

describe("POST /cuenta/contrasena", () => {
  const post = (payload: object) => app.inject({ method: "POST", url: "/cuenta/contrasena", headers, payload });

  it("400 CLAVE_ACTUAL_INCORRECTA (no 401) y 400 VALIDACION si la nueva no cumple la politica", async () => {
    const mala = await post({ claveActual: "otra", claveNueva: "Nueva#Clave2026" });
    expect([mala.statusCode, mala.json().error.code]).toEqual([400, "CLAVE_ACTUAL_INCORRECTA"]);
    const debil = await post({ claveActual: CLAVE, claveNueva: "Clave1234" });
    expect([debil.statusCode, debil.json().error.code]).toEqual([400, "VALIDACION"]);
    expect(estado.hash).toBe(HASH_CLAVE);
  });

  it("200 { ok: true } con la actual correcta", async () => {
    const res = await post({ claveActual: CLAVE, claveNueva: "Nueva#Clave2026" });
    expect([res.statusCode, res.json()]).toEqual([200, { ok: true }]);
    expect(estado.hash).not.toBe(HASH_CLAVE);
  });

  it("rate limit por usuario: 429 pasado el limite", async () => {
    let ultimo = 0;
    for (let i = 0; i < 12; i++) ultimo = (await post({ claveActual: "x", claveNueva: "Nueva#Clave2026" })).statusCode;
    expect(ultimo).toBe(429);
  });
});
