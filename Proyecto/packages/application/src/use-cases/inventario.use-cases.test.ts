import { describe, expect, it } from "vitest";
import { codigosEquivalentes, precioPorUnidad } from "@cotizapp/domain";
import type {
  CambioPrecioStock,
  InventarioRepository,
  ModeracionRepository,
  MovimientoInventarioDto,
  OfertaProveedorDto,
  OfertaRepository,
  ProductoInventarioDto,
  RegistroAuditoria,
  StockInventarioDto,
  UsuarioConContexto,
  UsuarioRepository
} from "@cotizapp/domain";
import {
  calcularVariacion,
  escanearCodigo,
  igualarCupo,
  listarInventario,
  listarMovimientosInventario,
  registrarMovimientoInventario,
  registrarVentasCotizapp
} from "./inventario.use-cases.js";

// Inventario del proveedor (KAN-230) con repositorios en memoria. Dos
// proveedores (2 y 3) para probar el aislamiento entre organizaciones.
const USUARIO_A = 4;
const USUARIO_B = 8;
const USUARIO_CLIENTE = 9;
const PROV_A = 2;
const PROV_B = 3;

const productos: ProductoInventarioDto[] = [
  { id: 1, sku: "ACE-1", ean: "7801234000017", nombre: "Aceite", marca: null, formato: "Bidon 5 L", unidad: "L", estado: "publicado" },
  { id: 2, sku: "HAR-1", ean: "012345678905", nombre: "Harina", marca: null, formato: "Saco 25 kg", unidad: "kg", estado: "publicado" },
  { id: 3, sku: "BOR-1", ean: "7801234000031", nombre: "Borrador", marca: null, formato: null, unidad: "unidad", estado: "borrador" },
  { id: 4, sku: "ARC-1", ean: null, nombre: "Archivado", marca: null, formato: null, unidad: "unidad", estado: "archivado" }
];

