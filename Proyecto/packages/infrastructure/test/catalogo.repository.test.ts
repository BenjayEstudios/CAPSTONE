import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import type { FiltrosCatalogo } from "@cotizapp/domain";
import { DrizzleCatalogoRepository, terminoFulltext } from "../src/repositories/catalogo.repository.js";
import { DrizzleProductoRepository } from "../src/repositories/producto.repository.js";
import { consultar } from "../src/db/client.js";
import { describeDb } from "./db.js";

// Catalogo publico (KAN-145) contra el seed. Cada test corre en una
// transaccion que db.ts revierte (el repositorio no abre transacciones propias).
const ORG = { losAndes: 2, valleCentral: 3, elFogon: 6 };
const RM = { regionCodigo: "13", comunaId: null };
const filtros = (f: Partial<FiltrosCatalogo> = {}): FiltrosCatalogo => ({ orden: "nombre", pagina: 1, porPagina: 100, ...f });

it("terminoFulltext: prefijo, plural simple y sin operadores ni palabras cortas", () => {
  expect(terminoFulltext("Aceites de oliva")).toBe("+aceit* +oliva*");
  expect(terminoFulltext("quesos")).toBe("+queso*");
  expect(terminoFulltext("+limones -x (y)")).toBe("+limon*");
  expect(terminoFulltext("de")).toBe("");
});

