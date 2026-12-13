import { expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { DrizzleAnaliticaRepository } from "../src/repositories/analitica.repository.js";
import { consultar } from "../src/db/client.js";
import { orden } from "../src/db/schema/orden.schema.js";
import { eventoAnalitico } from "../src/db/schema/evento-analitico.schema.js";
import { describeDb } from "./db.js";

const LOS_ANDES = 2;
const LAS_PALMAS = 5;
const RANGO = { desde: new Date("2026-09-01T00:00:00Z"), hasta: new Date("2026-11-01T00:00:00Z") };

describeDb("DrizzleAnaliticaRepository", (db) => {
  const repo = () => new DrizzleAnaliticaRepository(db());

  it("ventasPorSemana: una fila por semana del rango, con los montos de las ordenes del seed", async () => {
    const semanas = await repo().ventasPorSemana(LOS_ANDES, RANGO);
    // Calculado a mano desde seedOrdenes: subtotal de los envios de Los
    // Andes por semana (lunes, hora de Chile, KAN-218) de orden.creada_en; la del 21-sep no tuvo.
    // Precio por caja x cajas (KAN-212): p. ej. CM-10003 = 113.880 + 25.900 +
    // 2 x 13.080 = 165.940, con despacho gratis por pasar los $150.000.
    expect(semanas.map((s) => [s.semana, s.envios, s.ventas, s.despacho])).toEqual([
      ["2026-08-31", 1, 165940, 0],
      ["2026-09-07", 1, 125860, 0],
      ["2026-09-14", 1, 84520, 4990],
      ["2026-09-21", 0, 0, 0],
      ["2026-09-28", 1, 47300, 4990],
      ["2026-10-05", 1, 168220, 0],
      ["2026-10-12", 1, 163840, 0],
      ["2026-10-19", 1, 79080, 0],
      ["2026-10-26", 0, 0, 0]
    ]);
    for (const s of semanas) expect(s.neto).toBe(s.ventas + s.despacho - s.comision);
    expect(semanas.find((s) => s.semana === "2026-10-05")!.comision).toBe(13458);
  });

  it("ventasPorProducto: ranking por monto y suma igual al total de la semana", async () => {
    const productos = await repo().ventasPorProducto(LOS_ANDES, RANGO, 3);
    expect(productos).toEqual([
      // "unidades" suma la cantidad de las lineas, que va en cajas (KAN-212).
      { productoId: 2, nombre: "Aceite de oliva extra virgen", unidades: 2, ventas: 227760 },
      { productoId: 1, nombre: "Aceite vegetal maravilla", unidades: 4, ventas: 199840 },
      { productoId: 11, nombre: "Huevos blancos extra", unidades: 4, ventas: 158160 }
    ]);
    const todos = await repo().ventasPorProducto(LOS_ANDES, RANGO, 100);
    const semanas = await repo().ventasPorSemana(LOS_ANDES, RANGO);
    expect(todos.reduce((a, p) => a + p.ventas, 0)).toBe(semanas.reduce((a, s) => a + s.ventas, 0));
    expect(await repo().ventasPorProducto(LAS_PALMAS, RANGO)).toEqual([]);
  });

  it("embudoPorProducto: coincide con contar los eventos directamente", async () => {
    const embudo = await repo().embudoPorProducto(LOS_ANDES, RANGO);
    expect(embudo).toHaveLength(13); // ofertas de Los Andes en el seed

    const aceite = embudo.find((e) => e.productoId === 1)!;
    const [esperado] = await consultar<{ vistas: number; clicks: number; conversiones: string }>(
      db(),
      sql`SELECT
            (SELECT COUNT(*) FROM evento_analitico WHERE tipo_evento = 'vista_producto' AND producto_id = 1) AS vistas,
            (SELECT COUNT(*) FROM evento_analitico e JOIN oferta o ON o.id = e.oferta_id WHERE o.proveedor_id = ${LOS_ANDES} AND o.producto_id = 1) AS clicks,
            (SELECT SUM(e.convirtio) FROM evento_analitico e JOIN oferta o ON o.id = e.oferta_id WHERE o.proveedor_id = ${LOS_ANDES} AND o.producto_id = 1) AS conversiones`
    );
    expect(aceite).toMatchObject({ vistas: esperado!.vistas, clicks: esperado!.clicks, conversiones: Number(esperado!.conversiones) });
    expect(aceite.vistas).toBeGreaterThan(0);
    expect(aceite.tasaClick).toBeCloseTo(aceite.clicks / aceite.vistas, 4);
    for (const e of embudo) expect(e.conversiones).toBeLessThanOrEqual(e.clicks);
  });

  it("kpisPlataforma: totales de las 11 ordenes pagadas y de los eventos del rango", async () => {
    const kpis = await repo().kpisPlataforma(RANGO);
    expect(kpis).toMatchObject({ ordenes: 11, gmv: 2439320, ticketPromedio: Math.round(2439320 / 11), proveedoresConVentas: 3, clientesConCompras: 2 });

    const [esperado] = await consultar<{ comisiones: string; eventos: number; sinResultados: string }>(
      db(),
      // Los eventos se cuentan dentro de RANGO (en UTC, como se guardan), igual
      // que kpisPlataforma: asi no falla por eventos que deja el uso local de la app.
      sql`SELECT (SELECT SUM(comision_total) FROM orden) AS comisiones,
                 (SELECT COUNT(*) FROM evento_analitico
                   WHERE creado_en >= '2026-09-01 00:00:00' AND creado_en < '2026-11-01 00:00:00') AS eventos,
                 (SELECT SUM(resultados = 0) FROM evento_analitico
                   WHERE tipo_evento = 'busqueda' AND creado_en >= '2026-09-01 00:00:00' AND creado_en < '2026-11-01 00:00:00') AS sinResultados`
    );
    expect(kpis.comisiones).toBe(Number(esperado!.comisiones));
    expect(kpis.vistas + kpis.clicks + kpis.busquedas).toBe(esperado!.eventos);
    expect(kpis.busquedasSinResultados).toBe(Number(esperado!.sinResultados));
    expect(kpis.tasaConversion).toBeCloseTo(kpis.conversiones / kpis.clicks, 4);
    // KAN-220: embudo completo, todas las tasas sobre los mismos conteos.
    expect(kpis.tasaClick).toBeCloseTo(kpis.clicks / kpis.vistas, 4);
    expect(kpis.tasaVistaConversion).toBeCloseTo(kpis.conversiones / kpis.vistas, 4);
  });

  it("los limites del rango se comparan en UTC, igual que como se guardan las fechas", async () => {
    // Si el rango se pasara en hora local, en Chile quedaria corrido 3-4 h y
    // la orden no caeria en su propio minuto.
    const [o1] = await db().select({ creadaEn: orden.creadaEn }).from(orden).where(eq(orden.id, 1));
    const kpis = await repo().kpisPlataforma({ desde: o1!.creadaEn, hasta: new Date(o1!.creadaEn.getTime() + 60 * 1000) });
    expect(kpis.ordenes).toBe(1);
  });

  it("terminosSinResultados: los huecos del catalogo, mas buscados primero", async () => {
    const terminos = await repo().terminosSinResultados(RANGO);
    expect(terminos.map((t) => t.termino).sort()).toEqual(["harina integral", "leche sin lactosa", "levadura", "mantequilla"]);
    const veces = terminos.map((t) => t.veces);
    expect(veces).toEqual([...veces].sort((a, b) => b - a));
  });

  it("resumenBusquedas (KAN-223): busquedas del rango y las sin resultado, que suman lo mismo que los terminos", async () => {
    const resumen = await repo().resumenBusquedas(RANGO);
    const [esperado] = await consultar<{ busquedas: number; sinResultados: string }>(
      db(),
      sql`SELECT COUNT(*) AS busquedas, SUM(resultados = 0) AS sinResultados FROM evento_analitico WHERE tipo_evento = 'busqueda'`
    );
    expect(resumen).toEqual({ busquedas: esperado!.busquedas, sinResultados: Number(esperado!.sinResultados) });
    expect(resumen.sinResultados).toBeGreaterThan(0);
    const terminos = await repo().terminosSinResultados(RANGO, 100);
    expect(terminos.reduce((t, x) => t + x.veces, 0)).toBe(resumen.sinResultados);
    const vacio = { desde: new Date("2025-01-06T00:00:00Z"), hasta: new Date("2025-01-13T00:00:00Z") };
    expect(await repo().resumenBusquedas(vacio)).toEqual({ busquedas: 0, sinResultados: 0 });
  });

  it("las subconsultas del embudo y los terminos usan los indices compuestos y podan particiones", async () => {
    type Plan = { key: string; partitions: string; type: string; Extra: string | null };
    const plan = async (q: ReturnType<typeof sql>) => (await consultar<Plan>(db(), sql`EXPLAIN ${q}`))[0]!;
    const quincena = sql`creado_en >= '2026-10-01' AND creado_en < '2026-10-15'`;

    const vistas = await plan(sql`SELECT COUNT(*) FROM evento_analitico WHERE producto_id = 1 AND tipo_evento = 'vista_producto' AND ${quincena}`);
    expect(vistas).toMatchObject({ key: "ix_evento_analitico_producto_id", partitions: "p202610" });
    expect(vistas.Extra).toMatch(/Using index/);

    const conversiones = await plan(sql`SELECT COUNT(*) FROM evento_analitico WHERE oferta_id = 1 AND convirtio = 1 AND ${quincena}`);
    expect(conversiones).toMatchObject({ key: "ix_evento_analitico_oferta_id", partitions: "p202610" });
    expect(conversiones.Extra).toMatch(/Using index/);

    const terminos = await plan(sql`SELECT termino FROM evento_analitico WHERE tipo_evento = 'busqueda' AND resultados = 0 AND ${quincena}`);
    expect(terminos).toMatchObject({ key: "ix_evento_analitico_tipo_evento", partitions: "p202610" });

    // Migracion 0004: el rango de fechas es un range scan dentro del indice.
    expect(terminos).toMatchObject({ type: "range" });
    const clicks = await plan(sql`SELECT COUNT(*) FROM evento_analitico WHERE oferta_id = 1 AND ${quincena}`);
    expect(clicks).toMatchObject({ key: "ix_evento_analitico_oferta_id", partitions: "p202610", type: "range" });
    const ventas = await plan(
      sql`SELECT COUNT(*), SUM(total) FROM orden WHERE estado_pago = 'pagado' AND creada_en >= '2026-10-01' AND creada_en < '2026-10-08'`
    );
    expect(ventas).toMatchObject({ key: "ix_orden_estado_pago", type: "range" });
  });

  it("un rango sin datos devuelve ceros y tasas null", async () => {
    // Lunes a lunes en hora de Chile (enero: UTC-3): exactamente una semana.
    const vacio = { desde: new Date("2025-01-06T03:00:00Z"), hasta: new Date("2025-01-13T03:00:00Z") };
    expect(await repo().kpisPlataforma(vacio)).toMatchObject({
      ordenes: 0, gmv: 0, ticketPromedio: null, tasaClick: null, tasaConversion: null, tasaVistaConversion: null
    });
    expect(await repo().ventasPorSemana(LOS_ANDES, vacio)).toEqual([
      { semana: "2025-01-06", envios: 0, ventas: 0, despacho: 0, comision: 0, neto: 0 }
    ]);
  });

  it("ventasPorSemana agrupa por semana de Chile: una venta del domingo 23:30 de Chile cae en esa semana, no en la siguiente", async () => {
    // Domingo 2026-10-25 23:30 en Chile (UTC-3) = lunes 2026-10-26 02:30 UTC.
    const [{ id }] = await consultar<{ id: number }>(
      db(),
      sql`SELECT o.id FROM orden o JOIN orden_envio e ON e.orden_id = o.id WHERE e.proveedor_id = ${LOS_ANDES} AND o.estado_pago = 'pagado' AND e.estado <> 'cancelado' ORDER BY o.id LIMIT 1`
    );
    await db().update(orden).set({ creadaEn: new Date("2026-10-26T02:30:00Z") }).where(eq(orden.id, Number(id)));
    const rango = { desde: new Date("2026-10-19T03:00:00Z"), hasta: new Date("2026-11-02T03:00:00Z") };
    const semanas = await repo().ventasPorSemana(LOS_ANDES, rango);
    expect(semanas.map((s) => s.semana)).toEqual(["2026-10-19", "2026-10-26"]);
    expect(semanas[0]!.envios).toBeGreaterThan(0);
    expect(semanas[1]!.envios).toBe(0);
  });

  it("embudoPorProducto (KAN-107): las cajas vendidas por producto suman lo mismo que ventasPorProducto", async () => {
    const embudo = await repo().embudoPorProducto(LOS_ANDES, RANGO);
    const ventas = await repo().ventasPorProducto(LOS_ANDES, RANGO, 100);
    for (const v of ventas) {
      const cajas = embudo.filter((e) => e.productoId === v.productoId).reduce((t, e) => t + e.cajasVendidas, 0);
      expect(cajas, v.nombre).toBe(v.unidades);
    }
    expect(embudo.every((e) => e.ofertaId > 0 && ["borrador", "publicada", "pausada"].includes(e.estadoOferta))).toBe(true);
  });

  it("stockDelMes (KAN-107): ofertas publicadas; las cajas del inicio del mes salen del ultimo cambio anterior al mes", async () => {
    const [arroz] = await consultar<{ id: number }>(db(), sql`SELECT id FROM oferta WHERE proveedor_id = ${LOS_ANDES} AND producto_id = 3`);
    await db().execute(sql`INSERT INTO oferta_precio_historial (oferta_id, cajas_anteriores, cajas_nuevas, cambiado_en)
                           VALUES (${arroz!.id}, 45, 77, '2026-10-15 10:00:00'), (${arroz!.id}, 77, 99, '2026-11-05 10:00:00')`);
    const stock = await repo().stockDelMes(LOS_ANDES, new Date("2026-11-01T00:00:00Z"));
    const esperado = await consultar<{ id: number; cajasDisponibles: number; cajasIniciales: number | null }>(
      db(),
      sql`SELECT id, cajas_disponibles AS cajasDisponibles, cajas_iniciales AS cajasIniciales FROM oferta WHERE proveedor_id = ${LOS_ANDES} AND estado = 'publicada'`
    );
    expect(stock).toHaveLength(esperado.length);
    for (const e of esperado) {
      const fila = stock.find((x) => x.ofertaId === e.id)!;
      expect(fila.cajasDisponibles).toBe(e.cajasDisponibles);
      expect(fila.cajasInicioMes).toBe(e.id === arroz!.id ? 77 : e.cajasIniciales);
    }
  });

  it("potencialesPorComuna (KAN-107): vieron con sesion iniciada y le compraron el producto a otro, por comuna de entrega", async () => {
    // En el seed, El Fogon (Ñuñoa) y Dulce Hogar (Las Condes) miran productos
    // de Los Andes y tambien les compran a Valle Central y FrigoSur.
    expect(await repo().potencialesPorComuna(LOS_ANDES, RANGO)).toEqual([
      { comunaId: 14, comuna: "Las Condes", region: "Metropolitana de Santiago", clientes: 1, cubre: true },
      { comunaId: 20, comuna: "Ñuñoa", region: "Metropolitana de Santiago", clientes: 1, cubre: true }
    ]);
    // Las Palmas cubre otras comunas.
    expect((await repo().potencialesPorComuna(LAS_PALMAS, RANGO)).every((p) => !p.cubre)).toBe(true);
    // Una vista anonima no se puede ligar a una compra: sin usuario en sus eventos, Dulce Hogar no cuenta.
    await db().execute(sql`UPDATE evento_analitico SET usuario_id = NULL
                           WHERE usuario_id IN (SELECT id FROM usuario WHERE organizacion_id = 7)`);
    expect((await repo().potencialesPorComuna(LOS_ANDES, RANGO)).map((p) => p.comuna)).toEqual(["Ñuñoa"]);
  });

  // KAN-241. Enero de 2027 (particion vacia): solo cuentan estos eventos.
  // Los Andes cubre las regiones 05 y 13 completas.
  it("terminosSinResultadosEnCobertura: solo comunas cubiertas; sin comuna usa la de la organizacion del comprador", async () => {
    const ENERO = { desde: new Date("2027-01-01T00:00:00Z"), hasta: new Date("2027-02-01T00:00:00Z") };
    const ev = (termino: string, extra: { comunaId?: number; usuarioId?: number; resultados?: number } = {}) => ({
      tipoEvento: "busqueda" as const, sesionId: "kan241-0000-0000-0000-000000000001", termino, resultados: 0,
      creadoEn: new Date("2027-01-10T12:00:00Z"), ...extra
    });
    await db().insert(eventoAnalitico).values([
      ev("levadura", { comunaId: 20 }), ev("levadura", { comunaId: 20 }),
      ev("levadura", { comunaId: 34 }),
      ev("levadura", { comunaId: 36 }), // Concepcion (08): no la cubre
      ev("mantequilla", { usuarioId: 8 }), // El Fogon, sin comuna en el evento: su direccion es Nunoa
      ev("sin donde"), // anonimo y sin comuna: no se cuenta
      ev("aceite", { comunaId: 20, resultados: 2 }) // con resultados
    ]);
    const r = await repo().terminosSinResultadosEnCobertura(LOS_ANDES, ENERO, 10);
    expect(r.map((t) => [t.termino, t.veces, t.comunas.length])).toEqual([["levadura", 3, 2], ["mantequilla", 1, 1]]);
    expect(r[0]!.comunas[0]).toBe("Ñuñoa");
    expect(r[1]!.comunas).toEqual(["Ñuñoa"]);
    expect(await repo().terminosSinResultadosEnCobertura(LOS_ANDES, ENERO, 1)).toHaveLength(1);
  });

  it("vocabularioDeMisCategorias: categorias de mis ofertas, su padre y los productos en ellas", async () => {
    const v = await repo().vocabularioDeMisCategorias(LOS_ANDES);
    expect(v).toContainEqual({ categoria: "Leches y cremas", texto: "Leches y cremas" });
    expect(v).toContainEqual({ categoria: "Leches y cremas", texto: "Leche entera" });
    expect(v).toContainEqual({ categoria: "Abarrotes", texto: "Abarrotes" }); // padre de Aceites
  });
});