function montar() {
  const usuarios: Record<number, UsuarioConContexto> = {
    [USUARIO_A]: { usuario: { id: USUARIO_A, estado: "activo" }, organizacion: { id: PROV_A, tipo: "proveedor", estado: "activa" } } as unknown as UsuarioConContexto,
    [USUARIO_B]: { usuario: { id: USUARIO_B, estado: "activo" }, organizacion: { id: PROV_B, tipo: "proveedor", estado: "activa" } } as unknown as UsuarioConContexto,
    [USUARIO_CLIENTE]: { usuario: { id: USUARIO_CLIENTE, estado: "activo" }, organizacion: { id: 6, tipo: "cliente", estado: "activa" } } as unknown as UsuarioConContexto
  };
  const usuarioRepository = { buscarPorId: async (id: number) => usuarios[id] ?? null } as unknown as UsuarioRepository;

  const stock = new Map<string, number>(); // "prov:prod" -> cajas
  const movimientos: Array<MovimientoInventarioDto & { proveedorId: number }> = [];
  const auditoria: RegistroAuditoria[] = [];
  const reservadas = new Map<number, number>(); // ofertaId -> cajas
  const ventasOrden: Array<{ ordenId: number; proveedorId: number; productoId: number; cajas: number }> = [];
  const k = (p: number, q: number) => `${p}:${q}`;

  // Ofertas: A tiene oferta del aceite (cupo 50); B la de la harina.
  const ofertas = new Map<number, OfertaProveedorDto>();
  const oferta = (id: number, productoId: number, proveedorId: number, cajas: number | null): OfertaProveedorDto => ({
    id, productoId, proveedorId, precioUnitario: 49960, precioPorUnidad: precioPorUnidad(49960, 4), unidadesPorCaja: 4, cajasDisponibles: cajas,
    cajasIniciales: cajas, minimoCompra: 1, plazoHoras: 24, modalidadEntrega: "ambos", notasCliente: null, estado: "publicada", actualizadaEn: new Date(),
    producto: { id: productoId, sku: "X", nombre: "P", formato: null, unidad: "L", contenido: null, precioReferencia: null, topeSobreReferenciaPct: null }
  });
  ofertas.set(10, oferta(10, 1, PROV_A, 50));
  ofertas.set(11, oferta(11, 2, PROV_B, 7));
  const historial: Array<CambioPrecioStock & { ofertaId: number }> = [];
  const ofertaRepository = {
    buscarPorId: async (id: number) => ofertas.get(id) ?? null,
    productoParaOfertar: async () => null,
    actualizar: async (id: number, c: Partial<OfertaProveedorDto>, h: CambioPrecioStock | null, a?: RegistroAuditoria) => {
      ofertas.set(id, { ...ofertas.get(id)!, ...c });
      if (h) historial.push({ ofertaId: id, ...h });
      if (a) auditoria.push(a);
      return ofertas.get(id)!;
    }
  } as unknown as OfertaRepository;

  const fila = (proveedorId: number, p: ProductoInventarioDto): StockInventarioDto => {
    const cajas = stock.has(k(proveedorId, p.id)) ? stock.get(k(proveedorId, p.id))! : null;
    const o = [...ofertas.values()].find((x) => x.proveedorId === proveedorId && x.productoId === p.id);
    const res = o ? (reservadas.get(o.id) ?? 0) : 0;
    const cupoLibre = cajas === null ? null : Math.max(0, cajas - res);
    const ofertaDto = o ? { id: o.id, estado: o.estado, cajasDisponibles: o.cajasDisponibles, unidadesPorCaja: o.unidadesPorCaja } : null;
    const diferencia = ofertaDto?.cajasDisponibles != null && cupoLibre !== null ? ofertaDto.cajasDisponibles - cupoLibre : null;
    return { producto: p, cajas, reservadas: res, cupoLibre, actualizadoEn: null, oferta: ofertaDto, diferencia };
  };

  let sec = 0;
  const inventarioRepository: InventarioRepository = {
    buscarProductoPorCodigo: async (codigos) => {
      for (const c of codigos) {
        const p = productos.find((x) => x.ean === c);
        if (p) return p;
      }
      return null;
    },
    buscarProducto: async (id) => productos.find((p) => p.id === id) ?? null,
    fila: async (proveedorId, p) => fila(proveedorId, p),
    listarStock: async (proveedorId) =>
      productos.filter((p) => stock.has(k(proveedorId, p.id))).map((p) => fila(proveedorId, p)),
    listarMovimientos: async (proveedorId, f) =>
      movimientos
        .filter((m) => m.proveedorId === proveedorId && (!f.productoId || m.productoId === f.productoId))
        .reverse()
        .slice(0, f.limite)
        .map(({ proveedorId: _p, ...m }) => m),
    // Igual que el real: si calcular lanza, no se escribe nada.
    registrarMovimiento: async (m, calcular, aud) => {
      const antes = stock.get(k(m.proveedorId, m.productoId)) ?? 0;
      const variacion = calcular(antes);
      if (antes + variacion < 0) throw new Error("negativo");
      stock.set(k(m.proveedorId, m.productoId), antes + variacion);
      const mov = {
        id: ++sec, productoId: m.productoId, producto: productos.find((p) => p.id === m.productoId)!.nombre, tipo: m.tipo, cantidad: variacion,
        cajasResultantes: antes + variacion, nota: m.nota, ordenId: m.ordenId, usuario: m.usuarioId ? "Ventas" : null, creadoEn: new Date()
      };
      movimientos.push({ ...mov, proveedorId: m.proveedorId });
      auditoria.push(aud(mov, antes));
      return mov;
    },
    ventasCotizappPendientes: async (ordenId) =>
      ventasOrden
        .filter((v) => v.ordenId === ordenId && stock.has(k(v.proveedorId, v.productoId)))
        .filter((v) => !movimientos.some((m) => m.ordenId === ordenId && m.tipo === "venta_cotizapp" && m.proveedorId === v.proveedorId && m.productoId === v.productoId))
        .map(({ proveedorId, productoId, cajas }) => ({ proveedorId, productoId, cajas }))
  };
  const deps = { inventarioRepository, usuarioRepository, ofertaRepository, moderacionRepository: {} as ModeracionRepository };
  return { deps, stock, movimientos, auditoria, ofertas, historial, reservadas, ventasOrden, k };
}

