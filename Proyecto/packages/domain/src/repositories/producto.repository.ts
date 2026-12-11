import type { Producto, ProductoEstado, ProductoImagen, ProductoListado, ResumenOfertas } from "../entities/producto.entity.js";
import type { RegistroAuditoria } from "./proveedor.repository.js";
import type { CrearProductoDto, ActualizarProductoDto } from "../dtos/producto.dto.js";

export interface FiltrosProductos {
  estado?: ProductoEstado;
  categoriaIds?: number[];
  q?: string;
  pagina: number;
  tamano: number;
}

export interface PaginaProductos {
  items: ProductoListado[];
  total: number;
}

export interface NuevoProducto extends Omit<CrearProductoDto, "estado"> {
  estado: ProductoEstado;
  creadoPor: number | null;
}

export type CambiosProducto = ActualizarProductoDto & { imagenes?: ProductoImagen[] };

// Puerto de persistencia de productos. Implementacion en @cotizapp/infrastructure.
export interface ProductoRepository {
  listar(filtros: FiltrosProductos): Promise<PaginaProductos>;
  /** Todo el catalogo con todos sus campos (para exportar a Excel), por id ascendente. */
  listarTodos(): Promise<Producto[]>;
  buscarPorId(id: number): Promise<Producto | null>;
  buscarPorSku(sku: string): Promise<Producto | null>;
  buscarPorEan(ean: string): Promise<Producto | null>;
  /**
   * Productos PUBLICADOS cuyo nombre o marca se parece al texto (FULLTEXT del
   * nombre, con cualquiera de las palabras, o LIKE de la marca), del mas al
   * menos relevante. Para asociar una fila de una lista de precios (KAN-236).
   */
  buscarCandidatos(texto: string, limite: number): Promise<Producto[]>;
  resumenOfertas(productoId: number): Promise<ResumenOfertas>;
  /** `auditoria` (si viene) se inserta en auditoria_log en la MISMA transaccion; recibe el producto creado. */
  crear(input: NuevoProducto, auditoria?: (creado: Producto) => RegistroAuditoria): Promise<Producto>;
  actualizar(id: number, cambios: CambiosProducto, auditoria?: RegistroAuditoria): Promise<Producto>;
}
