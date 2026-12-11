import { describe, expect, it } from "vitest";
import { ErrorExtractorLista, precioPorUnidad } from "@cotizapp/domain";
import type {
  ArchivoListaPrecios,
  CambioPrecioStock,
  ExtractorListaPrecios,
  FilaListaExtraida,
  ModeracionCaso,
  ModeracionRepository,
  NuevaOferta,
  OfertaProveedorDto,
  OfertaRepository,
  Producto,
  UsuarioConContexto,
  UsuarioRepository
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { menorConfianza, palabras, puntajeCandidato } from "./asociar-producto-lista.js";
import { importarOfertasIA, MOTIVO_IMPORTACION_IA, tipoDeArchivoLista, type DepsImportarOfertasIA } from "./importar-ofertas-ia.use-case.js";

// Carga de la lista de precios con IA (KAN-236), con un extractor falso y
// repositorios en memoria. Las reglas de las ofertas son las de KAN-227
// (importar-ofertas.use-case.test.ts): aca se comprueba que se aplican.
const USUARIO = 4;
const PROVEEDOR = 2;

const prod = (p: Partial<Producto> & Pick<Producto, "id" | "sku" | "nombre">): Producto =>
  ({ ean: null, marca: null, formato: null, estado: "publicado", precioReferencia: null, topeSobreReferenciaPct: null, ...p }) as Producto;

// Catalogo maestro. La crema tiene referencia $5.490 por unidad y tope 30 % (maximo $7.137 por unidad).
const catalogo: Producto[] = [
  prod({ id: 1, sku: "ACE-0001", nombre: "Aceite vegetal maravilla", marca: "Belmont", formato: "Bidón 5 L" }),
  prod({ id: 2, sku: "ACE-1002", nombre: "Aceite de maravilla", marca: "Natura", formato: "Botella 1 L" }),
  prod({ id: 3, sku: "ABA-1001", ean: "7800041000082", nombre: "Spaghetti N°5", marca: "Carozzi", formato: "Paquete 5 kg" }),
  prod({ id: 4, sku: "CRE-0001", nombre: "Crema para batir 35% MG", marca: "Soprole", formato: "Caja 1 L", precioReferencia: 5490, topeSobreReferenciaPct: 30 }),
  prod({ id: 5, sku: "LEC-0001", nombre: "Leche entera", marca: "Colún", formato: "Caja 1 L" }),
  prod({ id: 6, sku: "LEC-1001", nombre: "Leche descremada", marca: "Colún", formato: "Caja 1 L" }),
  prod({ id: 7, sku: "ABA-1002", nombre: "Salsa de tomate", marca: "Pomarola", formato: "Caja 1 kg" }),
  prod({ id: 8, sku: "BOR-0001", ean: "7800000000999", nombre: "Producto en borrador", estado: "borrador" })
];

const fila = (f: Partial<FilaListaExtraida> & Pick<FilaListaExtraida, "nombre" | "precioCaja">): FilaListaExtraida => ({
  marca: null, formato: null, unidadesPorCaja: null, cajasDisponibles: null, sku: null, ean: null, confianza: "alta", nota: null, ...f
});

class ExtractorEnMemoria implements ExtractorListaPrecios {
  llamadas: ArchivoListaPrecios[] = [];
  constructor(private readonly respuesta: FilaListaExtraida[] | ErrorExtractorLista) {}
  async extraer(archivo: ArchivoListaPrecios) {
    this.llamadas.push(archivo);
    if (this.respuesta instanceof ErrorExtractorLista) throw this.respuesta;
    return { filas: this.respuesta, modelo: "falso" };
  }
}

// Busqueda del catalogo en memoria: cualquier palabra del texto en el nombre o la marca (como el FULLTEXT de la BD).
const buscarCandidatos = async (texto: string, limite: number) => {
  const ps = [...palabras(texto)];
  return catalogo
    .filter((p) => p.estado === "publicado")
    .filter((p) => ps.some((w) => palabras(`${p.nombre} ${p.marca ?? ""}`).has(w)))
    .slice(0, limite);
};

function montar(extractor: ExtractorListaPrecios | null, o: { esProveedor?: boolean } = {}) {
  const ctx = {
    usuario: { id: USUARIO, estado: "activo" },
    rol: { codigo: "proveedor", permisos: {} },
    organizacion: { id: PROVEEDOR, tipo: o.esProveedor === false ? "cliente" : "proveedor", estado: "activa" }
  } as unknown as UsuarioConContexto;
  const ofertas = new Map<number, OfertaProveedorDto>();
  const historial: Array<CambioPrecioStock & { ofertaId: number }> = [];
  const casos: ModeracionCaso[] = [];
  let sec = 100;
  const aDto = (id: number, n: NuevaOferta): OfertaProveedorDto => {
    const p = catalogo.find((c) => c.id === n.productoId)!;
    return {
      id, ...n, precioPorUnidad: precioPorUnidad(n.precioUnitario, n.unidadesPorCaja), cajasIniciales: n.cajasDisponibles, actualizadaEn: new Date(),
      producto: { id: p.id, sku: p.sku, nombre: p.nombre, formato: null, unidad: "L", contenido: null, precioReferencia: p.precioReferencia, topeSobreReferenciaPct: p.topeSobreReferenciaPct }
    };
  };
  const ofertaRepository = {
    buscarPorId: async (id: number) => ofertas.get(id) ?? null,
    buscarPorProductoYProveedor: async (p: number, pid: number) => [...ofertas.values()].find((x) => x.productoId === p && x.proveedorId === pid) ?? null,
    productoParaOfertar: async (id: number) => catalogo.find((c) => c.id === id) ?? null,
    crear: async (n: NuevaOferta, h: CambioPrecioStock) => {
      const id = ++sec;
      ofertas.set(id, aDto(id, n));
      historial.push({ ofertaId: id, ...h });
      return ofertas.get(id)!;
    },
    actualizar: async (id: number, c: Partial<OfertaProveedorDto>, h: CambioPrecioStock | null) => {
      ofertas.set(id, { ...ofertas.get(id)!, ...c });
      if (h) historial.push({ ofertaId: id, ...h });
      return ofertas.get(id)!;
    }
  } as unknown as OfertaRepository;
  const moderacionRepository = {
    buscarAbierto: async () => null,
    crear: async (n: { tipo: string; entidad: string; entidadId: number; detalle: string | null }) => {
      const caso = { id: casos.length + 1, ...n, estado: "abierto" } as unknown as ModeracionCaso;
      casos.push(caso);
      return caso;
    }
  } as unknown as ModeracionRepository;
  const usuarioRepository = { buscarPorId: async (id: number) => (id === USUARIO ? ctx : null) } as unknown as UsuarioRepository;
  const productoRepository = {
    buscarPorId: async (id: number) => catalogo.find((c) => c.id === id) ?? null,
    buscarPorSku: async (sku: string) => catalogo.find((c) => c.sku === sku) ?? null,
    buscarPorEan: async (ean: string) => catalogo.find((c) => c.ean === ean) ?? null,
    buscarCandidatos
  };
  const deps: DepsImportarOfertasIA = { ofertaRepository, usuarioRepository, moderacionRepository, productoRepository, extractor };
  // El proveedor ya ofrece leche entera: $13.080 la caja de 12, 40 cajas.
  const sembrar = (productoId: number) => {
    const id = ++sec;
    ofertas.set(id, aDto(id, {
      productoId, proveedorId: PROVEEDOR, precioUnitario: 13080, unidadesPorCaja: 12, cajasDisponibles: 40, minimoCompra: 1,
      plazoHoras: 24, modalidadEntrega: "ambos", notasCliente: null, estado: "publicada"
    }));
    return id;
  };
  return { deps, ofertas, historial, casos, sembrar };
}

const TEXTO: ArchivoListaPrecios = { tipo: "text/plain", texto: "lista" };

describe("asociacion con el catalogo", () => {
  it("puntaje: nombre, marca y formato iguales = 1; otra marca y otro formato bajan", () => {
    const f = { nombre: "Aceite vegetal maravilla", marca: "BELMONT", formato: "Bidon 5 L" };
    expect(puntajeCandidato(f, catalogo[0]!)).toBeCloseTo(1);
    expect(puntajeCandidato(f, catalogo[1]!)).toBeLessThan(0.6);
    // "grado 1" y "grado 2" no son lo mismo; "3,5 kg" es un numero.
    expect(palabras("Arroz grado 1")).toEqual(new Set(["arroz", "grado", "1"]));
    expect(palabras("Doypack 3,5 kg")).toEqual(new Set(["doypack", "3.5", "kg"]));
  });

  it("menorConfianza combina la de lectura con la de asociacion", () => {
    expect(menorConfianza("alta", "media")).toBe("media");
    expect(menorConfianza("baja", "alta")).toBe("baja");
    expect(menorConfianza("alta", "alta")).toBe("alta");
  });
});

describe("importarOfertasIA", () => {
  it("simula: asocia por EAN, por SKU, por nombre y marca, y deja sin candidato; las filas asociadas pasan por KAN-227 sin escribir", async () => {
    const extractor = new ExtractorEnMemoria([
      fila({ nombre: "Spaghetti numero 5", precioCaja: 33960, unidadesPorCaja: 4, ean: "7800041000082" }),
      fila({ nombre: "Aceite", precioCaja: 48960, unidadesPorCaja: 4, sku: "ace-0001" }),
      fila({ nombre: "Leche entera", marca: "Colun", formato: "Caja 1 L", precioCaja: 12960, unidadesPorCaja: 12, cajasDisponibles: 60, confianza: "media" }),
      fila({ nombre: "Salsa de soya premium", marca: "Kikkoman", formato: "Bidon 1,9 L", precioCaja: 39900 })
    ]);
    const m = montar(extractor);
    const leche = m.sembrar(5);
    const r = await importarOfertasIA(m.deps)({ archivo: TEXTO }, USUARIO, { simular: true });

    expect(r).toMatchObject({ simulacion: true, totalFilas: 4, modelo: "falso", resumen: { creadas: 2, actualizadas: 1, sinCambios: 0, errores: 0, noEncontradas: 1 } });
    expect(r.filas[0]).toMatchObject({ fila: 1, accion: "crear", producto: "Spaghetti N°5", productoAsociado: { id: 3 }, asociacion: { via: "ean", confianza: "alta" }, confianza: "alta" });
    expect(r.filas[1]).toMatchObject({ fila: 2, accion: "crear", productoAsociado: { id: 1 }, asociacion: { via: "sku", confianza: "alta" } });
    // Por nombre: la leche entera y no la descremada; la confianza mostrada es la menor (lectura "media").
    expect(r.filas[2]).toMatchObject({
      fila: 3, accion: "actualizar", ofertaId: leche, productoAsociado: { id: 5, nombre: "Leche entera" },
      asociacion: { via: "nombre", confianza: "alta" }, confianza: "media",
      cambios: ["precio $13.080 -> $12.960", "cajas 40 -> 60"]
    });
    // "Salsa" sola no alcanza para asociar la salsa de tomate.
    expect(r.filas[3]).toMatchObject({ fila: 4, accion: "no_encontrado", productoAsociado: null, confianza: null, error: { codigo: "PRODUCTO_NO_ENCONTRADO" } });
    expect(r.filas[3].extraida.nombre).toBe("Salsa de soya premium");
    // Nada escrito.
    expect(m.ofertas.size).toBe(1);
    expect(m.historial).toHaveLength(0);
    expect(extractor.llamadas).toHaveLength(1);
  });

  it("aplica con las reglas de KAN-227: actualiza con el motivo de la IA y rechaza publicar sobre el tope", async () => {
    const extractor = new ExtractorEnMemoria([
      fila({ nombre: "Leche entera", marca: "Colún", precioCaja: 12960 }),
      // $8.000 por unidad supera el tope de $7.137 por unidad.
      fila({ nombre: "Crema para batir", marca: "Soprole", precioCaja: 8000, sku: "CRE-0001" })
    ]);
    const m = montar(extractor);
    const leche = m.sembrar(5);
    const r = await importarOfertasIA(m.deps)({ archivo: TEXTO }, USUARIO, { simular: false });
    expect(r.filas[0]).toMatchObject({ accion: "actualizar", ofertaId: leche });
    // Misma regla que POST /ofertas: publicar sobre el tope se rechaza en la fila.
    expect(r.filas[1]).toMatchObject({ accion: "error", productoAsociado: { id: 4 }, error: { codigo: "PRECIO_SOBRE_TOPE" } });
    expect(m.ofertas.get(leche)!.precioUnitario).toBe(12960);
    // Una fila sin stock no borra el cupo que ya tenia la oferta.
    expect(m.ofertas.get(leche)!.cajasDisponibles).toBe(40);
    expect(m.historial.at(-1)).toMatchObject({ ofertaId: leche, precioNuevo: 12960, motivo: MOTIVO_IMPORTACION_IA });
  });

  it("dos filas del mismo producto: la segunda es un error de la importacion (PRODUCTO_REPETIDO_EN_ARCHIVO)", async () => {
    const extractor = new ExtractorEnMemoria([
      fila({ nombre: "Leche entera", marca: "Colún", precioCaja: 12960 }),
      fila({ nombre: "Leche entera Colun 1 L", precioCaja: 13000, sku: "LEC-0001" })
    ]);
    const r = await importarOfertasIA(montar(extractor).deps)({ archivo: TEXTO }, USUARIO, { simular: true });
    expect(r.filas[1]).toMatchObject({ accion: "error", error: { codigo: "PRODUCTO_REPETIDO_EN_ARCHIVO" } });
  });

  it("aplica filas confirmadas sin volver a llamar a la IA (solo las marcadas)", async () => {
    const extractor = new ExtractorEnMemoria([]);
    const m = montar(extractor);
    const r = await importarOfertasIA(m.deps)(
      { filas: [{ fila: 3, productoId: 3, extraida: fila({ nombre: "Spaghetti", precioCaja: 33960, unidadesPorCaja: 4 }), confianza: "media" }] },
      USUARIO,
      { simular: false }
    );
    expect(extractor.llamadas).toHaveLength(0);
    expect(r).toMatchObject({ modelo: null, totalFilas: 1, resumen: { creadas: 1 } });
    expect(r.filas[0]).toMatchObject({ fila: 3, accion: "crear", asociacion: { via: "confirmada", confianza: "media" } });
    expect(typeof r.filas[0]!.ofertaId).toBe("number");
    expect([...m.ofertas.values()][0]).toMatchObject({ productoId: 3, precioUnitario: 33960, unidadesPorCaja: 4, estado: "publicada" });
  });

  it("un producto en borrador no se asocia (ni por EAN)", async () => {
    const extractor = new ExtractorEnMemoria([fila({ nombre: "Algo", precioCaja: 1000, ean: "7800000000999" })]);
    const r = await importarOfertasIA(montar(extractor).deps)({ archivo: TEXTO }, USUARIO, { simular: true });
    expect(r.filas[0]).toMatchObject({ accion: "no_encontrado" });
  });

  it("sin extractor (sin ANTHROPIC_API_KEY) responde 503 IA_NO_CONFIGURADA", async () => {
    await expect(importarOfertasIA(montar(null).deps)({ archivo: TEXTO }, USUARIO, { simular: true })).rejects.toMatchObject({
      statusCode: 503,
      code: "IA_NO_CONFIGURADA",
      message: "La carga con IA no esta configurada en este entorno"
    });
  });

  it("un usuario que no es proveedor no llega a llamar a la IA", async () => {
    const extractor = new ExtractorEnMemoria([]);
    await expect(importarOfertasIA(montar(extractor, { esProveedor: false }).deps)({ archivo: TEXTO }, USUARIO, { simular: true })).rejects.toBeInstanceOf(ErrorAplicacion);
    expect(extractor.llamadas).toHaveLength(0);
  });

  it("limites y errores del extractor", async () => {
    const correr = (archivo: ArchivoListaPrecios, ex: ExtractorListaPrecios = new ExtractorEnMemoria([])) =>
      importarOfertasIA(montar(ex).deps)({ archivo }, USUARIO, { simular: true });
    await expect(correr({ tipo: "text/plain", texto: "   " })).rejects.toMatchObject({ statusCode: 400, code: "ARCHIVO_VACIO" });
    await expect(correr({ tipo: "text/plain", texto: "x".repeat(60_001) })).rejects.toMatchObject({ statusCode: 413, code: "LISTA_DEMASIADO_LARGA" });
    await expect(correr({ tipo: "image/png", datos: new Uint8Array(5 * 1024 * 1024 + 1) })).rejects.toMatchObject({ statusCode: 413, code: "ARCHIVO_DEMASIADO_GRANDE" });
    await expect(correr(TEXTO)).rejects.toMatchObject({ statusCode: 422, code: "LISTA_SIN_FILAS" });
    await expect(correr(TEXTO, new ExtractorEnMemoria(new ErrorExtractorLista("IA_NO_DISPONIBLE", "caido")))).rejects.toMatchObject({ statusCode: 502, code: "IA_NO_DISPONIBLE" });
    await expect(correr(TEXTO, new ExtractorEnMemoria(new ErrorExtractorLista("IA_RECHAZO", "no")))).rejects.toMatchObject({ statusCode: 422, code: "IA_RECHAZO" });
  });

  it("tipoDeArchivoLista mira los bytes, no el nombre", () => {
    expect(tipoDeArchivoLista(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), "x.png")).toBe("image/jpeg");
    expect(tipoDeArchivoLista(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(tipoDeArchivoLista(new TextEncoder().encode("%PDF-1.7"))).toBe("application/pdf");
    expect(tipoDeArchivoLista(new TextEncoder().encode("a;b;c"), "lista.csv")).toBe("text/plain");
    expect(tipoDeArchivoLista(new TextEncoder().encode("a;b;c"), "lista.exe")).toBeNull();
    expect(tipoDeArchivoLista(new Uint8Array([0x4d, 0x5a, 0, 0]), "virus.txt")).toBeNull();
  });
});
