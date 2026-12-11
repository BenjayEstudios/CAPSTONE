import { createHash, createHmac, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { precioPorUnidad } from "@cotizapp/domain";
import type {
  CambioPrecioStock,
  ModeracionRepository,
  OfertaProveedorDto,
  OfertaRepository,
  RegistroAuditoria,
  TokenApiAutenticable,
  TokenApiDto,
  TokenApiRepository,
  UsuarioConContexto,
  UsuarioRepository,
  WebhookConfigurado,
  WebhookProveedorRepository
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import {
  actualizarOfertasIntegracion,
  autenticarTokenApi,
  configurarWebhook,
  crearTokenApi,
  listarOfertasIntegracion,
  listarTokensApi,
  regenerarSecretoWebhook,
  revocarTokenApi,
  type CredencialIntegracion,
  type CriptoIntegracion
} from "./integracion.use-cases.js";

// API para proveedores (KAN-228): tokens, autenticacion por token, webhook
// desde el panel y actualizacion en lote de ofertas.

const cripto: CriptoIntegracion = {
  aleatorio: (n) => randomBytes(n).toString("base64url"),
  sha256: (t) => createHash("sha256").update(t).digest("hex"),
  hmacSha256: (s, t) => createHmac("sha256", s).update(t).digest("hex")
};

const ORG = 2;
const OTRA_ORG = 3;
const EN_REVISION = 6;
const USUARIO = 4;
const usuarios: Record<number, { org: number; tipo: "proveedor" | "cliente" }> = { 4: { org: ORG, tipo: "proveedor" }, 8: { org: 5, tipo: "cliente" } };
const usuarioRepository = {
  buscarPorId: async (id: number) =>
    usuarios[id]
      ? ({ usuario: { id, estado: "activo" }, rol: {}, organizacion: { id: usuarios[id]!.org, tipo: usuarios[id]!.tipo, estado: "activa" } } as unknown as UsuarioConContexto)
      : null
} as unknown as UsuarioRepository;

async function rechazo(p: Promise<unknown>): Promise<ErrorAplicacion> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ErrorAplicacion) return e;
    throw e;
  }
  throw new Error("se esperaba un error");
}

function repoTokens() {
  const filas: Array<TokenApiDto & { organizacionId: number; tokenHash: string; creadoPorId: number }> = [];
  const auditoria: RegistroAuditoria[] = [];
  const usos: number[] = [];
  const orgs: Record<number, TokenApiAutenticable["organizacion"]> = {
    [ORG]: { tipo: "proveedor", estado: "activa" },
    [OTRA_ORG]: { tipo: "proveedor", estado: "suspendida" },
    [EN_REVISION]: { tipo: "proveedor", estado: "en_revision" }
  };
  const repo: TokenApiRepository = {
    crear: async (t, a) => {
      const id = filas.length + 1;
      filas.push({ id, nombre: t.nombre, prefijo: t.prefijo, creadoEn: new Date(), creadoPor: "Ventas", ultimoUsoEn: null, revocadoEn: null, estado: "activo", organizacionId: t.organizacionId, tokenHash: t.tokenHash, creadoPorId: t.creadoPor });
      auditoria.push({ ...a, entidadId: id });
      const { organizacionId: _o, tokenHash: _h, creadoPorId: _c, ...dto } = filas[id - 1]!;
      return dto;
    },
    listar: async (org) => filas.filter((f) => f.organizacionId === org).map(({ organizacionId: _o, tokenHash: _h, creadoPorId: _c, ...dto }) => dto),
    contarActivos: async (org) => filas.filter((f) => f.organizacionId === org && !f.revocadoEn).length,
    revocar: async (org, id, _por, a) => {
      const f = filas.find((x) => x.id === id && x.organizacionId === org && !x.revocadoEn);
      if (!f) return false;
      f.revocadoEn = new Date();
      f.estado = "revocado";
      auditoria.push(a);
      return true;
    },
    buscarPorHash: async (h) => {
      const f = filas.find((x) => x.tokenHash === h);
      return f
        ? { id: f.id, organizacionId: f.organizacionId, nombre: f.nombre, prefijo: f.prefijo, creadoPor: f.creadoPorId, revocadoEn: f.revocadoEn, organizacion: orgs[f.organizacionId]! }
        : null;
    },
    marcarUso: async (id) => void usos.push(id)
  };
  return { repo, filas, auditoria, usos };
}

