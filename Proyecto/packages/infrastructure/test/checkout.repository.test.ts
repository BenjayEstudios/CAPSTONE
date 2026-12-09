import { expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { DrizzleAnaliticaRepository } from "../src/repositories/analitica.repository.js";
import { DrizzleCarroRepository } from "../src/repositories/carro.repository.js";
import { DrizzleComunaRepository } from "../src/repositories/comuna.repository.js";
import { DrizzleOfertaRepository } from "../src/repositories/oferta.repository.js";
import { DrizzleOrdenRepository } from "../src/repositories/orden.repository.js";
import { DrizzleProveedorRepository } from "../src/repositories/proveedor.repository.js";
import { consultar } from "../src/db/client.js";
import { orden } from "../src/db/schema/orden.schema.js";
import { tipoTarjetaWebpay, WebpayPlus } from "../src/pagos/webpay-plus.js";
import { describeDb } from "./db.js";

// Checkout y pago (KAN-95) contra el seed. Cada test corre en una
// transaccion que db.ts revierte.
const ORG = { losAndes: 2, valleCentral: 3, frigoSur: 4, elFogon: 6 };

describeDb("Checkout: opciones de entrega, comunas y pago de la orden", (db) => {
  it("opcionesEntrega: la direccion de El Fogon y solo los puntos de retiro activos de los proveedores pedidos", async () => {
    const o = await new DrizzleCarroRepository(db()).opcionesEntrega(ORG.elFogon, [ORG.losAndes, ORG.valleCentral]);
    expect(o.direcciones).toEqual([
      expect.objectContaining({ calle: "Av. Irarrázaval", numero: "3450", complemento: "Local 2", comuna: "Ñuñoa", region: "Metropolitana de Santiago" })
    ]);
    expect(o.puntosRetiro).toEqual([
      { id: 1, proveedorId: ORG.losAndes, nombre: "Bodega Quilicura", horario: expect.any(String), direccion: "Av. Presidente Eduardo Frei Montalva 9650, Bodega 12, Quilicura" }
    ]);
    expect((await new DrizzleCarroRepository(db()).opcionesEntrega(ORG.elFogon, [])).puntosRetiro).toEqual([]);
  });

  it("opcionesEntrega (KAN-109): las zonas de despacho de los proveedores pedidos y la region de cada direccion", async () => {
    const o = await new DrizzleCarroRepository(db()).opcionesEntrega(ORG.elFogon, [ORG.losAndes, ORG.valleCentral]);
    expect(o.direcciones[0]).toMatchObject({ regionCodigo: "13" });
    const [esperado] = await consultar<{ n: number }>(db(), sql`SELECT COUNT(*) AS n FROM proveedor_cobertura WHERE proveedor_id IN (${ORG.losAndes}, ${ORG.valleCentral})`);
    expect(o.coberturas).toHaveLength(Number(esperado!.n));
    expect(o.coberturas).toContainEqual({ proveedorId: ORG.losAndes, comunaId: null, regionCodigo: "13", costoDespacho: expect.any(Number), plazoHoras: expect.any(Number) });
    expect(o.coberturas.every((c) => c.proveedorId === ORG.losAndes || c.proveedorId === ORG.valleCentral)).toBe(true);
    expect((await new DrizzleCarroRepository(db()).opcionesEntrega(ORG.elFogon, [])).coberturas).toEqual([]);
  });

  it("comunas: todas, con su region, ordenadas por region y nombre", async () => {
    const comunas = await new DrizzleComunaRepository(db()).listar();
    const [{ total }] = await consultar<{ total: number }>(db(), sql`SELECT COUNT(*) AS total FROM comuna`);
    expect(comunas).toHaveLength(Number(total));
    expect(comunas.find((c) => c.nombre === "Ñuñoa")).toEqual({ id: expect.any(Number), nombre: "Ñuñoa", regionCodigo: "13", regionNombre: "Metropolitana de Santiago" });
  });

  it("detalle de la orden (KAN-96): el envio con retiro trae su punto; el despacho, null; el listado no lo trae", async () => {
    const repo = new DrizzleOrdenRepository(db());
    const [{ id }] = await consultar<{ id: number }>(
      db(),
      sql`SELECT MIN(orden_id) AS id FROM orden_envio WHERE modalidad = 'retiro' AND punto_retiro_id = 2`
    );
    const oc = await repo.buscarPorId(id, { tipo: "todas" });
    const retiro = oc!.envios.find((e) => e.modalidad === "retiro")!;
    expect(retiro.puntoRetiro).toEqual({ id: 2, nombre: "Planta Renca", horario: "Lun a Vie 07:30-16:00", direccion: "Av. Jorge Hirmas 2440, Renca" });
    for (const e of oc!.envios.filter((x) => x.modalidad === "despacho")) expect(e.puntoRetiro).toBeNull();
    const { items } = await repo.listar({ alcance: { tipo: "todas" }, pagina: 1, tamano: 100 });
    expect(items.find((o) => o.orden.id === id)!.envios.every((e) => e.puntoRetiro === undefined)).toBe(true);
  });

  it("detalle de la orden (KAN-99): cada envio trae la calificacion del comprador, o null", async () => {
    const repo = new DrizzleOrdenRepository(db());
    const [{ envio }] = await consultar<{ envio: number }>(db(), sql`SELECT MIN(orden_envio_id) AS envio FROM calificacion`);
    const [{ ordenId, puntaje }] = await consultar<{ ordenId: number; puntaje: number }>(
      db(),
      sql`SELECT e.orden_id AS ordenId, c.puntaje FROM orden_envio e JOIN calificacion c ON c.orden_envio_id = e.id WHERE e.id = ${envio}`
    );
    const oc = await repo.buscarPorId(ordenId, { tipo: "todas" });
    expect(oc!.envios.find((e) => e.id === envio)!.calificacion).toMatchObject({ puntaje, creadaEn: expect.any(Date) });
    const [{ sinCalificar }] = await consultar<{ sinCalificar: number }>(
      db(),
      sql`SELECT MIN(e.orden_id) AS sinCalificar FROM orden_envio e LEFT JOIN calificacion c ON c.orden_envio_id = e.id WHERE c.id IS NULL`
    );
    const otra = await repo.buscarPorId(sinCalificar, { tipo: "todas" });
    expect(otra!.envios.some((e) => e.calificacion === null)).toBe(true);
  });

  it("pendientesProveedor (KAN-101): coincide con contar directo en SQL", async () => {
    const p = await new DrizzleAnaliticaRepository(db()).pendientesProveedor(ORG.losAndes, 20);
    const [esperado] = await consultar<{ publicadas: number; borradores: number; bajo: number; sinLiquidar: string; porDespachar: number; pendientes: string }>(
      db(),
      sql`SELECT
            (SELECT COUNT(*) FROM oferta WHERE proveedor_id = ${ORG.losAndes} AND estado = 'publicada') AS publicadas,
            (SELECT COUNT(*) FROM oferta WHERE proveedor_id = ${ORG.losAndes} AND estado = 'borrador') AS borradores,
            (SELECT COUNT(*) FROM oferta WHERE proveedor_id = ${ORG.losAndes} AND estado = 'publicada' AND cajas_disponibles <= 20) AS bajo,
            (SELECT COALESCE(SUM(subtotal + COALESCE(costo_despacho, 0) - comision_monto), 0) FROM orden_envio
              WHERE proveedor_id = ${ORG.losAndes} AND estado = 'entregado' AND liquidacion_id IS NULL) AS sinLiquidar,
            (SELECT COUNT(*) FROM orden_envio oe JOIN orden o ON o.id = oe.orden_id
              WHERE oe.proveedor_id = ${ORG.losAndes} AND oe.estado = 'por_despachar' AND o.estado_pago = 'pagado') AS porDespachar,
            (SELECT COALESCE(SUM(monto_neto), 0) FROM liquidacion WHERE proveedor_id = ${ORG.losAndes} AND estado = 'pendiente') AS pendientes`
    );
    expect(p.ofertasPublicadas).toBe(Number(esperado!.publicadas));
    expect(p.ofertasBorrador).toBe(Number(esperado!.borradores));
    expect(p.stockBajo).toHaveLength(Number(esperado!.bajo));
    expect(p.stockBajo.every((s) => s.cajasDisponibles <= 20)).toBe(true);
    expect(p.entregadoSinLiquidar).toBe(Number(esperado!.sinLiquidar));
    expect(p.enviosPorDespachar).toBe(Number(esperado!.porDespachar));
    expect(p.liquidacionesPendientes).toBe(Number(esperado!.pendientes));
    expect(p.liquidacionesPendientes).toBeGreaterThan(0);
  });

  it("cobertura del proveedor (KAN-102): corte, despacho gratis y una zona por fila de proveedor_cobertura", async () => {
    const c = await new DrizzleProveedorRepository(db()).cobertura(ORG.losAndes);
    const [esperado] = await consultar<{ zonas: number; corte: string | null }>(
      db(),
      sql`SELECT (SELECT COUNT(*) FROM proveedor_cobertura WHERE proveedor_id = ${ORG.losAndes}) AS zonas,
                 (SELECT TIME_FORMAT(hora_corte, '%H:%i') FROM organizacion WHERE id = ${ORG.losAndes}) AS corte`
    );
    expect(c.zonas).toHaveLength(Number(esperado!.zonas));
    expect(c.horaCorte).toBe(esperado!.corte);
    expect(c.zonas.find((z) => z.regionCodigo === "13")).toMatchObject({ comunaId: null, region: "Metropolitana de Santiago", costoDespacho: 4990 });
    expect(c.ofreceDespacho).toBe(true);
  });

  it("mis ofertas traen contenido y tope del producto, y su historial con quien cambio (KAN-103)", async () => {
    const repo = new DrizzleOfertaRepository(db());
    const { items } = await repo.listarDeProveedor(ORG.losAndes, { pagina: 1, tamano: 100 });
    const aceite = items.find((o) => o.productoId === 1)!;
    expect(aceite.producto).toMatchObject({ contenido: 5, topeSobreReferenciaPct: expect.any(Number) });
    const [{ total }] = await consultar<{ total: number }>(db(), sql`SELECT COUNT(*) AS total FROM oferta_precio_historial WHERE oferta_id = ${aceite.id}`);
    const h = await repo.historial(aceite.id, 20);
    expect(h).toHaveLength(Math.min(20, Number(total)));
    expect(h[0]).toMatchObject({ precioNuevo: expect.any(Number), cambiadoPor: expect.any(String), cambiadoEn: expect.any(Date) });
  });

  it("comparacion (KAN-104, KAN-212): posicion, total y mas bajo POR UNIDAD coinciden con las ofertas visibles", async () => {
    const lista = await new DrizzleOfertaRepository(db()).comparacion(ORG.losAndes);
    const [{ publicadas }] = await consultar<{ publicadas: number }>(
      db(),
      sql`SELECT COUNT(*) AS publicadas FROM oferta WHERE proveedor_id = ${ORG.losAndes} AND estado = 'publicada'`
    );
    expect(lista).toHaveLength(Number(publicadas));
    for (const c of lista) {
      const visibles = await consultar<{ precio: number; unidades: number | null }>(
        db(),
        sql`SELECT o.precio_unitario AS precio, o.unidades_por_caja AS unidades
            FROM oferta o JOIN organizacion org ON org.id = o.proveedor_id
            WHERE o.producto_id = ${c.productoId} AND o.estado = 'publicada' AND org.estado = 'activa'`
      );
      const porUnidad = visibles.map((v) => Number(v.precio) / (v.unidades && v.unidades > 0 ? v.unidades : 1));
      const mio = c.miPrecio / c.unidadesPorCaja;
      const minimo = Math.min(...porUnidad);
      expect([c.total, c.posicion]).toEqual([visibles.length, porUnidad.filter((x) => x < mio).length + 1]);
      expect(c.precioMasBajoPorUnidad).toBe(Math.round(minimo));
      expect(c.precioMasBajo).toBe(c.posicion === 1 ? c.miPrecio : Math.round(minimo * c.unidadesPorCaja));
      expect(c.diferencia).toBe(c.miPrecio - c.precioMasBajo);
      expect(c.diferenciaPorUnidad).toBe(c.miPrecioPorUnidad - c.precioMasBajoPorUnidad);
    }
    // Hay al menos un producto donde Los Andes no es el mas barato.
    expect(lista.some((c) => c.posicion > 1 && c.diferencia > 0)).toBe(true);
  });

  it("comparacion (KAN-213): el seed deja a Los Andes con la harina sobre el umbral y la posta justo en el borde", async () => {
    const lista = await new DrizzleOfertaRepository(db()).comparacion(ORG.losAndes);
    const de = (productoId: number) => lista.find((c) => c.productoId === productoId)!;
    // Harina (5): $22.490 contra $20.990 de Valle Central; umbral max($1.000, 5 % = $1.049) -> alerta.
    expect(de(5)).toMatchObject({ miPrecioPorUnidad: 22490, precioMasBajoPorUnidad: 20990, diferenciaPorUnidad: 1500, posicion: 2, total: 2 });
    // Posta negra (12): $12.490 contra $11.490 de FrigoSur; $1.000 = umbral -> sin alerta.
    expect(de(12)).toMatchObject({ miPrecioPorUnidad: 12490, precioMasBajoPorUnidad: 11490, diferenciaPorUnidad: 1000 });
    // Ninguna otra oferta de Los Andes pasa los $1.000 por unidad sobre el mas barato.
    expect(lista.filter((c) => c.diferenciaPorUnidad > 1000).map((c) => c.productoId)).toEqual([5]);
  });

  it("comparacion (KAN-212): el aceite de Valle Central tiene la caja mas barata pero no la unidad", async () => {
    const aceite = (lista: Awaited<ReturnType<DrizzleOfertaRepository["comparacion"]>>) => lista.find((c) => c.productoId === 1)!;
    // Los Andes: caja de 4 a $49.960 ($12.490 c/u). Valle Central: caja de 3 a $38.670 ($12.890 c/u).
    expect(aceite(await new DrizzleOfertaRepository(db()).comparacion(ORG.losAndes))).toMatchObject({
      miPrecio: 49960, unidadesPorCaja: 4, posicion: 1, total: 2, precioMasBajo: 49960, diferencia: 0, miPrecioPorUnidad: 12490, diferenciaPorUnidad: 0
    });
    expect(aceite(await new DrizzleOfertaRepository(db()).comparacion(ORG.valleCentral))).toMatchObject({
      miPrecio: 38670, unidadesPorCaja: 3, posicion: 2, total: 2, precioMasBajo: 37470, diferencia: 1200,
      miPrecioPorUnidad: 12890, precioMasBajoPorUnidad: 12490, diferenciaPorUnidad: 400
    });
  });

  it("productos disponibles traen el contenido del formato (KAN-102)", async () => {
    const { items } = await new DrizzleOfertaRepository(db()).productosDisponibles(ORG.losAndes, { pagina: 1, tamano: 50 });
    expect(items.length).toBeGreaterThan(0);
    for (const p of items) expect(p.contenido === null || typeof p.contenido === "number").toBe(true);
    expect(items.some((p) => typeof p.contenido === "number" && p.contenido > 0)).toBe(true);
  });

  it("ventasDeProveedor (KAN-105): solo los envios del proveedor de ordenes pagadas, con lineas, cajas, monto y comuna", async () => {
    const repo = new DrizzleOrdenRepository(db());
    const r = await repo.ventasDeProveedor({ proveedorId: ORG.losAndes, pagina: 1, tamano: 100 });
    const esperado = await consultar<{ envioId: number; folio: string; lineas: number; cajas: string; monto: number; estado: string; comuna: string | null }>(
      db(),
      sql`SELECT oe.id AS envioId, o.codigo AS folio, oe.estado,
                 (SELECT COUNT(*) FROM orden_linea l WHERE l.orden_envio_id = oe.id) AS lineas,
                 (SELECT SUM(l.cantidad) FROM orden_linea l WHERE l.orden_envio_id = oe.id) AS cajas,
                 oe.subtotal + COALESCE(oe.costo_despacho, 0) AS monto,
                 (SELECT c.nombre FROM direccion d JOIN comuna c ON c.id = d.comuna_id
                   WHERE d.id = COALESCE(oe.direccion_entrega_id, (SELECT pr.direccion_id FROM punto_retiro pr WHERE pr.id = oe.punto_retiro_id))) AS comuna
          FROM orden_envio oe JOIN orden o ON o.id = oe.orden_id
          WHERE oe.proveedor_id = ${ORG.losAndes} AND o.estado <> 'pendiente_pago'
          ORDER BY o.id DESC, oe.id DESC`
    );
    expect(r.total).toBe(esperado.length);
    expect(r.items.map((v) => ({ envioId: v.envioId, folio: v.folio, lineas: v.lineas, cajas: v.cajas, monto: v.monto, estado: v.estado, comuna: v.comuna }))).toEqual(
      esperado.map((e) => ({ ...e, lineas: Number(e.lineas), cajas: Number(e.cajas) }))
    );
    expect(r.items.every((v) => v.fecha instanceof Date && v.cliente.length > 0)).toBe(true);
    expect(Object.values(r.conteo).reduce((t, n) => t + n, 0)).toBe(r.total);

    const entregados = await repo.ventasDeProveedor({ proveedorId: ORG.losAndes, estado: "entregado", pagina: 1, tamano: 2 });
    expect(entregados.items).toHaveLength(Math.min(2, r.conteo.entregado ?? 0));
    expect(entregados.items.every((v) => v.estado === "entregado")).toBe(true);
    expect(entregados.total).toBe(r.conteo.entregado ?? 0);
    expect(entregados.conteo).toEqual(r.conteo);
  });

  it("clientesDeProveedor (KAN-106): compradores con ordenes pagadas o esperando pago, con conteos y monto del proveedor", async () => {
    const r = await new DrizzleOrdenRepository(db()).clientesDeProveedor(ORG.losAndes, { pagina: 1, tamano: 50 });
    const esperado = await consultar<{ organizacionId: number; ordenes: number; pendientes: number; monto: string }>(
      db(),
      sql`SELECT o.organizacion_id AS organizacionId,
                 COUNT(DISTINCT CASE WHEN o.estado NOT IN ('pendiente_pago', 'reembolsada') THEN o.id END) AS ordenes,
                 COUNT(DISTINCT CASE WHEN o.estado = 'pendiente_pago' AND o.estado_pago <> 'fallido' THEN o.id END) AS pendientes,
                 COALESCE(SUM(CASE WHEN o.estado NOT IN ('pendiente_pago', 'reembolsada') AND oe.estado <> 'cancelado'
                                   THEN oe.subtotal + COALESCE(oe.costo_despacho, 0) END), 0) AS monto
          FROM orden_envio oe JOIN orden o ON o.id = oe.orden_id
          WHERE oe.proveedor_id = ${ORG.losAndes} AND (o.estado <> 'pendiente_pago' OR o.estado_pago <> 'fallido')
          GROUP BY o.organizacion_id`
    );
    const porId = <T extends { organizacionId: number }>(l: T[]) => [...l].sort((a, b) => a.organizacionId - b.organizacionId);
    expect(r.total).toBe(esperado.length);
    expect(porId(r.items.map((c) => ({ organizacionId: c.organizacionId, ordenes: c.ordenes, pendientes: c.pendientes, monto: c.monto })))).toEqual(
      porId(esperado.map((e) => ({ organizacionId: e.organizacionId, ordenes: Number(e.ordenes), pendientes: Number(e.pendientes), monto: Number(e.monto) })))
    );
    // De la que mas compro a la que menos.
    expect(r.items.map((c) => c.monto)).toEqual([...r.items.map((c) => c.monto)].sort((a, b) => b - a));
    const fogon = r.items.find((c) => c.organizacionId === ORG.elFogon)!;
    expect(fogon).toMatchObject({ rut: "76111222-8", comuna: "Ñuñoa", email: "compras@elfogon.test" });
    expect(fogon.primeraCompra!.getTime()).toBeLessThanOrEqual(fogon.ultimaCompra!.getTime());
    expect(await new DrizzleOrdenRepository(db()).clientesDeProveedor(ORG.losAndes, { pagina: 2, tamano: 1 })).toMatchObject({ total: r.total, items: [r.items[1]] });
  });

  it("registrarResultadoPago: aprueba una orden pendiente una sola vez y la encuentra por su token", async () => {
    const repo = new DrizzleOrdenRepository(db());
    const [{ id }] = await consultar<{ id: number }>(db(), sql`SELECT MIN(id) AS id FROM orden`);
    const token = "tok-prueba";
    await db().update(orden).set({ estado: "pendiente_pago", estadoPago: "autorizado", medioPago: null, pagadoEn: null }).where(eq(orden.id, id));
    await repo.registrarInicioPago(id, token);
    expect((await repo.buscarPorReferenciaPasarela(token))?.id).toBe(id);
    expect(await repo.buscarPorReferenciaPasarela("no-existe")).toBeNull();

    const auditoria = { usuarioId: null, entidad: "orden", entidadId: id, accion: "editar" as const, datosAntes: null, datosDespues: { operacion: "prueba_pago", token } };
    expect(await repo.registrarResultadoPago(id, { aprobado: true, medioPago: "tarjeta", referencia: token }, auditoria)).toBe(true);
    const o = await repo.buscarPorReferenciaPasarela(token);
    expect(o).toMatchObject({ estado: "pagada", estadoPago: "pagado", medioPago: "tarjeta" });
    expect(o?.pagadoEn).toBeInstanceOf(Date);
    // Un retorno repetido no la vuelve a tocar.
    expect(await repo.registrarResultadoPago(id, { aprobado: false, medioPago: "tarjeta", referencia: token }, auditoria)).toBe(false);
    expect((await repo.buscarPorReferenciaPasarela(token))?.estadoPago).toBe("pagado");
  });
});

it("WebpayPlus: crea la transaccion y confirma con las cabeceras de Transbank", async () => {
  const llamadas: Array<{ url: string; init: RequestInit }> = [];
  const respuestas = [
    { token: "01ab", url: "https://webpay3gint.transbank.cl/webpayserver/initTransaction" },
    { status: "AUTHORIZED", response_code: 0, amount: 80150, buy_order: "CM-90012", session_id: "orden-12", authorization_code: "1213", payment_type_code: "VD", installments_number: 0, card_detail: { card_number: "6623" } }
  ];
  const fetchFalso = (async (url: string, init: RequestInit) => {
    llamadas.push({ url, init });
    return new Response(JSON.stringify(respuestas.shift()), { status: 200 });
  }) as unknown as typeof fetch;
  const w = new WebpayPlus({ codigoComercio: "597055555532", apiKey: "secreto", baseUrl: "https://webpay3gint.transbank.cl", fetch: fetchFalso });

  expect(await w.iniciar({ ordenCompra: "CM-90012", sesionId: "orden-12", monto: 80150, urlRetorno: "http://api/pagos/webpay/retorno" })).toEqual({
    token: "01ab", url: "https://webpay3gint.transbank.cl/webpayserver/initTransaction"
  });
  expect(llamadas[0]!.url).toBe("https://webpay3gint.transbank.cl/rswebpaytransaction/api/webpay/v1.2/transactions");
  expect(llamadas[0]!.init.method).toBe("POST");
  expect(llamadas[0]!.init.headers).toMatchObject({ "Tbk-Api-Key-Id": "597055555532", "Tbk-Api-Key-Secret": "secreto" });
  expect(JSON.parse(String(llamadas[0]!.init.body))).toEqual({ buy_order: "CM-90012", session_id: "orden-12", amount: 80150, return_url: "http://api/pagos/webpay/retorno" });

  expect(await w.confirmar("01ab")).toEqual({
    aprobado: true, ordenCompra: "CM-90012", sesionId: "orden-12", monto: 80150, codigoAutorizacion: "1213", codigoRespuesta: 0,
    tipoTarjeta: "debito", ultimosDigitos: "6623", cuotas: 0
  });
  expect(llamadas[1]!.init.method).toBe("PUT");
  expect(llamadas[1]!.url).toMatch(/\/transactions\/01ab$/);
});

it("WebpayPlus.urlFormulario: el formulario del ambiente, y despues el que devolvio Transbank", async () => {
  const w = new WebpayPlus({
    codigoComercio: "x", apiKey: "y", baseUrl: "https://webpay3gint.transbank.cl/",
    fetch: (async () => new Response(JSON.stringify({ token: "01ab", url: "https://otro.transbank.cl/webpayserver/initTransaction" }), { status: 200 })) as unknown as typeof fetch
  });
  expect(w.urlFormulario()).toBe("https://webpay3gint.transbank.cl/webpayserver/initTransaction");
  await w.iniciar({ ordenCompra: "CM-1", sesionId: "orden-1", monto: 1000, urlRetorno: "http://api/pagos/webpay/retorno" });
  expect(w.urlFormulario()).toBe("https://otro.transbank.cl/webpayserver/initTransaction");
});

it("WebpayPlus: rechazo (response_code distinto de 0) no lanza; un error HTTP si", async () => {
  const una = (cuerpo: unknown, status = 200) => (async () => new Response(JSON.stringify(cuerpo), { status })) as unknown as typeof fetch;
  const base = { codigoComercio: "x", apiKey: "y", baseUrl: "https://w" };
  const rechazo = await new WebpayPlus({ ...base, fetch: una({ status: "FAILED", response_code: -1, amount: 1000 }) }).confirmar("t");
  expect(rechazo).toMatchObject({ aprobado: false, codigoRespuesta: -1 });
  await expect(new WebpayPlus({ ...base, fetch: una({ error_message: "Invalid value for parameter: token" }, 422) }).confirmar("t")).rejects.toThrow(
    "Webpay 422: Invalid value for parameter: token"
  );
  expect([tipoTarjetaWebpay("VD"), tipoTarjetaWebpay("VP"), tipoTarjetaWebpay("VN"), tipoTarjetaWebpay(undefined)]).toEqual(["debito", "prepago", "credito", null]);
});