describe("codigosEquivalentes y calcularVariacion", () => {
  it("UPC-A (12) y EAN-13 con 0 adelante son el mismo codigo, el exacto primero", () => {
    expect(codigosEquivalentes(" 012345678905 ")).toEqual(["012345678905", "0012345678905"]);
    expect(codigosEquivalentes("0012345678905")).toEqual(["0012345678905", "012345678905"]);
    expect(codigosEquivalentes("7801234000017")).toEqual(["7801234000017"]);
  });

  it("entrada suma, venta resta sin dejar negativo, ajuste lleva al conteo, venta Cotizapp descuenta hasta 0", () => {
    expect(calcularVariacion("entrada", 5, 2)).toBe(5);
    expect(calcularVariacion("venta_local", 2, 2)).toBe(-2);
    expect(() => calcularVariacion("venta_local", 3, 2)).toThrow(expect.objectContaining({ statusCode: 409, code: "STOCK_INSUFICIENTE" }));
    expect(calcularVariacion("ajuste", 7, 10)).toBe(-3);
    expect(calcularVariacion("ajuste", 0, 4)).toBe(-4);
    expect(calcularVariacion("venta_cotizapp", 5, 3)).toBe(-3);
    expect(() => calcularVariacion("entrada", 1, 10_000_000)).toThrow(expect.objectContaining({ code: "STOCK_FUERA_DE_RANGO" }));
  });
});

describe("escanearCodigo", () => {
  it("devuelve el producto con su stock y el cupo de la oferta", async () => {
    const m = montar();
    const r = await escanearCodigo(m.deps)(USUARIO_A, { codigo: "7801234000017" });
    expect(r).toMatchObject({ producto: { id: 1, nombre: "Aceite" }, cajas: null, oferta: { id: 10, cajasDisponibles: 50 } });
  });

  it("acepta el UPC-A de un EAN-13 con 0 adelante", async () => {
    const m = montar();
    expect((await escanearCodigo(m.deps)(USUARIO_A, { codigo: "0012345678905" })).producto.id).toBe(2);
  });

  it("codigo inexistente o de un borrador: 404 con mensaje claro; codigo mal leido: 400", async () => {
    const m = montar();
    await expect(escanearCodigo(m.deps)(USUARIO_A, { codigo: "7800000000000" })).rejects.toMatchObject({
      statusCode: 404, code: "CODIGO_NO_ENCONTRADO", message: expect.stringContaining("no esta en el catalogo maestro")
    });
    await expect(escanearCodigo(m.deps)(USUARIO_A, { codigo: "7801234000031" })).rejects.toMatchObject({ code: "CODIGO_NO_ENCONTRADO" });
    await expect(escanearCodigo(m.deps)(USUARIO_A, { codigo: "78A" })).rejects.toMatchObject({ statusCode: 400, code: "VALIDACION" });
  });

  it("solo proveedores (403) con sesion valida (401)", async () => {
    const m = montar();
    await expect(escanearCodigo(m.deps)(USUARIO_CLIENTE, { codigo: "7801234000017" })).rejects.toMatchObject({ statusCode: 403, code: "SOLO_PROVEEDORES" });
    await expect(listarInventario(m.deps)(999)).rejects.toMatchObject({ statusCode: 401 });
  });
});

