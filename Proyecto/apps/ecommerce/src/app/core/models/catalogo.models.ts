// Contrato de /catalogo (apps/backend, KAN-145 y KAN-89).

export type Unidad = "kg" | "L" | "unidad";

export interface CategoriaConConteo {
  id: number;
  nombre: string;
  slug: string;
  productos: number;
  hijos: CategoriaConConteo[];
}

export interface ResumenCatalogo {
  proveedoresActivos: number;
  productosComparados: number;
  categorias: CategoriaConConteo[];
}

export interface ProductoCatalogo {
  id: number;
  sku: string;
  nombre: string;
  marca: string | null;
  formato: string | null;
  contenido: number | null;
  unidad: Unidad;
  categoriaId: number;
  imagenUrl: string | null;
  /** Precio de la caja mas barata y mas cara (KAN-212: el precio de la oferta es por caja). */
  precioDesde: number;
  precioHasta: number;
  /** Precio por unidad mas bajo y mas alto (caja / unidades por caja): lo que se compara. */
  precioPorUnidadDesde: number;
  precioPorUnidadHasta: number;
  ofertas: number;
  plazoMinHoras: number | null;
  /** El de menor precio por unidad. */
  proveedorMasBarato: { id: number; nombre: string };
}

export interface MarcaConConteo {
  marca: string;
  productos: number;
}

export interface PaginaCatalogo {
  items: ProductoCatalogo[];
  total: number;
  pagina: number;
  porPagina: number;
  marcas: MarcaConConteo[];
}

export type OrdenCatalogo = "relevancia" | "precio" | "diferencia" | "nombre";

/** Parametros de GET /catalogo/productos (todos opcionales). */
export interface FiltrosCatalogo {
  q?: string;
  categoriaId?: number;
  plazoMaxHoras?: number;
  maxMinimoCompra?: number;
  conRetiro?: boolean;
  marca?: string;
  orden?: OrdenCatalogo;
  pagina?: number;
  porPagina?: number;
}

// GET /catalogo/productos/:id (KAN-92): ficha con el comparador.
export interface OfertaFicha {
  id: number;
  /** Precio de una caja (KAN-212). La cantidad del carro va en cajas. */
  precioUnitario: number;
  /** precioUnitario / unidadesPorCaja, redondeado. */
  precioPorUnidad: number;
  /** Por kg, L o unidad de contenido, a partir del precio por unidad. */
  precioNormalizado: { valor: number; por: Unidad } | null;
  unidadesPorCaja: number | null;
  cajasDisponibles: number | null;
  /** En cajas. */
  minimoCompra: number | null;
  plazoHoras: number | null;
  modalidadEntrega: "despacho" | "retiro" | "ambos";
  notasCliente: string | null;
  proveedor: {
    id: number;
    nombre: string;
    entregasATiempoPct: number | null;
    despachoGratisDesde: number | null;
    costoDespacho: number | null;
    zona: { comuna: string; region: string } | null;
    calificacion: { promedio: number | null; cantidad: number };
  };
}

/** Origen y licencia de una foto ajena (KAN-222), p. ej. Open Food Facts (CC BY-SA). */
export interface AtribucionImagen {
  fuente: string;
  autor?: string | null;
  licencia: string;
  licenciaUrl?: string | null;
  urlFuente?: string | null;
}

export interface FichaProducto {
  id: number;
  sku: string;
  nombre: string;
  marca: string | null;
  formato: string | null;
  contenido: number | null;
  unidad: Unidad;
  categoriaId: number;
  imagenUrl: string | null;
  /** Atribucion de la imagen principal; null o ausente si la foto es propia. */
  imagenAtribucion?: AtribucionImagen | null;
  descripcion: string | null;
  precioReferencia: number | null;
  categoria: { id: number; nombre: string; padre: { id: number; nombre: string } | null };
  /** Ordenadas por precio unitario ascendente. */
  ofertas: OfertaFicha[];
}

export type OrigenVisita = "catalogo" | "busqueda" | "directo";
