import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import type { RegistroAuditoria } from "@cotizapp/domain";
import { consultar } from "../src/db/client.js";
import { DrizzleInventarioRepository } from "../src/repositories/inventario.repository.js";
import { describeDb } from "./db.js";

// Inventario del proveedor (KAN-230) contra el MySQL local con el seed. Todo
// corre dentro de la transaccion de describeDb (las del repositorio son
// SAVEPOINT) y se revierte. Los Andes (2) ofrece el aceite (producto 1,
// oferta 1, cupo 40); la orden CM-10011 (id 11, pagada) le compro a Valle
// Central (3) una caja de arroz (3) y una de lentejas (4).
const LOS_ANDES = 2;
const VALLE = 3;
const USUARIO_LOS_ANDES = 4;
const ACEITE = 1;

const auditoriaDe = (usuarioId: number | null) => (mov: { id: number; tipo: string; cantidad: number }, antes: number): RegistroAuditoria => ({
  usuarioId,
  entidad: "inventario_movimiento",
  entidadId: mov.id,
  accion: "crear",
  datosAntes: { cajas: antes },
  datosDespues: { tipo: mov.tipo, cantidad: mov.cantidad }
});

describeDb("DrizzleInventarioRepository", (db) => {
  const repo = () => new DrizzleInventarioRepository(db());
  const nuevo = (o: Partial<{ proveedorId: number; productoId: number; tipo: "entrada" | "venta_local" | "ajuste" | "venta_cotizapp"; ordenId: number | null; usuarioId: number | null }> = {}) => ({
    proveedorId: LOS_ANDES, productoId: ACEITE, tipo: "entrada" as const, usuarioId: USUARIO_LOS_ANDES, nota: null, ordenId: null, ...o
  });

  it("busca por EAN (el exacto primero) y no encuentra lo que no esta en el catalogo", async () => {
    await db().execute(sql`UPDATE producto SET ean = '0012345678905' WHERE id = 15`);
    expect((await repo().buscarProductoPorCodigo(["012345678905", "0012345678905"]))?.id).toBe(15);
    expect(await repo().buscarProductoPorCodigo(["7800000000000"])).toBeNull();
    expect(await repo().buscarProductoPorCodigo([])).toBeNull();
  });

  it("registrar crea la fila de stock, guarda el movimiento con signo y su auditoria en la misma transaccion", async () => {
    const e = await repo().registrarMovimiento(nuevo(), () => 12, auditoriaDe(USUARIO_LOS_ANDES));
    expect(e).toMatchObject({ productoId: ACEITE, producto: "Aceite vegetal maravilla", tipo: "entrada", cantidad: 12, cajasResultantes: 12, ordenId: null });
    expect(e.usuario).not.toBeNull();
    expect(e.creadoEn).toBeInstanceOf(Date);
    const v = await repo().registrarMovimiento(nuevo({ tipo: "venta_local" }), (s) => (expect(s).toBe(12), -5), auditoriaDe(USUARIO_LOS_ANDES));
    expect(v).toMatchObject({ cantidad: -5, cajasResultantes: 7 });
    const [aud] = await consultar<{ n: number }>(db(), sql`SELECT COUNT(*) AS n FROM auditoria_log WHERE entidad = 'inventario_movimiento' AND entidad_id IN (${e.id}, ${v.id})`);
    expect(Number(aud!.n)).toBe(2);

    const fila = await repo().fila(LOS_ANDES, (await repo().buscarProducto(ACEITE))!);
    expect(fila).toMatchObject({ cajas: 7, reservadas: 0, cupoLibre: 7, oferta: { id: 1, cajasDisponibles: 40, estado: "publicada" }, diferencia: 33 });
    expect(fila.actualizadoEn).toBeInstanceOf(Date);
    expect((await repo().listarMovimientos(LOS_ANDES, { limite: 10 })).map((m) => m.cantidad)).toEqual([-5, 12]);
  });

  it("si calcular lanza no queda nada escrito (ni la fila de stock nueva)", async () => {
    await expect(repo().registrarMovimiento(nuevo({ tipo: "venta_local" }), () => { throw new Error("sin stock"); }, auditoriaDe(USUARIO_LOS_ANDES))).rejects.toThrow("sin stock");
    const [n] = await consultar<{ n: number }>(db(), sql`SELECT COUNT(*) AS n FROM inventario_stock WHERE proveedor_id = ${LOS_ANDES}`);
    expect(Number(n!.n)).toBe(0);
    expect(await repo().listarStock(LOS_ANDES)).toEqual([]);
  });

  it("aislamiento: el stock y los movimientos son de cada proveedor", async () => {
    await repo().registrarMovimiento(nuevo(), () => 3, auditoriaDe(USUARIO_LOS_ANDES));
    expect((await repo().listarStock(LOS_ANDES)).map((s) => [s.producto.id, s.cajas])).toEqual([[ACEITE, 3]]);
    expect(await repo().listarStock(VALLE)).toEqual([]);
    expect(await repo().listarMovimientos(VALLE, { limite: 10 })).toEqual([]);
    // Valle Central tambien ofrece el aceite: su fila trae SU oferta, no la de Los Andes.
    const filaValle = await repo().fila(VALLE, (await repo().buscarProducto(ACEITE))!);
    expect(filaValle.cajas).toBeNull();
    expect(filaValle.oferta?.id).not.toBe(1);
  });

  it("las cajas de ordenes por pagar cuentan como reservadas", async () => {
    await repo().registrarMovimiento(nuevo({ proveedorId: VALLE, productoId: 3, usuarioId: null }), () => 10, auditoriaDe(null));
    const arroz = (await repo().buscarProducto(3))!;
    expect((await repo().fila(VALLE, arroz)).reservadas).toBe(0);
    await db().execute(sql`UPDATE orden SET estado = 'pendiente_pago', estado_pago = 'autorizado' WHERE id = 11`);
    expect(await repo().fila(VALLE, arroz)).toMatchObject({ cajas: 10, reservadas: 1, cupoLibre: 9 });
  });

  it("ventas Cotizapp pendientes: solo productos con inventario, de ordenes pagadas, sin repetir", async () => {
    expect(await repo().ventasCotizappPendientes(11)).toEqual([]);
    await repo().registrarMovimiento(nuevo({ proveedorId: VALLE, productoId: 3, usuarioId: null }), () => 10, auditoriaDe(null));
    expect(await repo().ventasCotizappPendientes(11)).toEqual([{ proveedorId: VALLE, productoId: 3, cajas: 1 }]);
    await repo().registrarMovimiento(nuevo({ proveedorId: VALLE, productoId: 3, tipo: "venta_cotizapp", ordenId: 11, usuarioId: null }), () => -1, auditoriaDe(null));
    expect(await repo().ventasCotizappPendientes(11)).toEqual([]);
    // El UNIQUE impide descontar dos veces la misma venta.
    await expect(
      repo().registrarMovimiento(nuevo({ proveedorId: VALLE, productoId: 3, tipo: "venta_cotizapp", ordenId: 11, usuarioId: null }), () => -1, auditoriaDe(null))
    ).rejects.toThrow();
  });
});
