import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import type {
  InventarioRepository,
  MovimientoInventarioDto,
  NuevoMovimientoInventario,
  ProductoInventarioDto,
  RegistroAuditoria,
  StockInventarioDto,
  VentaCotizappPendiente
} from "@cotizapp/domain";
import { consultar, type DbClient } from "../db/client.js";
import { auditoriaLog } from "../db/schema/auditoria-log.schema.js";
import { inventarioMovimiento } from "../db/schema/inventario-movimiento.schema.js";
import { inventarioStock } from "../db/schema/inventario-stock.schema.js";
import { oferta } from "../db/schema/oferta.schema.js";
import { producto } from "../db/schema/producto.schema.js";
import { usuario } from "../db/schema/usuario.schema.js";

const columnasProducto = {
  id: producto.id,
  sku: producto.sku,
  ean: producto.ean,
  nombre: producto.nombre,
  marca: producto.marca,
  formato: producto.formato,
  unidad: producto.unidad,
  estado: producto.estado
};

// Cajas de ordenes por pagar (siguen en bodega, pero ya comprometidas): las
// del carro confirmado, cuyo pago no se aprobo todavia (KAN-226 mantiene la
// reserva si el pago se rechaza, para reintentar).
const reservadas = sql<number>`COALESCE((
  SELECT SUM(ol.cantidad) FROM orden_linea ol
  JOIN orden_envio oe ON oe.id = ol.orden_envio_id
  JOIN orden r ON r.id = oe.orden_id
  WHERE ol.oferta_id = ${oferta.id} AND r.estado = 'pendiente_pago' AND oe.estado <> 'cancelado'
), 0)`.mapWith(Number);

type FilaStock = {
  producto: ProductoInventarioDto;
  cajas: number | null;
  actualizadoEn: Date | null;
  ofertaId: number | null;
  ofertaEstado: "borrador" | "publicada" | "pausada" | null;
  cajasDisponibles: number | null;
  unidadesPorCaja: number | null;
  reservadas: number;
};

function aStock(f: FilaStock): StockInventarioDto {
  const cupoLibre = f.cajas === null ? null : Math.max(0, f.cajas - f.reservadas);
  const ofertaDto =
    f.ofertaId === null || f.ofertaEstado === null
      ? null
      : { id: f.ofertaId, estado: f.ofertaEstado, cajasDisponibles: f.cajasDisponibles, unidadesPorCaja: f.unidadesPorCaja };
  const diferencia = ofertaDto && ofertaDto.cajasDisponibles !== null && cupoLibre !== null ? ofertaDto.cajasDisponibles - cupoLibre : null;
  return { producto: f.producto, cajas: f.cajas, reservadas: f.reservadas, cupoLibre, actualizadoEn: f.actualizadoEn, oferta: ofertaDto, diferencia };
}

// Implementacion Drizzle/MySQL del puerto InventarioRepository (KAN-230).
export class DrizzleInventarioRepository implements InventarioRepository {
  constructor(private readonly db: DbClient) {}

  async buscarProductoPorCodigo(codigos: string[]): Promise<ProductoInventarioDto | null> {
    if (!codigos.length) return null;
    const filas = await this.db.select(columnasProducto).from(producto).where(inArray(producto.ean, codigos));
    for (const c of codigos) {
      const f = filas.find((p) => p.ean === c);
      if (f) return f;
    }
    return null;
  }

  async buscarProducto(id: number): Promise<ProductoInventarioDto | null> {
    const [p] = await this.db.select(columnasProducto).from(producto).where(eq(producto.id, id)).limit(1);
    return p ?? null;
  }

  // Desde producto: trae la fila aunque el producto no este en el inventario (cajas null).
  private consultaStock(proveedorId: number) {
    return this.db
      .select({
        producto: columnasProducto,
        cajas: inventarioStock.cajas,
        actualizadoEn: inventarioStock.actualizadoEn,
        ofertaId: oferta.id,
        ofertaEstado: oferta.estado,
        cajasDisponibles: oferta.cajasDisponibles,
        unidadesPorCaja: oferta.unidadesPorCaja,
        reservadas
      })
      .from(producto)
      .leftJoin(inventarioStock, and(eq(inventarioStock.productoId, producto.id), eq(inventarioStock.proveedorId, proveedorId)))
      .leftJoin(oferta, and(eq(oferta.productoId, producto.id), eq(oferta.proveedorId, proveedorId)));
  }

  async fila(proveedorId: number, p: ProductoInventarioDto): Promise<StockInventarioDto> {
    const [f] = await this.consultaStock(proveedorId).where(eq(producto.id, p.id)).limit(1);
    return aStock(f ?? { producto: p, cajas: null, actualizadoEn: null, ofertaId: null, ofertaEstado: null, cajasDisponibles: null, unidadesPorCaja: null, reservadas: 0 });
  }

