import { describe, expect, it } from "vitest";
import { precioPorUnidad } from "@cotizapp/domain";
import type {
  CambioPrecioStock,
  ModeracionCaso,
  ModeracionRepository,
  NuevaOferta,
  OfertaProveedorDto,
  OfertaRepository,
  Producto,
  ProductoParaOfertar,
  UsuarioConContexto,
  UsuarioRepository
} from "@cotizapp/domain";
import {
  claveDeEncabezadoOferta,
  importarOfertas,
  MOTIVO_IMPORTACION,
  type DepsImportarOfertas,
  type FilaImportacionOferta
} from "./importar-ofertas.use-case.js";

// Importacion de ofertas desde Excel (KAN-227), con repositorios en memoria.
const USUARIO = 4;
const PROVEEDOR = 2;
const OTRO_PROVEEDOR = 3;

// Catalogo: 10 con referencia $5.490 por unidad y tope 30 % (maximo $7.137 por unidad).
const catalogo: Array<Pick<Producto, "id" | "sku" | "ean" | "nombre"> & ProductoParaOfertar> = [
  { id: 10, sku: "CRE-001", ean: "7801111111111", nombre: "Crema", estado: "publicado", precioReferencia: 5490, topeSobreReferenciaPct: 30 },
  { id: 11, sku: "ACE-001", ean: "7802222222222", nombre: "Aceite", estado: "publicado", precioReferencia: null, topeSobreReferenciaPct: null },
  { id: 12, sku: "BOR-001", ean: null, nombre: "En borrador", estado: "borrador", precioReferencia: null, topeSobreReferenciaPct: null },
  { id: 13, sku: "HAR-001", ean: null, nombre: "Harina", estado: "publicado", precioReferencia: null, topeSobreReferenciaPct: null },
  { id: 14, sku: "LEC-001", ean: null, nombre: "Leche", estado: "publicado", precioReferencia: null, topeSobreReferenciaPct: null }
];

function montar(o: { estadoOrg?: "activa" | "en_revision" } = {}) {
  const ctx = {
    usuario: { id: USUARIO, estado: "activo" },
    rol: { codigo: "proveedor", permisos: {} },
    organizacion: { id: PROVEEDOR, tipo: "proveedor", estado: o.estadoOrg ?? "activa" }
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
    buscarAbierto: async (tipo: string, entidad: string, entidadId: number) =>
      casos.find((c) => c.tipo === tipo && c.entidad === entidad && c.entidadId === entidadId && c.estado === "abierto") ?? null,
    crear: async (n: { tipo: string; entidad: string; entidadId: number; detalle: string | null }) => {
      const caso = { id: casos.length + 1, ...n, estado: "abierto" } as unknown as ModeracionCaso;
      casos.push(caso);
      return caso;
    }
  } as unknown as ModeracionRepository;
  const usuarioRepository = { buscarPorId: async (id: number) => (id === USUARIO ? ctx : null) } as unknown as UsuarioRepository;
  const productoRepository = {
    buscarPorSku: async (sku: string) => (catalogo.find((c) => c.sku === sku) as unknown as Producto) ?? null,
    buscarPorEan: async (ean: string) => (catalogo.find((c) => c.ean === ean) as unknown as Producto) ?? null
  };
  const deps: DepsImportarOfertas = { ofertaRepository, usuarioRepository, moderacionRepository, productoRepository };

  // Una oferta existente de este proveedor (aceite) y una de otro proveedor (harina).
  const sembrar = (productoId: number, proveedorId: number, extra: Partial<NuevaOferta> = {}) => {
    const id = ++sec;
    ofertas.set(id, aDto(id, {
      productoId, proveedorId, precioUnitario: 12990, unidadesPorCaja: 4, cajasDisponibles: 40, minimoCompra: 1,
      plazoHoras: 48, modalidadEntrega: "despacho", notasCliente: null, estado: "publicada", ...extra
    }));
    return id;
  };
  return { deps, ofertas, historial, casos, sembrar };
}