describe("tokens de API (KAN-228)", () => {
  it("crear devuelve el token completo una vez y guarda solo su hash y prefijo", async () => {
    const { repo, filas, auditoria } = repoTokens();
    const r = await crearTokenApi({ tokenApiRepository: repo, usuarioRepository, cripto })(USUARIO, { nombre: " ERP Bsale " });
    expect(r.token).toMatch(/^ctz_[A-Za-z0-9_-]{43}$/);
    expect(r.prefijo).toBe(r.token.slice(0, 12));
    expect(r).toMatchObject({ nombre: "ERP Bsale", estado: "activo" });
    expect(filas[0]!.tokenHash).toBe(createHash("sha256").update(r.token).digest("hex"));
    expect(JSON.stringify(filas)).not.toContain(r.token);
    // La auditoria no lleva el token ni su hash.
    expect(auditoria[0]).toMatchObject({ entidad: "proveedor_api_token", accion: "crear", usuarioId: USUARIO });
    expect(JSON.stringify(auditoria)).not.toContain(r.token.slice(12));
    expect(JSON.stringify(auditoria)).not.toContain(filas[0]!.tokenHash);
  });

  it("listar no trae el secreto; tope de tokens activos; un comprador no puede", async () => {
    const { repo } = repoTokens();
    const crear = crearTokenApi({ tokenApiRepository: repo, usuarioRepository, cripto });
    for (let i = 0; i < 10; i++) await crear(USUARIO, { nombre: `t${i}` });
    expect((await rechazo(crear(USUARIO, { nombre: "once" }))).code).toBe("LIMITE_TOKENS");
    const { items } = await listarTokensApi({ tokenApiRepository: repo, usuarioRepository })(USUARIO);
    expect(items).toHaveLength(10);
    expect(Object.keys(items[0]!)).not.toContain("token");
    expect((await rechazo(crear(8, { nombre: "x" }))).statusCode).toBe(403);
    expect((await rechazo(crear(USUARIO, { nombre: "" }))).code).toBe("VALIDACION");
  });

  it("revocar: el token deja de autenticar; revocar de nuevo o uno ajeno es 404", async () => {
    const { repo, auditoria } = repoTokens();
    const { token, id } = await crearTokenApi({ tokenApiRepository: repo, usuarioRepository, cripto })(USUARIO, { nombre: "ERP" });
    const autenticar = autenticarTokenApi({ tokenApiRepository: repo, cripto });
    expect((await autenticar(token)).organizacionId).toBe(ORG);
    await revocarTokenApi({ tokenApiRepository: repo, usuarioRepository })(USUARIO, { id: String(id) });
    expect(auditoria.at(-1)).toMatchObject({ entidad: "proveedor_api_token", entidadId: id, accion: "eliminar" });
    const e = await rechazo(autenticar(token));
    expect([e.statusCode, e.code]).toEqual([401, "TOKEN_REVOCADO"]);
    expect((await rechazo(revocarTokenApi({ tokenApiRepository: repo, usuarioRepository })(USUARIO, { id: String(id) }))).statusCode).toBe(404);
  });
});

describe("autenticacion por token (KAN-228)", () => {
  it("formato invalido o desconocido 401 sin buscar; suspendido 403; marca el uso", async () => {
    const { repo, filas, usos } = repoTokens();
    const autenticar = autenticarTokenApi({ tokenApiRepository: repo, cripto });
    for (const t of [undefined, "", "Bearer x", "ctz_corto", "xyz_" + "a".repeat(43)]) {
      expect((await rechazo(autenticar(t))).code).toBe("TOKEN_INVALIDO");
    }
    expect((await rechazo(autenticar("ctz_" + "a".repeat(43)))).statusCode).toBe(401);

    const { token } = await crearTokenApi({ tokenApiRepository: repo, usuarioRepository, cripto })(USUARIO, { nombre: "ERP" });
    const c = await autenticar(token);
    expect(c).toMatchObject({ tokenId: 1, organizacionId: ORG, organizacionEstado: "activa", usuarioId: USUARIO, prefijo: token.slice(0, 12) });
    expect(usos).toEqual([1]);

    filas[0]!.organizacionId = OTRA_ORG; // proveedor suspendido
    const e = await rechazo(autenticar(token));
    expect([e.statusCode, e.code]).toEqual([403, "PROVEEDOR_SUSPENDIDO"]);

    filas[0]!.organizacionId = EN_REVISION; // KAN-259: en revision tampoco usa la API
    const r = await rechazo(autenticar(token));
    expect([r.statusCode, r.code]).toEqual([403, "PROVEEDOR_EN_REVISION"]);
  });
});