  async listarStock(proveedorId: number): Promise<StockInventarioDto[]> {
    const filas = await this.consultaStock(proveedorId)
      .where(eq(inventarioStock.proveedorId, proveedorId))
      .orderBy(asc(producto.nombre), asc(producto.id));
    return filas.map(aStock);
  }

  private consultaMovimientos(db: DbClient, where: SQL) {
    return db
      .select({
        id: inventarioMovimiento.id,
        productoId: inventarioMovimiento.productoId,
        producto: producto.nombre,
        tipo: inventarioMovimiento.tipo,
        cantidad: inventarioMovimiento.cantidad,
        cajasResultantes: inventarioMovimiento.cajasResultantes,
        nota: inventarioMovimiento.nota,
        ordenId: inventarioMovimiento.ordenId,
        usuario: usuario.nombre,
        creadoEn: inventarioMovimiento.creadoEn
      })
      .from(inventarioMovimiento)
      .innerJoin(producto, eq(producto.id, inventarioMovimiento.productoId))
      .leftJoin(usuario, eq(usuario.id, inventarioMovimiento.usuarioId))
      .where(where);
  }

  async listarMovimientos(proveedorId: number, f: { productoId?: number; limite: number }): Promise<MovimientoInventarioDto[]> {
    const cond: SQL[] = [eq(inventarioMovimiento.proveedorId, proveedorId)];
    if (f.productoId) cond.push(eq(inventarioMovimiento.productoId, f.productoId));
    return this.consultaMovimientos(this.db, and(...cond) as SQL)
      .orderBy(desc(inventarioMovimiento.creadoEn), desc(inventarioMovimiento.id))
      .limit(f.limite);
  }

  async registrarMovimiento(
    m: NuevoMovimientoInventario,
    calcular: (stockActual: number) => number,
    auditoria: (mov: MovimientoInventarioDto, cajasAntes: number) => RegistroAuditoria
  ): Promise<MovimientoInventarioDto> {
    return this.db.transaction(async (t) => {
      const tx = t as unknown as DbClient;
      const delProducto = and(eq(inventarioStock.proveedorId, m.proveedorId), eq(inventarioStock.productoId, m.productoId));
      // El primer movimiento de un producto lo agrega al inventario (en 0).
      await tx
        .insert(inventarioStock)
        .values({ proveedorId: m.proveedorId, productoId: m.productoId, cajas: 0 })
        .onDuplicateKeyUpdate({ set: { id: sql`id` } });
      const [s] = await tx.select({ id: inventarioStock.id, cajas: inventarioStock.cajas }).from(inventarioStock).where(delProducto).for("update");
      const antes = s!.cajas;
      const variacion = calcular(antes);
      const despues = antes + variacion;
      if (despues < 0) throw new Error(`El stock quedaria negativo (${despues})`);
      await tx.update(inventarioStock).set({ cajas: despues, actualizadoEn: sql`CURRENT_TIMESTAMP` }).where(eq(inventarioStock.id, s!.id));
      const [{ id }] = await tx
        .insert(inventarioMovimiento)
        .values({ ...m, cantidad: variacion, cajasResultantes: despues })
        .$returningId();
      const [mov] = await this.consultaMovimientos(tx, eq(inventarioMovimiento.id, id)).limit(1);
      await tx.insert(auditoriaLog).values(auditoria(mov!, antes));
      return mov!;
    });
  }

  async ventasCotizappPendientes(ordenId: number): Promise<VentaCotizappPendiente[]> {
    const filas = await consultar<{ proveedorId: number; productoId: number; cajas: string | number }>(
      this.db,
      sql`
        SELECT oe.proveedor_id AS proveedorId, ol.producto_id AS productoId, SUM(ol.cantidad) AS cajas
        FROM orden_linea ol
        JOIN orden_envio oe ON oe.id = ol.orden_envio_id
        JOIN orden r ON r.id = oe.orden_id
        JOIN inventario_stock s ON s.proveedor_id = oe.proveedor_id AND s.producto_id = ol.producto_id
        WHERE oe.orden_id = ${ordenId} AND r.estado_pago = 'pagado' AND oe.estado <> 'cancelado'
          AND NOT EXISTS (
            SELECT 1 FROM inventario_movimiento m
            WHERE m.orden_id = ${ordenId} AND m.tipo = 'venta_cotizapp'
              AND m.proveedor_id = oe.proveedor_id AND m.producto_id = ol.producto_id
          )
        GROUP BY oe.proveedor_id, ol.producto_id
        ORDER BY oe.proveedor_id, ol.producto_id`
    );
    return filas.map((f) => ({ proveedorId: Number(f.proveedorId), productoId: Number(f.productoId), cajas: Number(f.cajas) }));
  }
}
