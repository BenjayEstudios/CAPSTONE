import type {
  MovimientoInventarioDto,
  ProductoInventarioDto,
  StockInventarioDto,
  TipoMovimientoInventario
} from "../dtos/inventario.dto.js";
import type { RegistroAuditoria } from "./proveedor.repository.js";

export interface NuevoMovimientoInventario {
  proveedorId: number;
  productoId: number;
  tipo: TipoMovimientoInventario;
  /** null = lo registra el sistema (venta_cotizapp). */
  usuarioId: number | null;
  nota: string | null;
  ordenId: number | null;
}

/** Cajas de un producto vendidas por Cotizapp en una orden, para un proveedor. */
export interface VentaCotizappPendiente {
  proveedorId: number;
  productoId: number;
  cajas: number;
}

// Puerto del modulo de inventario (KAN-230). Todo se filtra por la
// organizacion proveedora: nunca se lee ni se escribe el inventario de otra.
export interface InventarioRepository {
  /** Producto del catalogo maestro con alguno de esos codigos (EAN); prefiere el primero. */
  buscarProductoPorCodigo(codigos: string[]): Promise<ProductoInventarioDto | null>;
  buscarProducto(id: number): Promise<ProductoInventarioDto | null>;
  /** Stock, reservas y cupo de un producto del proveedor (cajas = null si no esta en su inventario). */
  fila(proveedorId: number, producto: ProductoInventarioDto): Promise<StockInventarioDto>;
  /** Los productos del inventario del proveedor, por nombre. */
  listarStock(proveedorId: number): Promise<StockInventarioDto[]>;
  /** Del mas nuevo al mas viejo. */
  listarMovimientos(proveedorId: number, f: { productoId?: number; limite: number }): Promise<MovimientoInventarioDto[]>;
  /**
   * En UNA transaccion: crea en 0 la fila de stock si no existe, la bloquea,
   * llama a `calcular` con el stock actual (devuelve la variacion con signo;
   * si lanza, no se escribe nada), aplica la variacion, inserta el movimiento
   * y su fila de auditoria_log.
   */
  registrarMovimiento(
    m: NuevoMovimientoInventario,
    calcular: (stockActual: number) => number,
    auditoria: (mov: MovimientoInventarioDto, cajasAntes: number) => RegistroAuditoria
  ): Promise<MovimientoInventarioDto>;
  /**
   * Cajas pagadas de una orden por (proveedor, producto), solo de los
   * productos que ese proveedor tiene en su inventario y que todavia no
   * tienen su movimiento venta_cotizapp de esa orden.
   */
  ventasCotizappPendientes(ordenId: number): Promise<VentaCotizappPendiente[]>;
}
