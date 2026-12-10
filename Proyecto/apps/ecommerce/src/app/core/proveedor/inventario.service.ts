import { inject, Injectable } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../api/api.client";

// Modulo de inventario del proveedor (KAN-230, plan Empresa en vista previa).
// Mismas formas que StockInventarioDto y MovimientoInventarioDto de
// @cotizapp/domain (las fechas llegan como texto ISO).

export type TipoMovimiento = "entrada" | "venta_local" | "venta_cotizapp" | "ajuste";
export type TipoMovimientoManual = Exclude<TipoMovimiento, "venta_cotizapp">;

export interface ProductoInventario {
  id: number;
  sku: string;
  ean: string | null;
  nombre: string;
  marca: string | null;
  formato: string | null;
  unidad: "kg" | "L" | "unidad";
  estado: "borrador" | "publicado" | "archivado";
}

export interface StockInventario {
  producto: ProductoInventario;
  /** Cajas en bodega; null si el producto no esta en el inventario. */
  cajas: number | null;
  /** Cajas de ordenes por pagar: siguen en bodega pero ya estan comprometidas. */
  reservadas: number;
  /** cajas - reservadas: lo que puede ir al cupo. */
  cupoLibre: number | null;
  actualizadoEn: string | null;
  oferta: { id: number; estado: "borrador" | "publicada" | "pausada"; cajasDisponibles: number | null; unidadesPorCaja: number | null } | null;
  /** cupo - cupoLibre: > 0 es cupo sobre el stock real. null sin oferta o sin cifra. */
  diferencia: number | null;
}

export interface MovimientoInventario {
  id: number;
  productoId: number;
  producto: string;
  tipo: TipoMovimiento;
  /** Con signo. */
  cantidad: number;
  cajasResultantes: number;
  nota: string | null;
  ordenId: number | null;
  usuario: string | null;
  creadoEn: string;
}

@Injectable({ providedIn: "root" })
export class InventarioService {
  private readonly api = inject(ApiClient);

  listar(): Promise<{ items: StockInventario[] }> {
    return firstValueFrom(this.api.get("/inventario"));
  }

  /** Lo que leyo el lector (o se tipeo). 404 CODIGO_NO_ENCONTRADO si no esta en el catalogo maestro. */
  porCodigo(codigo: string): Promise<StockInventario> {
    return firstValueFrom(this.api.get(`/inventario/codigo/${encodeURIComponent(codigo)}`));
  }

  movimientos(limite = 30): Promise<{ items: MovimientoInventario[] }> {
    return firstValueFrom(this.api.get(`/inventario/movimientos?limite=${limite}`));
  }

  registrar(m: { productoId: number; tipo: TipoMovimientoManual; cantidad: number; nota?: string }): Promise<{ movimiento: MovimientoInventario; stock: StockInventario }> {
    return firstValueFrom(this.api.post("/inventario/movimientos", m));
  }

  /** Sin cajas = el cupo libre del inventario. */
  igualarCupo(productoId: number, cajas?: number): Promise<{ stock: StockInventario }> {
    return firstValueFrom(this.api.post(`/inventario/productos/${productoId}/igualar-cupo`, cajas === undefined ? {} : { cajas }));
  }
}
