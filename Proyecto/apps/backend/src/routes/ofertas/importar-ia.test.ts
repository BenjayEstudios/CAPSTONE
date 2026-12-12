import Fastify from "fastify";
import multipart from "@fastify/multipart";
import jwt from "jsonwebtoken";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import type { ExtractorListaPrecios } from "@cotizapp/domain";

// POST /ofertas/importar-ia (KAN-236): guardias, 503 sin clave, lectura del
// multipart y del JSON, limite por usuario y cableado con el extractor falso
// real de @cotizapp/infrastructure. Repositorios en memoria. La asociacion y
// las reglas estan en importar-ofertas-ia.use-case.test.ts.
const SECRET = "secreto-solo-para-test";
const PERMISOS: Record<number, Record<string, string>> = {
  4: { publicar_precio_stock: "total" },
  8: { ver_ordenes_propias: "total" },
  10: { publicar_precio_stock: "total" },
  11: { publicar_precio_stock: "total" }
};

const catalogo = [
  { id: 1, sku: "ACE-0001", ean: null, nombre: "Aceite vegetal maravilla", marca: "Belmont", formato: "Bidón 5 L", estado: "publicado", precioReferencia: null, topeSobreReferenciaPct: null },
  { id: 3, sku: "ABA-1001", ean: "7800041000082", nombre: "Spaghetti N°5", marca: "Carozzi", formato: "Paquete 5 kg", estado: "publicado", precioReferencia: null, topeSobreReferenciaPct: null }
];
const bd = {
  ofertas: new Map<number, Record<string, unknown>>(),
  creadas: [] as Array<Record<string, unknown>>,
  actualizadas: [] as Array<{ id: number; cambios: Record<string, unknown>; historial: unknown }>,
  // Uso registrado para el BI del admin (2026-12-12); fallarUso simula que el registro falla.
  usos: [] as Array<Record<string, unknown>>,
  fallarUso: false
};

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      const permisos = PERMISOS[id];
      return permisos
        ? { usuario: { id, estado: "activo" }, rol: { codigo: "proveedor", permisos }, organizacion: { id: 2, tipo: "proveedor", estado: "activa" } }
        : null;
    }
  },
  DrizzleProductoRepository: class {
    async buscarPorId(id: number) { return catalogo.find((p) => p.id === id) ?? null; }
    async buscarPorSku(sku: string) { return catalogo.find((p) => p.sku === sku) ?? null; }
    async buscarPorEan(ean: string) { return catalogo.find((p) => p.ean === ean) ?? null; }
    async buscarCandidatos(texto: string) {
      const t = texto.toLowerCase();
      return catalogo.filter((p) => t.includes(p.nombre.split(" ")[0]!.toLowerCase()));
    }
  },
  DrizzleOfertaRepository: class {
    async buscarPorProductoYProveedor(productoId: number, proveedorId: number) {
      return [...bd.ofertas.values()].find((o) => o.productoId === productoId && o.proveedorId === proveedorId) ?? null;
    }
    async productoParaOfertar(id: number) { return catalogo.find((p) => p.id === id) ?? null; }
    async crear(n: Record<string, unknown>) {
      bd.creadas.push(n);
      return { id: 70 + bd.creadas.length, ...n };
    }
    async actualizar(id: number, cambios: Record<string, unknown>, historial: unknown) {
      bd.actualizadas.push({ id, cambios, historial });
      return { ...bd.ofertas.get(id), ...cambios };
    }
  },
  DrizzleModeracionRepository: class {},
  DrizzleUsoListaIARepository: class {
    async registrar(u: Record<string, unknown>) {
      if (bd.fallarUso) throw new Error("auditoria_log no disponible");
      bd.usos.push(u);
    }
  }
}));