describeDb("DrizzleCatalogoRepository", (db) => {
  const repo = () => new DrizzleCatalogoRepository(db());
  const nombres = async (f: Partial<FiltrosCatalogo>) => (await repo().listar(filtros(f))).items.map((i) => i.nombre);

  it("lista solo productos con ofertas visibles: deja fuera borradores, pausadas y proveedores en revision", async () => {
    const { items, total } = await repo().listar(filtros());
    // 17 fichas en el seed, menos los guantes de nitrilo (ASE-0001, KAN-222) y la palta y el tomate
    // (Frutas y verduras, 2026-12-12), archivados.
    expect(total).toBe(14);
    expect(items.map((i) => i.nombre)).not.toContain("Palta Hass calibre 18");
    expect(items.map((i) => i.nombre)).not.toContain("Tomate larga vida");
    // Bebida cola: la oferta pausada de Valle Central (19.140) no cuenta, solo la publicada.
    const cola = items.find((i) => i.nombre === "Bebida cola")!;
    expect(cola.ofertas).toBe(1);
    expect([cola.precioDesde, cola.precioHasta]).not.toContain(19140);
    // Aceite: la caja de Valle Central (3 bidones, 38.670) es la mas barata, pero por unidad gana Los Andes (4 bidones, 49.960).
    const aceite = items.find((i) => i.sku === "ACE-0001")!;
    expect(aceite).toEqual({
      id: 1, sku: "ACE-0001", nombre: "Aceite vegetal maravilla", marca: "Belmont", formato: "Bidón 5 L", contenido: 5,
      unidad: "L", categoriaId: 8, imagenUrl: null, precioDesde: 38670, precioHasta: 49960, precioPorUnidadDesde: 12490, precioPorUnidadHasta: 12890,
      ofertas: 2, plazoMinHoras: 24, proveedorMasBarato: { id: ORG.losAndes, nombre: "Los Andes Food Service" }
    });
  });

  it("busca sin tildes, por prefijo, en plural y por marca", async () => {
    expect(await nombres({ q: "azucar" })).toEqual(["Azúcar granulada"]);
    expect(await nombres({ q: "quesos" })).toEqual(["Queso gauda laminado", "Queso mozzarella en barra"]);
    expect(await nombres({ q: "aceit" })).toHaveLength(2);
    expect(await nombres({ q: "belmont" })).toEqual(["Aceite vegetal maravilla"]);
    expect(await nombres({ q: "zzz" })).toEqual([]);
  });

  it("los filtros de plazo y caja son por oferta y recalculan los precios", async () => {
    const { items } = await repo().listar(filtros({ plazoMaxHoras: 24, q: "aceite vegetal" }));
    expect(items[0]).toMatchObject({ ofertas: 1, precioDesde: 49960, precioHasta: 49960, precioPorUnidadDesde: 12490 }); // Valle Central (48 h) no cuenta
    const chica = await repo().listar(filtros({ maxUnidadesPorCaja: 6 }));
    expect(chica.total).toBeLessThan(16);
  });

  it("KAN-91: proveedor mas barato, retiro, sin minimo y marcas para refinar", async () => {
    const { items, marcas } = await repo().listar(filtros({ q: "aceite" }));
    expect(items.map((i) => i.proveedorMasBarato.nombre)).toEqual(["Los Andes Food Service", "Los Andes Food Service"]);
    expect(marcas).toEqual([{ marca: "Belmont", productos: 1 }, { marca: "Olave", productos: 1 }]);

    // Con marca, la lista de marcas sigue completa (para poder cambiarla).
    const belmont = await repo().listar(filtros({ q: "aceite", marca: "Belmont" }));
    expect(belmont.items.map((i) => i.marca)).toEqual(["Belmont"]);
    expect(belmont.marcas).toHaveLength(2);

    // Retiro: solo ofertas con modalidad retiro o ambos.
    const conRetiro = await repo().listar(filtros({ conRetiro: true }));
    const [n] = await consultar<{ n: number }>(
      db(),
      sql`SELECT COUNT(DISTINCT o.producto_id) AS n FROM oferta o JOIN organizacion org ON org.id = o.proveedor_id
          WHERE o.estado = 'publicada' AND org.estado = 'activa' AND o.modalidad_entrega IN ('retiro','ambos')`
    );
    expect(conRetiro.total).toBe(Number(n!.n));

    // Minimo de compra: una oferta con minimo 5 deja de contar con "sin minimo".
    await db().execute(sql`UPDATE oferta SET minimo_compra = 5 WHERE producto_id = 1`);
    const sinMinimo = await repo().listar(filtros({ maxMinimoCompra: 1 }));
    expect(sinMinimo.items.map((i) => i.id)).not.toContain(1);
    expect((await repo().listar(filtros({ maxMinimoCompra: 6 }))).items.map((i) => i.id)).toContain(1);
  });

  it("orden=diferencia solo trae productos con 2+ ofertas, de mayor a menor diferencia por unidad (KAN-212)", async () => {
    const { items } = await repo().listar(filtros({ orden: "diferencia", porPagina: 5 }));
    expect(items.every((i) => i.ofertas >= 2)).toBe(true);
    const difs = items.map((i) => i.precioPorUnidadHasta - i.precioPorUnidadDesde);
    expect(difs).toEqual([...difs].sort((a, b) => b - a));
  });

  it("orden=precio va por precio por unidad, no por caja (KAN-212)", async () => {
    const { items } = await repo().listar(filtros({ orden: "precio" }));
    const desde = items.map((i) => i.precioPorUnidadDesde);
    expect(desde).toEqual([...desde].sort((a, b) => a - b));
  });

  it("pagina y cuenta el total sin la pagina", async () => {
    const p2 = await repo().listar(filtros({ pagina: 2, porPagina: 5 }));
    expect(p2.total).toBe(14);
    expect(p2.items).toHaveLength(5);
  });

  it("KAN-222: un producto archivado no sale en el listado, la busqueda, la ficha ni el resumen", async () => {
    // Su categoria (Aseo y desechables) queda oculta: GET /categorias no la devuelve.
    const [cat] = await consultar<{ estado: string }>(db(), sql`SELECT estado FROM categoria WHERE id = 7`);
    expect(cat!.estado).toBe("oculta");
    expect((await repo().listar(filtros())).items.map((i) => i.sku)).not.toContain("ASE-0001");
    expect(await nombres({ q: "guantes" })).toEqual([]);
    expect(await repo().obtenerFicha(17, RM)).toBeNull();
    expect((await repo().resumen()).productosPorCategoria.find((c) => c.categoriaId === 7)).toBeUndefined(); // Aseo y desechables
    // Archivado y no borrado: la orden historica que lo compro sigue apuntando a el.
    const [linea] = await consultar<{ n: number }>(db(), sql`SELECT COUNT(*) AS n FROM orden_linea WHERE producto_id = 17`);
    expect(Number(linea!.n)).toBeGreaterThan(0);
  });

  it("2026-12-12: Frutas y verduras despublicada: categoria oculta, fichas fuera de la tienda, historial intacto", async () => {
    const [cat] = await consultar<{ estado: string }>(db(), sql`SELECT estado FROM categoria WHERE id = 4`);
    expect(cat!.estado).toBe("oculta");
    expect(await nombres({ q: "palta" })).toEqual([]);
    expect(await nombres({ q: "tomate" })).toEqual([]);
    expect(await repo().obtenerFicha(14, RM)).toBeNull();
    expect((await repo().resumen()).productosPorCategoria.find((c) => c.categoriaId === 4)).toBeUndefined();
    const [audit] = await consultar<{ n: number }>(
      db(),
      sql`SELECT COUNT(*) AS n FROM auditoria_log WHERE entidad = 'producto' AND entidad_id IN (14, 15) AND accion = 'editar'`
    );
    expect(Number(audit!.n)).toBe(2);
  });

  it("2026-12-12: despublicar y volver a publicar por el repositorio cambia lo que ve la tienda", async () => {
    const productos = new DrizzleProductoRepository(db());
    const auditoria = (id: number) => ({ usuarioId: null, entidad: "producto", entidadId: id, accion: "editar" as const, datosAntes: null, datosDespues: { motivo: "test" } });
    expect(await productos.cambiarEstado([1], ["publicado"], "archivado", auditoria)).toEqual([1]);
    expect(await nombres({ q: "belmont" })).toEqual([]);
    expect(await repo().obtenerFicha(1, RM)).toBeNull();
    // Idempotente: lo que ya no esta en "publicado" no se vuelve a tocar ni auditar.
    expect(await productos.cambiarEstado([1], ["publicado"], "archivado", auditoria)).toEqual([]);
    expect(await productos.cambiarEstado([1], ["archivado", "borrador"], "publicado", auditoria)).toEqual([1]);
    expect(await nombres({ q: "belmont" })).toEqual(["Aceite vegetal maravilla"]);
    const [n] = await consultar<{ n: number }>(db(), sql`SELECT COUNT(*) AS n FROM auditoria_log WHERE entidad_id = 1 AND JSON_EXTRACT(datos_despues, '$.motivo') = 'test'`);
    expect(Number(n!.n)).toBe(2);
  });

  it("2026-12-12: filtro sin imagen y seleccion por categoria del catalogo maestro", async () => {
    const productos = new DrizzleProductoRepository(db());
    await db().execute(sql`UPDATE producto SET imagenes = JSON_ARRAY(JSON_OBJECT('url', 'https://cdn.test/a.jpg', 'es_principal', true, 'orden', 0)) WHERE id = 2`);
    const sin = await productos.listar({ sinImagen: true, pagina: 1, tamano: 100 });
    expect(sin.items.map((p) => p.id)).not.toContain(2);
    expect(sin.items.every((p) => p.nImagenes === 0)).toBe(true);
    const todas = await productos.listar({ pagina: 1, tamano: 100 });
    expect(sin.total).toBe(todas.total - 1);
    const sel = await productos.fichasPorSeleccion({ estado: "archivado", categoriaIds: [4] }, 100);
    expect(sel.map((f) => f.id).sort()).toEqual([14, 15]);
    expect((await productos.fichasPorSeleccion({ estado: "publicado", sinImagen: true }, 100)).map((f) => f.id)).not.toContain(2);
  });

  it("2026-12-12: sin stock para el minimo de compra no sale en el listado, la busqueda ni el resumen; la ficha la sigue trayendo", async () => {
    // Bebida cola: una sola oferta visible (la otra esta pausada). Sin cajas, el producto desaparece.
    // (Antes era la palta; Frutas y verduras salio del seed en la integracion del 12-12.)
    const [cola] = await consultar<{ id: number }>(db(), sql`SELECT id FROM producto WHERE nombre = 'Bebida cola'`);
    const antes = await repo().resumen();
    await db().execute(sql`UPDATE oferta SET cajas_disponibles = 0 WHERE producto_id = ${cola!.id}`);
    expect(await nombres({})).not.toContain("Bebida cola");
    expect(await nombres({ q: "cola" })).toEqual([]);
    const despues = await repo().resumen();
    const total = (r: typeof antes) => r.productosPorCategoria.reduce((s, c) => s + c.productos, 0);
    expect(total(despues)).toBe(total(antes) - 1);
    // La ficha sigue trayendo la oferta (el carro la necesita); el ecommerce la marca "Sin stock".
    expect((await repo().obtenerFicha(cola!.id, RM))?.ofertas.length).toBeGreaterThan(0);

    // Con menos cajas que el minimo de compra tampoco se puede comprar; sin cifra de stock (NULL) no hay tope.
    await db().execute(sql`UPDATE oferta SET cajas_disponibles = 2, minimo_compra = 3 WHERE producto_id = ${cola!.id}`);
    expect(await nombres({ q: "cola" })).toEqual([]);
    await db().execute(sql`UPDATE oferta SET cajas_disponibles = NULL WHERE producto_id = ${cola!.id}`);
    expect(await nombres({ q: "cola" })).toEqual(["Bebida cola"]);
  });

  it("una categoria oculta saca sus productos del listado y de la ficha", async () => {
    await db().execute(sql`UPDATE categoria SET estado = 'oculta' WHERE id = 8`);
    expect(await nombres({ q: "aceite" })).toEqual([]);
    expect(await repo().obtenerFicha(1, RM)).toBeNull();
  });

  it("ficha: categoria con padre, ofertas visibles por precio y datos del proveedor", async () => {
    const f = await repo().obtenerFicha(1, RM);
    expect(f).toMatchObject({
      sku: "ACE-0001", precioReferencia: 12990, contenido: 5,
      categoria: { id: 8, nombre: "Aceites", padre: { id: 1, nombre: "Abarrotes" } }
    });
    // Ordenadas por precio por unidad: la caja de Los Andes es mas cara, pero el bidon sale mas barato (KAN-212).
    expect(f!.ofertas.map((o) => [o.precioUnitario, o.unidadesPorCaja, o.proveedor.id])).toEqual([[49960, 4, ORG.losAndes], [38670, 3, ORG.valleCentral]]);
    expect(f!.ofertas[0]!.proveedor).toEqual({
      id: ORG.losAndes, nombre: "Los Andes Food Service", entregasATiempoPct: 96.5, despachoGratisDesde: 150000, costoDespacho: 4990,
      zona: { comuna: "Quilicura", region: "Metropolitana de Santiago" }
    });
    expect(await repo().obtenerFicha(99999, RM)).toBeNull();
  });

  it("tarifa de despacho: la de la comuna si existe, si no la de la region; null si no despacha ahi", async () => {
    await db().execute(sql`INSERT INTO proveedor_cobertura (proveedor_id, comuna_id, region_codigo, costo_despacho) VALUES (${ORG.losAndes}, 5, '13', 1990)`);
    const costo = async (regionCodigo: string, comunaId: number | null) =>
      (await repo().obtenerFicha(1, { regionCodigo, comunaId }))!.ofertas.map((o) => o.proveedor.costoDespacho);
    expect(await costo("13", 5)).toEqual([1990, 5990]);
    expect(await costo("13", 7)).toEqual([4990, 5990]);
    expect(await costo("05", null)).toEqual([12990, null]);
  });

  it("resumen: proveedores activos y productos visibles por categoria, igual que el listado", async () => {
    const r = await repo().resumen();
    expect(r.proveedoresActivos).toBe(3); // Las Palmas esta en revision
    expect(r.productosPorCategoria.reduce((s, c) => s + c.productos, 0)).toBe((await repo().listar(filtros())).total);
    expect(r.productosPorCategoria.find((c) => c.categoriaId === 8)?.productos).toBe(2); // Aceites
  });

  it("zona de la organizacion desde su direccion", async () => {
    expect(await repo().zonaDeOrganizacion(ORG.elFogon)).toEqual({ regionCodigo: "13", comunaId: 20 });
    expect(await repo().zonaDeOrganizacion(99999)).toBeNull();
  });
});