describe("registrarMovimientoInventario", () => {
  it("entrada agrega el producto al inventario; venta y ajuste lo mueven; todo queda auditado", async () => {
    const m = montar();
    const e = await registrarMovimientoInventario(m.deps)(USUARIO_A, { productoId: 1, tipo: "entrada", cantidad: 12, nota: "Factura 123" });
    expect(e.movimiento).toMatchObject({ tipo: "entrada", cantidad: 12, cajasResultantes: 12, nota: "Factura 123" });
    expect(e.stock).toMatchObject({ cajas: 12, cupoLibre: 12, oferta: { cajasDisponibles: 50 }, diferencia: 38 });
    await registrarMovimientoInventario(m.deps)(USUARIO_A, { productoId: 1, tipo: "venta_local", cantidad: 2 });
    const a = await registrarMovimientoInventario(m.deps)(USUARIO_A, { productoId: 1, tipo: "ajuste", cantidad: 9 });
    expect(a.movimiento).toMatchObject({ tipo: "ajuste", cantidad: -1, cajasResultantes: 9 });
    expect(m.auditoria).toHaveLength(3);
    expect(m.auditoria[2]).toMatchObject({
      usuarioId: USUARIO_A, entidad: "inventario_movimiento", accion: "crear", datosAntes: { cajas: 10 },
      datosDespues: { operacion: "movimiento_inventario", proveedorId: PROV_A, productoId: 1, tipo: "ajuste", cajasSolicitadas: 9, cantidad: -1, cajas: 9 }
    });
  });

  it("el stock no queda negativo: venta mayor al stock 409 y no se escribe nada", async () => {
    const m = montar();
    await registrarMovimientoInventario(m.deps)(USUARIO_A, { productoId: 1, tipo: "entrada", cantidad: 3 });
    await expect(registrarMovimientoInventario(m.deps)(USUARIO_A, { productoId: 1, tipo: "venta_local", cantidad: 4 })).rejects.toMatchObject({
      statusCode: 409, code: "STOCK_INSUFICIENTE", detalle: { stockActual: 3 }
    });
    // Un producto que no esta en el inventario tiene 0: tampoco se le puede vender.
    await expect(registrarMovimientoInventario(m.deps)(USUARIO_A, { productoId: 2, tipo: "venta_local", cantidad: 1 })).rejects.toMatchObject({ code: "STOCK_INSUFICIENTE" });
    expect(m.stock.get(m.k(PROV_A, 1))).toBe(3);
    expect(m.movimientos).toHaveLength(1);
  });

  it("validacion: cantidad 0 solo en ajuste, tipo venta_cotizapp no se registra a mano, borrador 404, archivado nuevo 409", async () => {
    const m = montar();
    await expect(registrarMovimientoInventario(m.deps)(USUARIO_A, { productoId: 1, tipo: "entrada", cantidad: 0 })).rejects.toMatchObject({ code: "VALIDACION" });
    await expect(registrarMovimientoInventario(m.deps)(USUARIO_A, { productoId: 1, tipo: "venta_cotizapp", cantidad: 1 })).rejects.toMatchObject({ code: "VALIDACION" });
    await expect(registrarMovimientoInventario(m.deps)(USUARIO_A, { productoId: 1, tipo: "ajuste", cantidad: 0 })).resolves.toBeDefined();
    await expect(registrarMovimientoInventario(m.deps)(USUARIO_A, { productoId: 3, tipo: "entrada", cantidad: 1 })).rejects.toMatchObject({ statusCode: 404 });
    await expect(registrarMovimientoInventario(m.deps)(USUARIO_A, { productoId: 4, tipo: "entrada", cantidad: 1 })).rejects.toMatchObject({ statusCode: 409, code: "PRODUCTO_NO_DISPONIBLE" });
  });

  it("aislamiento: cada proveedor ve y mueve solo su inventario", async () => {
    const m = montar();
    await registrarMovimientoInventario(m.deps)(USUARIO_A, { productoId: 1, tipo: "entrada", cantidad: 5 });
    await registrarMovimientoInventario(m.deps)(USUARIO_B, { productoId: 1, tipo: "entrada", cantidad: 40 });
    expect((await listarInventario(m.deps)(USUARIO_A)).items.map((i) => i.cajas)).toEqual([5]);
    expect((await listarInventario(m.deps)(USUARIO_B)).items.map((i) => i.cajas)).toEqual([40]);
    expect((await listarMovimientosInventario(m.deps)(USUARIO_A, {})).items.map((x) => x.cantidad)).toEqual([5]);
    // B no tiene oferta del aceite: su fila no muestra la oferta de A.
    expect((await escanearCodigo(m.deps)(USUARIO_B, { codigo: "7801234000017" })).oferta).toBeNull();
  });
});