describe("webhook desde el panel (KAN-228)", () => {
  function repoWebhook() {
    let w: WebhookConfigurado | null = null;
    const auditoria: RegistroAuditoria[] = [];
    const repo = {
      obtener: async () => w,
      guardar: async (org: number, d: { url: string; secreto: string; activo: boolean }, _u: number, a: RegistroAuditoria) => {
        w = { organizacionId: org, ...d, actualizadoEn: new Date() };
        auditoria.push(a);
        return w;
      }
    } as unknown as WebhookProveedorRepository;
    return { repo, auditoria };
  }

  it("solo https; el secreto se genera una vez, se conserva al editar y se regenera aparte", async () => {
    const { repo, auditoria } = repoWebhook();
    const deps = { webhookRepository: repo, usuarioRepository, cripto };
    expect((await rechazo(configurarWebhook(deps)(USUARIO, { url: "http://erp.example.cl/hook" }))).code).toBe("WEBHOOK_SOLO_HTTPS");
    expect((await rechazo(configurarWebhook(deps)(USUARIO, { url: "no-es-url" }))).code).toBe("VALIDACION");
    const { webhook } = await configurarWebhook(deps)(USUARIO, { url: "https://erp.example.cl/hook" });
    expect(webhook.secreto).toMatch(/^whsec_[A-Za-z0-9_-]{43}$/);
    expect(webhook).not.toHaveProperty("organizacionId");
    const editado = await configurarWebhook(deps)(USUARIO, { url: "https://erp.example.cl/otro", activo: false });
    expect(editado.webhook).toMatchObject({ secreto: webhook.secreto, activo: false });
    const nuevo = await regenerarSecretoWebhook(deps)(USUARIO);
    expect(nuevo.webhook.secreto).not.toBe(webhook.secreto);
    // La auditoria nunca guarda el secreto.
    expect(auditoria.map((a) => a.accion)).toEqual(["crear", "editar", "editar"]);
    expect(JSON.stringify(auditoria)).not.toContain("whsec_");
    // En desarrollo (WEBHOOK_PERMITIR_RED_LOCAL) se acepta http para un receptor local.
    await configurarWebhook({ ...deps, permitirHttp: true })(USUARIO, { url: "http://127.0.0.1:9999/hook" });
  });

  it("regenerar sin webhook es 404", async () => {
    const { repo } = repoWebhook();
    expect((await rechazo(regenerarSecretoWebhook({ webhookRepository: repo, usuarioRepository, cripto })(USUARIO))).code).toBe("WEBHOOK_NO_CONFIGURADO");
  });
});

