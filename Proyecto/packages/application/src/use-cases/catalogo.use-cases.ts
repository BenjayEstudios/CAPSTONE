import {
  fichaCatalogoQuerySchema,
  listarCatalogoQuerySchema,
  precioPorUnidad,
  unidadesDeCaja,
  type CalificacionRepository,
  type CatalogoRepository,
  type CategoriaConConteoDto,
  type CategoriaRepository,
  type FichaCatalogoDto,
  type PaginaCatalogoDto,
  type PrecioNormalizadoDto,
  type ResumenCatalogoDto,
  type ProductoUnidad,
  type ZonaComprador
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { validar } from "../validacion.js";

/** Region Metropolitana: la zona por defecto cuando no se conoce la del comprador. */
export const ZONA_POR_DEFECTO: ZonaComprador = { regionCodigo: "13", comunaId: null };

// GET /catalogo/productos (KAN-145): listado publico con busqueda y filtros.
// Filtrar por una categoria padre incluye sus subcategorias.
export function listarCatalogo(deps: { catalogoRepository: CatalogoRepository; categoriaRepository: CategoriaRepository }) {
  return async (input: unknown): Promise<PaginaCatalogoDto> => {
    const f = validar(listarCatalogoQuerySchema, input);
    let categoriaIds: number[] | undefined;
    if (f.categoriaId !== undefined) {
      const todas = await deps.categoriaRepository.listar();
      categoriaIds = [f.categoriaId, ...todas.filter((c) => c.padreId === f.categoriaId).map((c) => c.id)];
    }
    const { items, total, marcas } = await deps.catalogoRepository.listar({
      q: f.q,
      categoriaIds,
      plazoMaxHoras: f.plazoMaxHoras,
      maxUnidadesPorCaja: f.maxUnidadesPorCaja,
      maxMinimoCompra: f.maxMinimoCompra,
      conRetiro: f.conRetiro || undefined,
      marca: f.marca,
      orden: f.orden,
      pagina: f.pagina,
      porPagina: f.porPagina
    });
    return { items, total, pagina: f.pagina, porPagina: f.porPagina, marcas };
  };
}

// GET /catalogo/resumen (KAN-89): contadores del inicio y arbol de
// categorias activas con sus productos visibles. Una categoria de nivel 1
// cuenta sus productos propios mas los de sus hijas. Las categorias sin
// productos visibles se incluyen (con 0): el ecommerce decide si mostrarlas.
export function resumenCatalogo(deps: { catalogoRepository: CatalogoRepository; categoriaRepository: CategoriaRepository }) {
  return async (): Promise<ResumenCatalogoDto> => {
    const [{ proveedoresActivos, productosPorCategoria }, todas] = await Promise.all([
      deps.catalogoRepository.resumen(),
      deps.categoriaRepository.listar()
    ]);
    const conteo = new Map(productosPorCategoria.map((c) => [c.categoriaId, c.productos]));
    const activas = todas.filter((c) => c.estado === "activa").sort((a, b) => (a.orden ?? 999) - (b.orden ?? 999) || a.nombre.localeCompare(b.nombre));
    const nodo = (c: (typeof activas)[number], hijos: CategoriaConConteoDto[]): CategoriaConConteoDto => ({
      id: c.id,
      nombre: c.nombre,
      slug: c.slug,
      productos: (conteo.get(c.id) ?? 0) + hijos.reduce((s, h) => s + h.productos, 0),
      hijos
    });
    const categorias = activas
      .filter((c) => c.padreId === null)
      .map((raiz) => nodo(raiz, activas.filter((h) => h.padreId === raiz.id).map((h) => nodo(h, []))));
    const productosComparados = productosPorCategoria.reduce((s, c) => s + c.productos, 0);
    return { proveedoresActivos, productosComparados, categorias };
  };
}

/**
 * Precio por kg, L o unidad de contenido: precio de la caja / unidades por
 * caja / contenido, redondeado al peso (KAN-212). Un bidon de 5 L en caja de
 * 4 a $49.960 -> $2.498/L.
 */
export function precioNormalizado(
  precioCaja: number,
  unidadesPorCaja: number | null,
  contenido: number | null,
  unidad: ProductoUnidad
): PrecioNormalizadoDto | null {
  if (!contenido || contenido <= 0) return null;
  return { valor: Math.round(precioCaja / unidadesDeCaja(unidadesPorCaja) / contenido), por: unidad };
}

// GET /catalogo/productos/:id (KAN-145): ficha con el comparador. Las
// ofertas van por precio por unidad ascendente, no por precio de caja: dos
// proveedores pueden vender cajas de distinto tamano (KAN-212). Desempate:
// la caja mas barata y despues el id.
// organizacionId (opcional) = comprador logueado: su zona decide la tarifa
// de despacho; sin comprador o sin direccion, la RM.
export function obtenerFichaCatalogo(deps: {
  catalogoRepository: CatalogoRepository;
  calificacionRepository: CalificacionRepository;
}) {
  return async (productoId: number, query: unknown, organizacionId?: number): Promise<FichaCatalogoDto> => {
    validar(fichaCatalogoQuerySchema, query);
    const zona = (organizacionId ? await deps.catalogoRepository.zonaDeOrganizacion(organizacionId) : null) ?? ZONA_POR_DEFECTO;
    const ficha = await deps.catalogoRepository.obtenerFicha(productoId, zona);
    if (!ficha) throw new ErrorAplicacion(404, "PRODUCTO_NO_ENCONTRADO", "El producto no existe o no esta publicado");

    const proveedorIds = [...new Set(ficha.ofertas.map((o) => o.proveedor.id))];
    const resumen = proveedorIds.length ? await deps.calificacionRepository.resumenPorProveedor(proveedorIds) : [];
    const calificacionDe = (id: number) => {
      const r = resumen.find((x) => x.proveedorId === id);
      return { promedio: r?.promedio ?? null, cantidad: r?.cantidad ?? 0 };
    };

    const exacto = (o: { precioUnitario: number; unidadesPorCaja: number | null }) => o.precioUnitario / unidadesDeCaja(o.unidadesPorCaja);
    const ofertas = ficha.ofertas
      .map((o) => ({
        ...o,
        precioPorUnidad: precioPorUnidad(o.precioUnitario, o.unidadesPorCaja),
        precioNormalizado: precioNormalizado(o.precioUnitario, o.unidadesPorCaja, ficha.contenido, ficha.unidad),
        proveedor: { ...o.proveedor, calificacion: calificacionDe(o.proveedor.id) }
      }))
      .sort((a, b) => exacto(a) - exacto(b) || a.precioUnitario - b.precioUnitario || a.id - b.id);
    return { ...ficha, ofertas };
  };
}