const TODAS = ["sku", "ean", "precioCaja", "minimoCajas", "cajasDisponibles", "unidadesPorCaja", "estado"] as const;
let n = 1;
const fila = (valores: FilaImportacionOferta["valores"]): FilaImportacionOferta => ({ fila: ++n, valores });
const planilla = (filas: FilaImportacionOferta[], columnas: readonly (typeof TODAS)[number][] = TODAS) => ({ columnas: [...columnas], filas });

describe("claveDeEncabezadoOferta", () => {
  it("reconoce los encabezados de la plantilla y variantes comunes", () => {
    expect(claveDeEncabezadoOferta("precio_caja")).toBe("precioCaja");
    expect(claveDeEncabezadoOferta("Precio por caja")).toBe("precioCaja");
    expect(claveDeEncabezadoOferta("Mínimo cajas")).toBe("minimoCajas");
    expect(claveDeEncabezadoOferta("CAJAS_DISPONIBLES")).toBe("cajasDisponibles");
    expect(claveDeEncabezadoOferta("Código de barras")).toBe("ean");
    expect(claveDeEncabezadoOferta("color")).toBeNull();
  });
});

describe("importarOfertas", () => {
  it("simula por defecto sin escribir: crea por SKU o EAN y actualiza la existente solo en lo que cambia", async () => {
    const m = montar();
    const aceite = m.sembrar(11, PROVEEDOR);
    const r = await importarOfertas(m.deps)(
      planilla([
        fila({ sku: "cre-001", precioCaja: 20000, minimoCajas: 2, cajasDisponibles: 30, unidadesPorCaja: 4 }),
        fila({ ean: 7802222222222, precioCaja: "$12.490", cajasDisponibles: 40 })
      ]),
      USUARIO,
      { simular: true }
    );
    expect(r).toMatchObject({ simulacion: true, totalFilas: 2, resumen: { creadas: 1, actualizadas: 1, sinCambios: 0, errores: 0 } });
    expect(r.filas[0]).toMatchObject({ sku: "CRE-001", producto: "Crema", accion: "crear", estado: "publicada" });
    expect(r.filas[0].ofertaId).toBeUndefined();
    expect(r.filas[1]).toMatchObject({ ean: "7802222222222", accion: "actualizar", ofertaId: aceite, cambios: ["precio $12.990 -> $12.490"] });
    // Nada escrito.
    expect(m.ofertas.size).toBe(1);
    expect(m.ofertas.get(aceite)!.precioUnitario).toBe(12990);
    expect(m.historial).toHaveLength(0);
  });

  it("al aplicar crea y actualiza con historial (motivo de la importacion); repetir la carga queda sin cambios", async () => {
    const m = montar();
    const aceite = m.sembrar(11, PROVEEDOR);
    const p = planilla([
      fila({ sku: "CRE-001", precioCaja: 20000, minimoCajas: 2, cajasDisponibles: 30, unidadesPorCaja: 4 }),
      fila({ sku: "ACE-001", precioCaja: 12490, minimoCajas: 3, cajasDisponibles: 55 })
    ]);
    const r = await importarOfertas(m.deps)(p, USUARIO, { simular: false });
    expect(r.resumen).toEqual({ creadas: 1, actualizadas: 1, sinCambios: 0, errores: 0 });
    const creada = [...m.ofertas.values()].find((o) => o.productoId === 10)!;
    expect(creada).toMatchObject({
      proveedorId: PROVEEDOR, precioUnitario: 20000, minimoCompra: 2, cajasDisponibles: 30, unidadesPorCaja: 4,
      estado: "publicada", modalidadEntrega: "ambos", plazoHoras: 24
    });
    expect(r.filas[0].ofertaId).toBe(creada.id);
    expect(m.ofertas.get(aceite)).toMatchObject({ precioUnitario: 12490, minimoCompra: 3, cajasDisponibles: 55, modalidadEntrega: "despacho" });
    expect(m.historial).toEqual([
      expect.objectContaining({ ofertaId: creada.id, precioNuevo: 20000, cajasNuevas: 30, motivo: "Creacion de la oferta", cambiadoPor: USUARIO }),
      { ofertaId: aceite, precioAnterior: 12990, precioNuevo: 12490, cajasAnteriores: 40, cajasNuevas: 55, motivo: MOTIVO_IMPORTACION, cambiadoPor: USUARIO }
    ]);

    const otra = await importarOfertas(m.deps)(p, USUARIO, { simular: false });
    expect(otra.resumen).toEqual({ creadas: 0, actualizadas: 0, sinCambios: 2, errores: 0 });
    expect(m.historial).toHaveLength(2);
  });

  it("errores por fila: sin codigo, producto inexistente, codigos de productos distintos, repetido, numeros invalidos, estado invalido", async () => {
    const m = montar();
    const r = await importarOfertas(m.deps)(
      planilla([
        fila({ precioCaja: 1000 }),
        fila({ sku: "NO-EXISTE", precioCaja: 1000 }),
        fila({ sku: "CRE-001", ean: "7802222222222", precioCaja: 1000 }),
        fila({ sku: "ACE-001", precioCaja: 1000 }),
        fila({ ean: "7802222222222", precioCaja: 1000 }),
        fila({ sku: "HAR-001", precioCaja: 10.5 }),
        fila({ sku: "BOR-001", precioCaja: 1000 }),
        fila({ sku: "CRE-001", precioCaja: 5000, estado: "agotada" }),
        fila({ sku: "LEC-001", minimoCajas: 0 })
      ]),
      USUARIO,
      { simular: true }
    );
    expect(r.filas.map((f) => [f.accion, f.error?.codigo])).toEqual([
      ["error", "VALIDACION"],
      ["error", "PRODUCTO_NO_EXISTE"],
      ["error", "CODIGOS_NO_COINCIDEN"],
      ["crear", undefined],
      ["error", "PRODUCTO_REPETIDO_EN_ARCHIVO"],
      ["error", "VALIDACION"],
      ["error", "PRODUCTO_NO_DISPONIBLE"],
      ["error", "VALIDACION"],
      ["error", "VALIDACION"]
    ]);
    expect(r.filas[5].error?.mensaje).toContain("precio_caja: debe ser un numero entero");
    expect(r.filas[7].error?.mensaje).toContain('estado: "agotada" no es valido');
    expect(r.filas[8].error?.mensaje).toContain("minimo_cajas: debe estar entre 1 y 10.000");
    expect(r.resumen.errores).toBe(8);
  });

  it("una oferta nueva necesita precio_caja", async () => {
    const m = montar();
    const r = await importarOfertas(m.deps)(planilla([fila({ sku: "ACE-001", cajasDisponibles: 10 })]), USUARIO, { simular: true });
    expect(r.filas[0].error?.mensaje).toBe("precio_caja: es obligatorio para una oferta nueva");
  });

  it("solo toca ofertas propias: la de otro proveedor no se modifica y se crea la mia", async () => {
    const m = montar();
    const ajena = m.sembrar(13, OTRO_PROVEEDOR);
    const r = await importarOfertas(m.deps)(planilla([fila({ sku: "HAR-001", precioCaja: 9990 })]), USUARIO, { simular: false });
    expect(r.filas[0].accion).toBe("crear");
    expect(m.ofertas.get(ajena)!.precioUnitario).toBe(12990);
    expect([...m.ofertas.values()].filter((o) => o.productoId === 13).map((o) => o.proveedorId).sort()).toEqual([PROVEEDOR, OTRO_PROVEEDOR]);
  });

  it("tope de precio (KAN-102): publicada sobre el tope es error; pausada se guarda y abre caso de moderacion", async () => {
    const m = montar();
    const crema = m.sembrar(10, PROVEEDOR, { precioUnitario: 20000, unidadesPorCaja: 4 });
    // $30.000 / 4 = $7.500 por unidad > $7.137.
    const sobre = await importarOfertas(m.deps)(planilla([fila({ sku: "CRE-001", precioCaja: 30000 })]), USUARIO, { simular: true });
    expect(sobre.filas[0].error?.codigo).toBe("PRECIO_SOBRE_TOPE");

    const pausada = planilla([fila({ sku: "CRE-001", precioCaja: 30000, estado: "pausada" })]);
    const sim = await importarOfertas(m.deps)(pausada, USUARIO, { simular: true });
    expect(sim.filas[0]).toMatchObject({ accion: "actualizar", estado: "pausada", revisionPrecio: true });
    expect(m.casos).toHaveLength(0);
    const ap = await importarOfertas(m.deps)(pausada, USUARIO, { simular: false });
    expect(ap.filas[0]).toMatchObject({ accion: "actualizar", revisionPrecio: true });
    expect(m.casos).toHaveLength(1);
    expect(m.ofertas.get(crema)).toMatchObject({ estado: "pausada", precioUnitario: 30000 });
  });

  it("una nueva pedida pausada nace como borrador, con aviso", async () => {
    const m = montar();
    const r = await importarOfertas(m.deps)(planilla([fila({ sku: "ACE-001", precioCaja: 5000, estado: "Pausado" })]), USUARIO, { simular: false });
    expect(r.filas[0]).toMatchObject({ accion: "crear", estado: "borrador" });
    expect(r.filas[0].aviso).toContain("borrador");
    expect([...m.ofertas.values()][0].estado).toBe("borrador");
    // Repetir la carga no lo pasa a pausada: queda sin cambios.
    const otra = await importarOfertas(m.deps)(planilla([fila({ sku: "ACE-001", precioCaja: 5000, estado: "pausada" })]), USUARIO, { simular: false });
    expect(otra.filas[0]).toMatchObject({ accion: "sin_cambios", estado: "borrador" });
  });

  it("cajas_disponibles vacia: sin cifra si la columna esta; si la columna no esta, no se toca", async () => {
    const m = montar();
    const aceite = m.sembrar(11, PROVEEDOR);
    const sinColumna = await importarOfertas(m.deps)(
      planilla([fila({ sku: "ACE-001", precioCaja: 11990 })], ["sku", "precioCaja"]), USUARIO, { simular: false }
    );
    expect(sinColumna.filas[0].cambios).toEqual(["precio $12.990 -> $11.990"]);
    // Los textos de una nueva van en singular o plural segun corresponda.
    const nueva = await importarOfertas(m.deps)(planilla([fila({ sku: "HAR-001", precioCaja: 9990, minimoCajas: 1, unidadesPorCaja: 1 })]), USUARIO, { simular: true });
    expect(nueva.filas[0].cambios).toEqual(["precio $9.990", "1 unidad por caja", "minimo 1 caja", "cajas sin cifra"]);
    expect(m.ofertas.get(aceite)!.cajasDisponibles).toBe(40);

    const conColumna = await importarOfertas(m.deps)(planilla([fila({ sku: "ACE-001" })]), USUARIO, { simular: false });
    expect(conColumna.filas[0]).toMatchObject({ accion: "actualizar", cambios: ["cajas 40 -> sin cifra"] });
    expect(m.ofertas.get(aceite)!.cajasDisponibles).toBeNull();
  });

  it("empresa no aprobada: no puede publicar, pero si dejar borradores", async () => {
    const m = montar({ estadoOrg: "en_revision" });
    const r = await importarOfertas(m.deps)(
      planilla([fila({ sku: "ACE-001", precioCaja: 5000 }), fila({ sku: "HAR-001", precioCaja: 5000, estado: "pausada" })]),
      USUARIO,
      { simular: true }
    );
    expect(r.filas.map((f) => f.error?.codigo ?? f.accion)).toEqual(["PROVEEDOR_NO_ACTIVO", "crear"]);
  });

  it("planilla vacia o demasiado grande: error de toda la carga; sesion que no es de proveedor: 401/403", async () => {
    const m = montar();
    await expect(importarOfertas(m.deps)(planilla([]), USUARIO, { simular: true })).rejects.toMatchObject({ code: "ARCHIVO_VACIO" });
    const muchas = Array.from({ length: 2001 }, (_, i) => ({ fila: i + 2, valores: { sku: `X-${i}` } }));
    await expect(importarOfertas(m.deps)(planilla(muchas), USUARIO, { simular: true })).rejects.toMatchObject({ code: "DEMASIADAS_FILAS" });
    await expect(importarOfertas(m.deps)(planilla([fila({ sku: "ACE-001" })]), 999, { simular: true })).rejects.toMatchObject({ statusCode: 401 });
  });
});