describe("API de integracion: ofertas (KAN-228)", () => {
  const PRODUCTOS: Record<number, { sku: string; ean: string | null; ref: number | null }> = {
    10: { sku: "LAC-001", ean: "7801234567890", ref: 1000 },
    11: { sku: "ACE-001", ean: null, ref: null }
  };
  function montar(estadoOrg: "activa" | "en_revision" = "activa") {
    const ofertas = new Map<number, OfertaProveedorDto>();
    const nueva = (id: number, productoId: number, proveedorId: number, estado: OfertaProveedorDto["estado"] = "publicada"): OfertaProveedorDto => ({
      id, productoId, proveedorId, precioUnitario: 12000, precioPorUnidad: precioPorUnidad(12000, 12), unidadesPorCaja: 12, cajasDisponibles: 20, cajasIniciales: 20,
      minimoCompra: null, plazoHoras: 24, modalidadEntrega: "ambos", notasCliente: null, estado, actualizadaEn: new Date(),
      producto: { id: productoId, sku: PRODUCTOS[productoId]!.sku, ean: PRODUCTOS[productoId]!.ean, nombre: `P${productoId}`, formato: "Caja", unidad: "unidad", contenido: null, precioReferencia: PRODUCTOS[productoId]!.ref, topeSobreReferenciaPct: 30 }
    });
    ofertas.set(1, nueva(1, 10, ORG));
    ofertas.set(2, nueva(2, 11, ORG, "pausada"));
    ofertas.set(3, nueva(3, 10, OTRA_ORG)); // de otro proveedor, mismo producto
    const historial: Array<CambioPrecioStock & { ofertaId: number }> = [];
    const auditoria: RegistroAuditoria[] = [];
    const ofertaRepository = {
      listarDeProveedor: async (pid: number) => {
        const items = [...ofertas.values()].filter((o) => o.proveedorId === pid);
        return { items, total: items.length };
      },
      buscarPorId: async (id: number) => ofertas.get(id) ?? null,
      buscarDeProveedorPorCodigo: async (pid: number, c: { sku: string } | { ean: string }) =>
        [...ofertas.values()].find((o) => o.proveedorId === pid && ("sku" in c ? o.producto.sku === c.sku : o.producto.ean === c.ean)) ?? null,
      productoParaOfertar: async (id: number) => ({ id, nombre: `P${id}`, estado: "publicado", precioReferencia: PRODUCTOS[id]!.ref, topeSobreReferenciaPct: PRODUCTOS[id]!.ref ? 30 : null }),
      actualizar: async (id: number, c: Partial<OfertaProveedorDto>, h: CambioPrecioStock | null, a?: RegistroAuditoria) => {
        ofertas.set(id, { ...ofertas.get(id)!, ...c });
        if (h) historial.push({ ofertaId: id, ...h });
        if (a) auditoria.push(a);
        return ofertas.get(id)!;
      }
    } as unknown as OfertaRepository;
    const moderacionRepository = {} as ModeracionRepository;
    const cred: CredencialIntegracion = { tokenId: 7, prefijo: "ctz_Ab12Cd34", nombre: "ERP", organizacionId: ORG, organizacionEstado: estadoOrg, usuarioId: USUARIO };
    const deps = { ofertaRepository, usuarioRepository, moderacionRepository };
    return { deps, cred, ofertas, historial, auditoria };
  }

  it("listar: solo las ofertas de la organizacion del token, con sku y ean", async () => {
    const { deps, cred } = montar();
    const r = await listarOfertasIntegracion(deps)(cred, {});
    expect(r.items.map((o) => o.ofertaId)).toEqual([1, 2]);
    expect(r.items[0]).toMatchObject({ sku: "LAC-001", ean: "7801234567890", precioPorCaja: 12000, cajasDisponibles: 20, estado: "publicada" });
    expect(r).toMatchObject({ pagina: 1, tamano: 50 });
  });

  it("actualiza por id, sku y ean, con historial y auditoria; cada fallo es independiente", async () => {
    const { deps, cred, ofertas, historial, auditoria } = montar();
    const r = await actualizarOfertasIntegracion(deps)(cred, {
      ofertas: [
        { ofertaId: 1, cajasDisponibles: 8 },
        { sku: "ACE-001", estado: "publicada", precioPorCaja: 15000, motivo: "Lista de diciembre" },
        { ean: "7801234567890", cajasDisponibles: null },
        { ofertaId: 3, cajasDisponibles: 1 }, // ajena
        { sku: "NO-EXISTE", cajasDisponibles: 1 },
        { ofertaId: 1, sku: "LAC-001", cajasDisponibles: 1 }, // dos identificadores
        { ofertaId: 1 }, // sin cambios
        { ofertaId: 1, precioPorCaja: 999_999 } // sobre el tope: 1300 por unidad x 12 = 15.600 por caja
      ]
    });
    expect(r).toMatchObject({ actualizadas: 3, fallidas: 5 });
    expect(r.resultados.map((x) => (x.ok ? "ok" : x.error.code))).toEqual([
      "ok", "ok", "ok", "OFERTA_NO_ENCONTRADA", "OFERTA_NO_ENCONTRADA", "VALIDACION", "VALIDACION", "PRECIO_SOBRE_TOPE"
    ]);
    expect(ofertas.get(1)!.cajasDisponibles).toBeNull();
    expect(ofertas.get(2)).toMatchObject({ estado: "publicada", precioUnitario: 15000 });
    expect(ofertas.get(3)!.cajasDisponibles).toBe(20); // la del otro proveedor no se toca
    expect(historial.map((h) => [h.ofertaId, h.cajasNuevas, h.motivo, h.cambiadoPor])).toEqual([
      [1, 8, "Actualizacion por API (ctz_Ab12Cd34)", USUARIO],
      [2, 20, "Lista de diciembre (API ctz_Ab12Cd34)", USUARIO],
      [1, null, "Actualizacion por API (ctz_Ab12Cd34)", USUARIO]
    ]);
    expect(auditoria).toHaveLength(3);
    expect(auditoria[1]).toMatchObject({
      entidad: "oferta", entidadId: 2, accion: "editar", usuarioId: USUARIO,
      datosAntes: { estado: "pausada", precioUnitario: 12000 },
      datosDespues: { origen: "api_integracion", tokenId: 7, token: "ctz_Ab12Cd34", estado: "publicada", precioUnitario: 15000 }
    });
  });

  it("publicar exige proveedor activo, como en el panel; pausar se puede igual", async () => {
    const { deps, cred } = montar("en_revision");
    const r = await actualizarOfertasIntegracion(deps)(cred, { ofertas: [{ ofertaId: 2, estado: "publicada" }, { ofertaId: 1, estado: "pausada" }] });
    expect(r.resultados.map((x) => (x.ok ? "ok" : x.error.code))).toEqual(["PROVEEDOR_NO_ACTIVO", "ok"]);
  });

  it("lote vacio o de mas de 100 es 400", async () => {
    const { deps, cred } = montar();
    expect((await rechazo(actualizarOfertasIntegracion(deps)(cred, { ofertas: [] }))).code).toBe("VALIDACION");
    const muchos = Array.from({ length: 101 }, () => ({ ofertaId: 1, cajasDisponibles: 1 }));
    expect((await rechazo(actualizarOfertasIntegracion(deps)(cred, { ofertas: muchos }))).code).toBe("VALIDACION");
  });
});