describe("igualarCupo", () => {
  it("deja el cupo en el stock libre (stock - reservadas), con historial y auditoria", async () => {
    const m = montar();
    await registrarMovimientoInventario(m.deps)(USUARIO_A, { productoId: 1, tipo: "entrada", cantidad: 20 });
    m.reservadas.set(10, 3);
    const r = await igualarCupo(m.deps)(USUARIO_A, { id: 1 }, {});
    expect(r.oferta.cajasDisponibles).toBe(17);
    expect(r.stock).toMatchObject({ cajas: 20, reservadas: 3, cupoLibre: 17, diferencia: 0 });
    expect(m.historial).toEqual([
      { ofertaId: 10, precioAnterior: 49960, precioNuevo: 49960, cajasAnteriores: 50, cajasNuevas: 17, motivo: "Igualar cupo al inventario", cambiadoPor: USUARIO_A }
    ]);
    expect(m.auditoria.at(-1)).toMatchObject({
      usuarioId: USUARIO_A, entidad: "oferta", entidadId: 10, accion: "editar", datosAntes: { cajasDisponibles: 50 },
      datosDespues: { operacion: "igualar_cupo_inventario", cajasDisponibles: 17, stockInventario: 20, reservadas: 3 }
    });
  });

  it("acepta una cifra menor; mayor que el stock libre es 409", async () => {
    const m = montar();
    await registrarMovimientoInventario(m.deps)(USUARIO_A, { productoId: 1, tipo: "entrada", cantidad: 8 });
    expect((await igualarCupo(m.deps)(USUARIO_A, { id: 1 }, { cajas: 5 })).oferta.cajasDisponibles).toBe(5);
    await expect(igualarCupo(m.deps)(USUARIO_A, { id: 1 }, { cajas: 9 })).rejects.toMatchObject({ statusCode: 409, code: "CUPO_SOBRE_STOCK" });
    expect(m.ofertas.get(10)!.cajasDisponibles).toBe(5);
  });

  it("sin inventario 409, sin oferta propia 404: nunca toca la oferta de otro proveedor", async () => {
    const m = montar();
    await expect(igualarCupo(m.deps)(USUARIO_A, { id: 1 }, {})).rejects.toMatchObject({ statusCode: 409, code: "SIN_INVENTARIO" });
    // A tiene harina en su inventario, pero la oferta de harina es de B.
    await registrarMovimientoInventario(m.deps)(USUARIO_A, { productoId: 2, tipo: "entrada", cantidad: 3 });
    await expect(igualarCupo(m.deps)(USUARIO_A, { id: 2 }, {})).rejects.toMatchObject({ statusCode: 404, code: "OFERTA_NO_ENCONTRADA" });
    expect(m.ofertas.get(11)!.cajasDisponibles).toBe(7);
  });
});

describe("registrarVentasCotizapp", () => {
  it("descuenta solo a quien lleva inventario, una vez por orden, y hasta 0 si falta stock", async () => {
    const m = montar();
    await registrarMovimientoInventario(m.deps)(USUARIO_A, { productoId: 1, tipo: "entrada", cantidad: 3 });
    m.ventasOrden.push({ ordenId: 70, proveedorId: PROV_A, productoId: 1, cajas: 5 }, { ordenId: 70, proveedorId: PROV_B, productoId: 2, cajas: 2 });
    expect(await registrarVentasCotizapp(m.deps)(70)).toBe(1);
    expect(m.stock.get(m.k(PROV_A, 1))).toBe(0);
    expect(m.stock.has(m.k(PROV_B, 2))).toBe(false);
    expect(m.movimientos.at(-1)).toMatchObject({ tipo: "venta_cotizapp", cantidad: -3, cajasResultantes: 0, ordenId: 70, usuario: null, nota: "5 cajas vendidas por Cotizapp" });
    expect(m.auditoria.at(-1)).toMatchObject({ usuarioId: null, datosDespues: { tipo: "venta_cotizapp", cajasSolicitadas: 5, cantidad: -3 } });
    // Repetido (retorno duplicado): no descuenta de nuevo.
    expect(await registrarVentasCotizapp(m.deps)(70)).toBe(0);
  });

  it("nunca lanza: un error se informa por log", async () => {
    const m = montar();
    const errores: string[] = [];
    m.deps.inventarioRepository.ventasCotizappPendientes = async () => {
      throw new Error("sin base");
    };
    await expect(registrarVentasCotizapp({ ...m.deps, log: (msg) => errores.push(msg) })(70)).resolves.toBe(0);
    m.deps.inventarioRepository.ventasCotizappPendientes = async () => [{ proveedorId: PROV_A, productoId: 1, cajas: 1 }];
    m.deps.inventarioRepository.registrarMovimiento = async () => {
      throw new Error("deadlock");
    };
    await expect(registrarVentasCotizapp({ ...m.deps, log: (msg) => errores.push(msg) })(70)).resolves.toBe(0);
    expect(errores).toHaveLength(2);
  });
});
