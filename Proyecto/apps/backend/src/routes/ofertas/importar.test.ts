import Fastify from "fastify";
import multipart from "@fastify/multipart";
import ExcelJS from "exceljs";
import jwt from "jsonwebtoken";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";

// POST /ofertas/importar y GET /ofertas/importar/plantilla (KAN-227): guardias,
// lectura del .xlsx y cableado, con repositorios en memoria. Las reglas por
// fila estan en importar-ofertas.use-case.test.ts.
const SECRET = "secreto-solo-para-test";
const PERMISOS: Record<number, Record<string, string>> = { 4: { publicar_precio_stock: "total" }, 8: { ver_ordenes_propias: "total" } };

const catalogo = [
  { id: 1, sku: "ACE-0001", ean: "7801234567890", nombre: "Aceite", estado: "publicado", precioReferencia: null, topeSobreReferenciaPct: null },
  { id: 2, sku: "ARR-0001", ean: null, nombre: "Arroz", estado: "publicado", precioReferencia: null, topeSobreReferenciaPct: null }
];
const bd = {
  ofertas: new Map<number, Record<string, unknown>>(),
  creadas: [] as Array<Record<string, unknown>>,
  actualizadas: [] as Array<{ id: number; cambios: Record<string, unknown>; historial: unknown }>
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
    async buscarPorSku(sku: string) { return catalogo.find((p) => p.sku === sku) ?? null; }
    async buscarPorEan(ean: string) { return catalogo.find((p) => p.ean === ean) ?? null; }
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
  DrizzleModeracionRepository: class {}
}));

let app: FastifyInstance;
beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { ofertaRoutes } = await import("./index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.decorate("db", {} as never);
  app.setErrorHandler(errorHandler);
  await app.register(multipart, { limits: { fileSize: 1024 * 1024, files: 1 } });
  ofertaRoutes.forEach((r) => app.route(r));
});

beforeEach(() => {
  bd.ofertas.clear();
  bd.creadas.length = 0;
  bd.actualizadas.length = 0;
  // El proveedor 2 ya ofrece aceite: $12.990 la caja de 4, 40 cajas.
  bd.ofertas.set(50, {
    id: 50, productoId: 1, proveedorId: 2, precioUnitario: 12990, unidadesPorCaja: 4, cajasDisponibles: 40, minimoCompra: 1,
    plazoHoras: 24, modalidadEntrega: "ambos", notasCliente: null, estado: "publicada"
  });
});

const auth = (sub: number) => ({ authorization: `Bearer ${jwt.sign({ sub: String(sub), organizacionId: 2, rol: "x" }, SECRET)}` });