async function montarApp(extractor: ExtractorListaPrecios | null) {
  const { ofertaRoutes } = await import("./index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  const app = Fastify();
  app.decorate("db", {} as never);
  app.decorate("extractorListaPrecios", extractor);
  app.setErrorHandler(errorHandler);
  await app.register(multipart, { limits: { fileSize: 1024 * 1024, files: 1, fields: 5 } });
  ofertaRoutes.forEach((r) => app.route(r));
  return app;
}

let app: FastifyInstance;
let sinClave: FastifyInstance;
let extractor: ExtractorListaPrecios & { llamadas: number };
beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  vi.stubEnv("IA_RATE_LIMIT_MAX", "5");
  const { ExtractorListaPreciosFalso } = await import("@cotizapp/infrastructure");
  extractor = new ExtractorListaPreciosFalso();
  app = await montarApp(extractor);
  sinClave = await montarApp(null);
});

beforeEach(() => {
  bd.ofertas.clear();
  bd.creadas.length = 0;
  bd.actualizadas.length = 0;
  // El proveedor 2 ya ofrece el aceite: $49.960 la caja de 4.
  bd.ofertas.set(50, {
    id: 50, productoId: 1, proveedorId: 2, precioUnitario: 49960, unidadesPorCaja: 4, cajasDisponibles: 40, minimoCompra: 1,
    plazoHoras: 24, modalidadEntrega: "ambos", notasCliente: null, estado: "publicada"
  });
});

const auth = (sub: number) => ({ authorization: `Bearer ${jwt.sign({ sub: String(sub), organizacionId: 2, rol: "x" }, SECRET)}` });

function formulario(partes: Array<{ nombre: string; valor: Buffer | string; archivo?: string }>) {
  const limite = "----kan236";
  const cuerpo = Buffer.concat(
    partes.flatMap((p) => [
      Buffer.from(
        `--${limite}\r\nContent-Disposition: form-data; name="${p.nombre}"${p.archivo ? `; filename="${p.archivo}"\r\nContent-Type: application/octet-stream` : ""}\r\n\r\n`
      ),
      Buffer.from(p.valor),
      Buffer.from("\r\n")
    ]).concat(Buffer.from(`--${limite}--\r\n`))
  );
  return { payload: cuerpo, headers: { "content-type": `multipart/form-data; boundary=${limite}` } };
}

const LISTA = `Producto | Marca | Formato | Precio caja | Unidades | Stock
Aceite vegetal maravilla | Belmont | Bidon 5 L | $48.960 | 4 | 35
Spaghetti N 5 | Carozzi | Paquete 5 kg | $33.960 | 4 | - | 7800041000082
Salsa de soya | Kikkoman | Bidon 1,9 L | $39.900 | 6 | -`;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

const enviar = (a: FastifyInstance, f: ReturnType<typeof formulario>, query = "", sub = 4) =>
  a.inject({ method: "POST", url: `/ofertas/importar-ia${query}`, payload: f.payload, headers: { ...f.headers, ...auth(sub) } });

