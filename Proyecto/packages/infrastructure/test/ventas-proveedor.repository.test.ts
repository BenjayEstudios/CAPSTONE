import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { DrizzleOrdenRepository } from "../src/repositories/orden.repository.js";
import { consultar } from "../src/db/client.js";
import { describeDb } from "./db.js";

// Ordenes de venta del proveedor (2026-12-12) contra el seed: filtros,
// facetas, resumen del badge, extras del detalle y anulacion de lineas. Cada
// test corre en una transaccion que db.ts revierte.
describeDb("Ventas del proveedor: filtros, resumen, detalle y anulacion", (db) => {
  /** Un envio con al menos dos lineas, de una orden pagada. */
  async function envioConLineas() {
    const [fila] = await consultar<{ envioId: number; ordenId: number; proveedorId: number; organizacionId: number; codigo: string }>(
      db(),
      sql`SELECT e.id AS envioId, e.orden_id AS ordenId, e.proveedor_id AS proveedorId, o.organizacion_id AS organizacionId, o.codigo
          FROM orden_envio e JOIN orden o ON o.id = e.orden_id
          WHERE o.estado <> 'pendiente_pago' AND (SELECT COUNT(*) FROM orden_linea l WHERE l.orden_envio_id = e.id) >= 2
          ORDER BY e.id LIMIT 1`
    );
    return { envioId: Number(fila!.envioId), ordenId: Number(fila!.ordenId), proveedorId: Number(fila!.proveedorId), organizacionId: Number(fila!.organizacionId), codigo: fila!.codigo };
  }

  it("filtra por cliente, folio, busqueda y fecha; el conteo respeta los filtros; trae clienteId y facetas", async () => {
    const repo = new DrizzleOrdenRepository(db());
    const e = await envioConLineas();
    const base = { proveedorId: e.proveedorId, pagina: 1, tamano: 100 };
    const todas = await repo.ventasDeProveedor(base);
    expect(todas.items.length).toBeGreaterThan(0);

    const porCliente = await repo.ventasDeProveedor({ ...base, clienteId: e.organizacionId });
    expect(porCliente.items.length).toBeGreaterThan(0);
    expect(porCliente.items.every((v) => v.clienteId === e.organizacionId)).toBe(true);
    expect(Object.values(porCliente.conteo).reduce((t, n) => t + n, 0)).toBe(porCliente.total);

    const porFolio = await repo.ventasDeProveedor({ ...base, folio: e.codigo });
    expect(porFolio.items.map((v) => v.envioId)).toContain(e.envioId);

    const [{ producto }] = await consultar<{ producto: string }>(db(), sql`SELECT nombre_producto AS producto FROM orden_linea WHERE orden_envio_id = ${e.envioId} LIMIT 1`);
    const porProducto = await repo.ventasDeProveedor({ ...base, q: producto!.slice(0, 6) });
    expect(porProducto.items.map((v) => v.envioId)).toContain(e.envioId);

    const nada = await repo.ventasDeProveedor({ ...base, q: "zzz-no-existe-%_" });
    expect(nada).toMatchObject({ items: [], total: 0 });
    const futuro = await repo.ventasDeProveedor({ ...base, desde: new Date("2099-01-01T00:00:00Z") });
    expect(futuro.total).toBe(0);

    // Fechas en UTC (no en la hora local del proceso): pagada 2030-06-10 02:00 UTC.
    await db().execute(sql`UPDATE orden SET pagado_en = '2030-06-10 02:00:00' WHERE id = ${e.ordenId}`);
    const justo = await repo.ventasDeProveedor({ ...base, desde: new Date("2030-06-10T02:00:00Z"), hastaExclusivo: new Date("2030-06-10T02:00:01Z") });
    expect(justo.items.map((v) => v.envioId)).toContain(e.envioId);
    const despues = await repo.ventasDeProveedor({ ...base, desde: new Date("2030-06-10T02:00:01Z"), hastaExclusivo: new Date("2030-06-11T00:00:00Z") });
    expect(despues.items.map((v) => v.envioId)).not.toContain(e.envioId);

    const facetas = await repo.facetasVentas(e.proveedorId);
    expect(facetas.clientes.map((c) => c.id)).toContain(e.organizacionId);
    expect(facetas.comunas.length).toBeGreaterThan(0);
    const comuna = todas.items.find((v) => v.comuna)!.comuna!;
    const porComuna = await repo.ventasDeProveedor({ ...base, comuna });
    expect(porComuna.items.every((v) => v.comuna === comuna)).toBe(true);
  });

  it("resumen: cuenta por despachar y en preparacion, y la ultima venta es el mayor envio pagado", async () => {
    const repo = new DrizzleOrdenRepository(db());
    const e = await envioConLineas();
    const [{ pd, ep, ultimo }] = await consultar<{ pd: number; ep: number; ultimo: number }>(
      db(),
      sql`SELECT SUM(e.estado = 'por_despachar' AND o.estado <> 'reembolsada') AS pd, SUM(e.estado = 'en_preparacion' AND o.estado <> 'reembolsada') AS ep, MAX(e.id) AS ultimo
          FROM orden_envio e JOIN orden o ON o.id = e.orden_id WHERE e.proveedor_id = ${e.proveedorId} AND o.estado <> 'pendiente_pago'`
    );
    const r = await repo.resumenVentas(e.proveedorId);
    expect(r.porDespachar).toBe(Number(pd));
    expect(r.enPreparacion).toBe(Number(ep));
    expect(r.ultima?.envioId).toBe(Number(ultimo));
  });

  it("extras del detalle: cliente con contacto, documentos de la orden, cuantos envios tiene y su auditoria", async () => {
    const repo = new DrizzleOrdenRepository(db());
    const e = await envioConLineas();
    await repo.registrarAuditoria({ usuarioId: null, entidad: "orden_envio", entidadId: e.envioId, accion: "editar", datosAntes: null, datosDespues: { operacion: "correo_estado_envio", resultado: "ok" } });
    const x = await repo.extrasVenta(e.envioId);
    expect(x.cliente.organizacionId).toBe(e.organizacionId);
    expect(x.cliente.contactoEmail).toMatch(/@/);
    expect(x.enviosEnOrden).toBeGreaterThan(0);
    expect(x.eventos.at(-1)!.datosDespues).toMatchObject({ operacion: "correo_estado_envio" });
    for (const d of x.documentos) expect(d.ordenEnvioId === e.envioId || [33, 39].includes(d.tipoDte)).toBe(true);
  });

  it("anular lineas: marca las lineas, baja subtotal y comision, recalcula la orden y la lista ya no las cuenta", async () => {
    const repo = new DrizzleOrdenRepository(db());
    const e = await envioConLineas();
    let lineaId = 0;
    let comisionAntes = 0;
    await repo.anularLineas(e.envioId, async (c) => {
      const [primera, ...resto] = c.lineas;
      lineaId = primera!.id;
      comisionAntes = c.envio.comisionMonto;
      const subtotal = resto.reduce((t, l) => t + l.totalLinea, 0);
      return {
        lineasIds: [lineaId],
        motivo: "sin_stock",
        detalle: null,
        subtotal,
        comisionMonto: 0,
        comisionRestada: c.envio.comisionMonto,
        estadoEnvio: c.envio.estado,
        estadoOrden: c.orden.estado,
        auditoria: [{ usuarioId: null, entidad: "orden_envio", entidadId: c.envio.id, accion: "editar", datosAntes: null, datosDespues: { operacion: "anular_lineas" } }]
      };
    });
    const oc = await repo.buscarPorId(e.ordenId, { tipo: "proveedor", proveedorId: e.proveedorId });
    const envio = oc!.envios.find((x) => x.id === e.envioId)!;
    const anulada = envio.lineas.find((l) => l.id === lineaId)!;
    expect(anulada.motivoAnulacion).toBe("sin_stock");
    expect(anulada.anuladaEn).toBeInstanceOf(Date);
    expect(envio.comisionMonto).toBe(0);
    expect(comisionAntes).toBeGreaterThanOrEqual(0);
    const { items } = await repo.ventasDeProveedor({ proveedorId: e.proveedorId, folio: e.codigo, pagina: 1, tamano: 100 });
    const fila = items.find((v) => v.envioId === e.envioId)!;
    expect(fila.lineasAnuladas).toBe(1);
    expect(fila.monto).toBe(envio.subtotal + (envio.costoDespacho ?? 0));
  });
});