async function xlsx(filas: unknown[][], encabezados = ["sku", "ean", "precio_caja", "minimo_cajas", "cajas_disponibles", "estado"], hojaNombre = "Ofertas") {
  const wb = new ExcelJS.Workbook();
  const hoja = wb.addWorksheet(hojaNombre);
  hoja.addRow(encabezados);
  filas.forEach((f) => hoja.addRow(f));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function formulario(nombre: string, contenido: Buffer) {
  const limite = "----kan227";
  const cuerpo = Buffer.concat([
    Buffer.from(`--${limite}\r\nContent-Disposition: form-data; name="archivo"; filename="${nombre}"\r\nContent-Type: application/octet-stream\r\n\r\n`),
    contenido,
    Buffer.from(`\r\n--${limite}--\r\n`)
  ]);
  return { payload: cuerpo, headers: { "content-type": `multipart/form-data; boundary=${limite}` } };
}

const importar = (f: ReturnType<typeof formulario>, query = "", sub = 4) =>
  app.inject({ method: "POST", url: `/ofertas/importar${query}`, payload: f.payload, headers: { ...f.headers, ...auth(sub) } });

describe("POST /ofertas/importar (KAN-227)", () => {
  it("sin token 401; sin publicar_precio_stock 403", async () => {
    const f = formulario("o.xlsx", await xlsx([]));
    expect((await app.inject({ method: "POST", url: "/ofertas/importar", payload: f.payload, headers: f.headers })).statusCode).toBe(401);
    expect((await importar(f, "", 8)).statusCode).toBe(403);
    expect((await app.inject({ method: "GET", url: "/ofertas/importar/plantilla", headers: auth(8) })).statusCode).toBe(403);
  });

  it("por defecto simula: resultado fila a fila y no escribe nada", async () => {
    const archivo = await xlsx([
      ["ACE-0001", "", "$12.490", 2, 35, ""],
      ["", "7801234567890", 13000, "", "", ""],
      ["ARR-0001", "", 21990, 1, "", "publicada"],
      ["NO-EXISTE", "", 1000, "", "", ""]
    ]);
    const res = await importar(formulario("ofertas.xlsx", archivo));
    expect(res.statusCode).toBe(200);
    const r = res.json();
    expect(r).toMatchObject({ simulacion: true, totalFilas: 4, resumen: { creadas: 1, actualizadas: 1, sinCambios: 0, errores: 2 } });
    expect(r.filas[0]).toMatchObject({ fila: 2, sku: "ACE-0001", producto: "Aceite", accion: "actualizar", ofertaId: 50 });
    expect(r.filas[0].cambios).toEqual(["precio $12.990 -> $12.490", "minimo 1 -> 2 cajas", "cajas 40 -> 35"]);
    expect(r.filas[1]).toMatchObject({ fila: 3, ean: "7801234567890", accion: "error", error: { codigo: "PRODUCTO_REPETIDO_EN_ARCHIVO" } });
    expect(r.filas[2]).toMatchObject({ fila: 4, accion: "crear", estado: "publicada" });
    expect(r.filas[3]).toMatchObject({ fila: 5, accion: "error", error: { codigo: "PRODUCTO_NO_EXISTE" } });
    expect(bd.creadas).toHaveLength(0);
    expect(bd.actualizadas).toHaveLength(0);
  });

  it("?simular=false aplica: crea la nueva y actualiza la existente con su historial", async () => {
    const archivo = await xlsx([
      ["ACE-0001", "", 12490, "", 35, "pausada"],
      ["ARR-0001", "", 21990, 3, "", ""]
    ]);
    const r = (await importar(formulario("ofertas.xlsx", archivo), "?simular=false")).json();
    expect(r).toMatchObject({ simulacion: false, resumen: { creadas: 1, actualizadas: 1, errores: 0 } });
    expect(bd.actualizadas).toEqual([
      {
        id: 50,
        cambios: { precioUnitario: 12490, cajasDisponibles: 35, estado: "pausada" },
        historial: expect.objectContaining({ precioAnterior: 12990, precioNuevo: 12490, cajasAnteriores: 40, cajasNuevas: 35, motivo: "Importacion desde Excel", cambiadoPor: 4 })
      }
    ]);
    expect(bd.creadas).toEqual([
      expect.objectContaining({ productoId: 2, proveedorId: 2, precioUnitario: 21990, minimoCompra: 3, cajasDisponibles: null, estado: "publicada", modalidadEntrega: "ambos", plazoHoras: 24 })
    ]);
    expect(r.filas[1].ofertaId).toBe(71);
  });

  it("archivo que no es .xlsx o sin columna sku/ean: 400", async () => {
    expect((await importar(formulario("ofertas.csv", Buffer.from("sku,precio_caja\n")))).json().error.code).toBe("ARCHIVO_INVALIDO");
    expect((await importar(formulario("ofertas.xlsx", Buffer.from("no soy un zip")))).json().error.code).toBe("ARCHIVO_INVALIDO");
    const sinCodigo = await importar(formulario("o.xlsx", await xlsx([[1000, 2]], ["precio_caja", "minimo_cajas"])));
    expect(sinCodigo.statusCode).toBe(400);
    expect(sinCodigo.json().error.code).toBe("PLANTILLA_INVALIDA");
    const vacia = await importar(formulario("o.xlsx", await xlsx([])));
    expect(vacia.json().error.code).toBe("ARCHIVO_VACIO");
  });

  it("GET /ofertas/importar/plantilla: .xlsx con encabezados y una fila de ejemplo que se puede volver a subir", async () => {
    const res = await app.inject({ method: "GET", url: "/ofertas/importar/plantilla", headers: auth(4) });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("spreadsheetml");
    expect(res.headers["content-disposition"]).toContain("plantilla-ofertas.xlsx");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(res.rawPayload as unknown as ExcelJS.Buffer);
    const hoja = wb.getWorksheet("Ofertas")!;
    expect(hoja.getRow(1).values).toEqual([undefined, "sku", "ean", "precio_caja", "minimo_cajas", "cajas_disponibles", "unidades_por_caja", "estado"]);
    expect(hoja.getRow(2).getCell(1).value).toBe("EJEMPLO-001");
    expect(wb.getWorksheet("Instrucciones")).toBeDefined();
    // La plantilla tal cual se lee: la fila de ejemplo no existe en el catalogo y no escribe nada.
    const r = (await importar(formulario("plantilla-ofertas.xlsx", res.rawPayload))).json();
    expect(r.filas).toEqual([expect.objectContaining({ fila: 2, accion: "error", error: expect.objectContaining({ codigo: "PRODUCTO_NO_EXISTE" }) })]);
  });
});