describe("POST /ofertas/importar-ia (KAN-236)", () => {
  it("sin token 401; sin publicar_precio_stock 403 (no llega a la IA)", async () => {
    const f = formulario([{ nombre: "texto", valor: LISTA }]);
    expect((await app.inject({ method: "POST", url: "/ofertas/importar-ia", payload: f.payload, headers: f.headers })).statusCode).toBe(401);
    expect((await enviar(app, f, "", 8)).statusCode).toBe(403);
  });

  it("sin ANTHROPIC_API_KEY: 503 IA_NO_CONFIGURADA con un mensaje claro", async () => {
    const res = await enviar(sinClave, formulario([{ nombre: "archivo", valor: PNG, archivo: "lista.png" }]));
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ error: { code: "IA_NO_CONFIGURADA", message: "La carga con IA no esta configurada en este entorno" } });
  });

  it("texto pegado: simula por defecto, con lo extraido, el producto asociado y la confianza; no escribe", async () => {
    const res = await enviar(app, formulario([{ nombre: "texto", valor: LISTA }]));
    expect(res.statusCode).toBe(200);
    const r = res.json();
    expect(r).toMatchObject({ simulacion: true, totalFilas: 3, modelo: "falso", resumen: { creadas: 1, actualizadas: 1, noEncontradas: 1, errores: 0 } });
    expect(r.filas[0]).toMatchObject({
      fila: 1, accion: "actualizar", ofertaId: 50, productoAsociado: { id: 1, sku: "ACE-0001" }, asociacion: { via: "nombre", confianza: "alta" },
      extraida: { nombre: "Aceite vegetal maravilla", precioCaja: 48960 }, cambios: ["precio $49.960 -> $48.960", "cajas 40 -> 35"]
    });
    expect(r.filas[1]).toMatchObject({ fila: 2, accion: "crear", asociacion: { via: "ean" } });
    expect(r.filas[2]).toMatchObject({ fila: 3, accion: "no_encontrado", productoAsociado: null });
    expect(bd.creadas).toHaveLength(0);
    expect(bd.actualizadas).toHaveLength(0);
  });

  it("foto: el extractor falso devuelve la lista de ejemplo; un archivo que no es imagen, PDF ni texto es 400", async () => {
    const r = (await enviar(app, formulario([{ nombre: "archivo", valor: PNG, archivo: "lista.png" }]))).json();
    expect(r.totalFilas).toBe(6);
    const malo = await enviar(app, formulario([{ nombre: "archivo", valor: Buffer.from("MZ\0\0binario"), archivo: "lista.png" }]));
    expect(malo.statusCode).toBe(400);
    expect(malo.json().error.code).toBe("ARCHIVO_INVALIDO");
    const nada = await enviar(app, formulario([{ nombre: "otro", valor: "x" }]));
    expect(nada.json().error.code).toBe("ARCHIVO_REQUERIDO");
  });

  it("aplicar con JSON { filas }: solo las confirmadas, sin llamar a la IA y sin contar para el limite", async () => {
    const antes = extractor.llamadas;
    const filas = [{ fila: 2, productoId: 3, confianza: "alta", extraida: { nombre: "Spaghetti N 5", marca: "Carozzi", formato: null, precioCaja: 33960, unidadesPorCaja: 4, cajasDisponibles: null, sku: null, ean: "7800041000082", confianza: "alta", nota: null } }];
    for (let i = 0; i < 5; i++) {
      bd.creadas.length = 0;
      const res = await app.inject({ method: "POST", url: "/ofertas/importar-ia?simular=false", payload: { filas }, headers: auth(10) });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ simulacion: false, modelo: null, resumen: { creadas: 1 } });
    }
    expect(extractor.llamadas).toBe(antes);
    expect(bd.creadas).toEqual([expect.objectContaining({ productoId: 3, precioUnitario: 33960, unidadesPorCaja: 4, estado: "publicada" })]);
    // Cuerpo invalido: 400.
    const malo = await app.inject({ method: "POST", url: "/ofertas/importar-ia", payload: { filas: [{ fila: 1 }] }, headers: auth(10) });
    expect(malo.statusCode).toBe(400);
  });

  it("registra el uso para el BI (lectura y aplicacion); si el registro falla, la carga responde igual", async () => {
    bd.usos.length = 0;
    expect((await enviar(app, formulario([{ nombre: "texto", valor: LISTA }]), "", 11)).statusCode).toBe(200);
    expect(bd.usos.at(-1)).toMatchObject({ proveedorId: 2, leyoIA: true, simulacion: true, filas: 3, reconocidas: 2, noEncontradas: 1, modelo: "falso", tipoArchivo: "text/plain" });
    bd.fallarUso = true;
    try {
      const res = await enviar(app, formulario([{ nombre: "texto", valor: LISTA }]), "", 11);
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ simulacion: true, totalFilas: 3 });
    } finally {
      bd.fallarUso = false;
    }
  });

  it("limite por usuario: con IA_RATE_LIMIT_MAX=5 la sexta lectura con IA es 429", async () => {
    const f = () => formulario([{ nombre: "texto", valor: LISTA }]);
    const codigos = [];
    for (let i = 0; i < 6; i++) codigos.push((await enviar(app, f(), "", 10)).statusCode);
    expect(codigos).toEqual([200, 200, 200, 200, 200, 429]);
  });
});
