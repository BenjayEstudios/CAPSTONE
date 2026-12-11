import {
  ESTADOS_IMPORTACION_OFERTA,
  LIMITES_OFERTA,
  type AccionFilaOferta,
  type ClaveColumnaOferta,
  type DatosOferta,
  type ModalidadEntrega,
  type OfertaEstado,
  type OfertaProveedorDto,
  type Producto,
  type ProductoRepository,
  type ResultadoFilaImportacionOferta,
  type ResultadoImportacionOfertasDto
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { normalizarEncabezado, numeroDeCelda, textoDeCelda, type Celda } from "./planilla.js";
import {
  guardarCambiosOferta,
  guardarNuevaOferta,
  prepararCambiosOferta,
  prepararNuevaOferta,
  proveedorDeSesion,
  quedaEnRevision,
  type DepsOfertas
} from "./ofertas.use-cases.js";

// Importacion de ofertas del proveedor desde Excel (KAN-227). Cada fila
// identifica un producto del catalogo maestro por SKU o EAN y trae el precio
// de la caja, el minimo y el cupo en cajas. Si el proveedor de la sesion ya
// tiene oferta para ese producto se ACTUALIZA; si no, se CREA. Cada fila pasa
// por las mismas reglas que POST /ofertas y PATCH /ofertas/:id (tope de
// precio, empresa activa para publicar, producto publicado, historial).

export const MAX_FILAS_IMPORTACION_OFERTAS = 2000;

/**
 * Lo que no viene en la planilla y una oferta nueva necesita: lo mismo que
 * propone "Asignarme un producto" (despacho o retiro, 24 horas). Se cambia
 * despues desde la oferta.
 */
export const VALORES_OFERTA_NUEVA: { modalidadEntrega: ModalidadEntrega; plazoHoras: number } = {
  modalidadEntrega: "ambos",
  plazoHoras: 24
};

/** Queda en oferta_precio_historial como motivo de cada cambio de precio o cajas. */
export const MOTIVO_IMPORTACION = "Importacion desde Excel";

export interface ColumnaImportacionOferta {
  clave: ClaveColumnaOferta;
  encabezado: string;
  obligatoria: string;
  ejemplo: string | number;
  ayuda: string;
}

// Orden y textos de la plantilla (la hoja se genera desde esta lista).
export const COLUMNAS_IMPORTACION_OFERTAS: ColumnaImportacionOferta[] = [
  { clave: "sku", encabezado: "sku", obligatoria: "sku o ean", ejemplo: "EJEMPLO-001", ayuda: "SKU del producto en el catalogo de Cotizapp. Si no lo sabes, usa el EAN." },
  { clave: "ean", encabezado: "ean", obligatoria: "sku o ean", ejemplo: "7800000000001", ayuda: "Codigo de barras del producto (8 a 14 digitos). Si vienen los dos, deben ser del mismo producto." },
  { clave: "precioCaja", encabezado: "precio_caja", obligatoria: "Oferta nueva", ejemplo: 49960, ayuda: "Precio de UNA caja en CLP, entero. En una oferta existente, vacio = no se cambia." },
  { clave: "minimoCajas", encabezado: "minimo_cajas", obligatoria: "No", ejemplo: 2, ayuda: "Compra minima en cajas (entero, 1 o mas). En una oferta existente, vacio = no se cambia." },
  { clave: "cajasDisponibles", encabezado: "cajas_disponibles", obligatoria: "No", ejemplo: 40, ayuda: "Cupo: cajas disponibles (entero, 0 o mas). Vacio = sin cifra de stock (si la columna esta en la planilla)." },
  { clave: "unidadesPorCaja", encabezado: "unidades_por_caja", obligatoria: "No", ejemplo: 4, ayuda: "Unidades que trae la caja: el tope de precio se compara por unidad. En una oferta existente, vacio = no se cambia." },
  { clave: "estado", encabezado: "estado", obligatoria: "No", ejemplo: "publicada", ayuda: "publicada o pausada. Vacio: una oferta nueva se publica y una existente queda como esta. Una nueva \"pausada\" se crea como borrador." }
];

const CLAVE_POR_ENCABEZADO = new Map<string, ClaveColumnaOferta>([
  ...COLUMNAS_IMPORTACION_OFERTAS.map((c) => [normalizarEncabezado(c.encabezado), c.clave] as const),
  ...COLUMNAS_IMPORTACION_OFERTAS.map((c) => [normalizarEncabezado(c.clave), c.clave] as const),
  ["codigo de barras", "ean"],
  ["precio", "precioCaja"],
  ["precio por caja", "precioCaja"],
  ["precio caja clp", "precioCaja"],
  ["minimo", "minimoCajas"],
  ["minimo compra", "minimoCajas"],
  ["minimo de compra", "minimoCajas"],
  ["cajas", "cajasDisponibles"],
  ["cupo", "cajasDisponibles"],
  ["stock", "cajasDisponibles"],
  ["unidades", "unidadesPorCaja"],
  ["unidades caja", "unidadesPorCaja"]
]);

/** Traduce el texto de un encabezado de la planilla a su columna; null si no se reconoce. */
export function claveDeEncabezadoOferta(encabezado: string): ClaveColumnaOferta | null {
  return CLAVE_POR_ENCABEZADO.get(normalizarEncabezado(encabezado)) ?? null;
}

export interface FilaImportacionOferta {
  /** Numero de fila en la planilla. */
  fila: number;
  /** Solo las celdas con dato. */
  valores: Partial<Record<ClaveColumnaOferta, Celda>>;
}

export interface PlanillaOfertas {
  /** Columnas reconocidas en la planilla: una celda vacia de cajas_disponibles solo borra la cifra si la columna esta. */
  columnas: ClaveColumnaOferta[];
  filas: FilaImportacionOferta[];
}

export interface DepsImportarOfertas extends DepsOfertas {
  productoRepository: Pick<ProductoRepository, "buscarPorSku" | "buscarPorEan">;
}

const error = (mensaje: string) => new ErrorAplicacion(400, "VALIDACION", mensaje);

function entero(v: Celda, columna: string, [min, max]: readonly [number, number]): number | undefined {
  const n = numeroDeCelda(v, columna);
  if (n === undefined) return undefined;
  if (!Number.isInteger(n)) throw error(`${columna}: debe ser un numero entero (vino ${n})`);
  if (n < min || n > max) throw error(`${columna}: debe estar entre ${min.toLocaleString("es-CL")} y ${max.toLocaleString("es-CL")} (vino ${n.toLocaleString("es-CL")})`);
  return n;
}

const ESTADO_POR_TEXTO: Record<string, (typeof ESTADOS_IMPORTACION_OFERTA)[number]> = {
  publicada: "publicada",
  publicado: "publicada",
  pausada: "pausada",
  pausado: "pausada"
};

function estadoDeCelda(v: Celda) {
  const t = textoDeCelda(v);
  if (t === undefined) return undefined;
  const e = ESTADO_POR_TEXTO[normalizarEncabezado(t)];
  if (!e) throw error(`estado: "${t}" no es valido (usa ${ESTADOS_IMPORTACION_OFERTA.join(" o ")})`);
  return e;
}

/** Lo que pide una fila, ya validado como dato (no como regla de negocio). */
interface Pedido {
  precioCaja?: number;
  minimoCajas?: number;
  /** null = la columna esta y la celda vino vacia: sin cifra de stock. */
  cajasDisponibles?: number | null;
  unidadesPorCaja?: number;
  estado?: (typeof ESTADOS_IMPORTACION_OFERTA)[number];
}

function pedidoDeFila(f: FilaImportacionOferta, columnas: Set<ClaveColumnaOferta>): Pedido {
  const v = f.valores;
  const cajas = entero(v.cajasDisponibles, "cajas_disponibles", LIMITES_OFERTA.cajasDisponibles);
  return {
    precioCaja: entero(v.precioCaja, "precio_caja", LIMITES_OFERTA.precioUnitario),
    minimoCajas: entero(v.minimoCajas, "minimo_cajas", LIMITES_OFERTA.minimoCompra),
    cajasDisponibles: cajas ?? (columnas.has("cajasDisponibles") ? null : undefined),
    unidadesPorCaja: entero(v.unidadesPorCaja, "unidades_por_caja", LIMITES_OFERTA.unidadesPorCaja),
    estado: estadoDeCelda(v.estado)
  };
}

const clp = (n: number) => "$" + n.toLocaleString("es-CL");
const cajasTexto = (n: number | null) => (n === null ? "sin cifra" : n.toLocaleString("es-CL"));
const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString("es-CL")} ${n === 1 ? uno : varios}`;

// Solo lo que la fila pide y es distinto de la oferta actual.
function cambiosSobre(antes: OfertaProveedorDto, p: Pedido): { cambios: Partial<DatosOferta>; textos: string[] } {
  const cambios: Partial<DatosOferta> = {};
  const textos: string[] = [];
  if (p.precioCaja !== undefined && p.precioCaja !== antes.precioUnitario) {
    cambios.precioUnitario = p.precioCaja;
    textos.push(`precio ${clp(antes.precioUnitario)} -> ${clp(p.precioCaja)}`);
  }
  if (p.unidadesPorCaja !== undefined && p.unidadesPorCaja !== antes.unidadesPorCaja) {
    cambios.unidadesPorCaja = p.unidadesPorCaja;
    textos.push(`unidades por caja ${antes.unidadesPorCaja ?? "-"} -> ${p.unidadesPorCaja}`);
  }
  if (p.minimoCajas !== undefined && p.minimoCajas !== antes.minimoCompra) {
    cambios.minimoCompra = p.minimoCajas;
    textos.push(`minimo ${antes.minimoCompra ?? "-"} -> ${plural(p.minimoCajas, "caja", "cajas")}`);
  }
  if (p.cajasDisponibles !== undefined && p.cajasDisponibles !== antes.cajasDisponibles) {
    cambios.cajasDisponibles = p.cajasDisponibles;
    textos.push(`cajas ${cajasTexto(antes.cajasDisponibles)} -> ${cajasTexto(p.cajasDisponibles)}`);
  }
  // Un borrador pedido "pausada" sigue como borrador: es lo mismo con que se creo (y no se muestra a los compradores).
  const pausarBorrador = antes.estado === "borrador" && p.estado === "pausada";
  if (p.estado !== undefined && p.estado !== antes.estado && !pausarBorrador) {
    cambios.estado = p.estado;
    textos.push(`estado ${antes.estado} -> ${p.estado}`);
  }
  return { cambios, textos };
}

export function importarOfertas(deps: DepsImportarOfertas) {
  // `motivo` (KAN-236): lo que queda en el historial de precios; por defecto, el de la importacion desde Excel.
  return async (planilla: PlanillaOfertas, usuarioId: number, opciones: { simular: boolean; motivo?: string }): Promise<ResultadoImportacionOfertasDto> => {
    const motivo = opciones.motivo ?? MOTIVO_IMPORTACION;
    const ctx = await proveedorDeSesion(deps, usuarioId);
    const { filas } = planilla;
    if (filas.length === 0) throw new ErrorAplicacion(400, "ARCHIVO_VACIO", "La planilla no tiene filas con datos");
    if (filas.length > MAX_FILAS_IMPORTACION_OFERTAS) {
      throw new ErrorAplicacion(
        400,
        "DEMASIADAS_FILAS",
        `La planilla tiene ${filas.length} filas; el maximo por carga es ${MAX_FILAS_IMPORTACION_OFERTAS}`
      );
    }

    const columnas = new Set(planilla.columnas);
    const productosVistos = new Map<number, number>();
    const resultados: ResultadoFilaImportacionOferta[] = [];

    for (const f of filas) {
      const sku = textoDeCelda(f.valores.sku)?.toUpperCase() ?? null;
      const ean = textoDeCelda(f.valores.ean) ?? null;
      const base = { fila: f.fila, sku, ean };
      let producto: Producto | null = null;
      try {
        if (sku === null && ean === null) throw error("Falta el sku o el ean del producto");
        const porSku = sku !== null ? await deps.productoRepository.buscarPorSku(sku) : null;
        const porEan = ean !== null ? await deps.productoRepository.buscarPorEan(ean) : null;
        if (porSku && porEan && porSku.id !== porEan.id) {
          throw new ErrorAplicacion(400, "CODIGOS_NO_COINCIDEN", `El SKU ${sku} y el EAN ${ean} son de productos distintos`);
        }
        producto = porSku ?? porEan;
        if (!producto) {
          const codigo = [sku && `SKU ${sku}`, ean && `EAN ${ean}`].filter(Boolean).join(" ni con ");
          throw new ErrorAplicacion(404, "PRODUCTO_NO_EXISTE", `No hay un producto con ${codigo} en el catalogo de Cotizapp`);
        }
        const previa = productosVistos.get(producto.id);
        if (previa !== undefined) {
          throw new ErrorAplicacion(409, "PRODUCTO_REPETIDO_EN_ARCHIVO", `El producto ya aparece en la fila ${previa}`);
        }
        productosVistos.set(producto.id, f.fila);

        const pedido = pedidoDeFila(f, columnas);
        const existente = await deps.ofertaRepository.buscarPorProductoYProveedor(producto.id, ctx.organizacion.id);
        const resultado = existente
          ? await actualizarFila(deps, ctx, usuarioId, existente, pedido, opciones.simular, motivo)
          : await crearFila(deps, ctx, usuarioId, producto.id, pedido, opciones.simular);
        resultados.push({ ...base, producto: producto.nombre, ...resultado });
      } catch (e) {
        // Los errores de negocio se informan por fila; cualquier otro (BD caida, bug) corta la carga.
        // Repetir la carga completa es seguro: una fila ya aplicada queda "sin cambios".
        if (!(e instanceof ErrorAplicacion)) throw e;
        resultados.push({
          ...base,
          ...(producto && { producto: producto.nombre }),
          accion: "error",
          error: { codigo: e.code, mensaje: e.message }
        });
      }
    }

    const cuenta = (a: AccionFilaOferta) => resultados.filter((r) => r.accion === a).length;
    return {
      simulacion: opciones.simular,
      totalFilas: filas.length,
      resumen: { creadas: cuenta("crear"), actualizadas: cuenta("actualizar"), sinCambios: cuenta("sin_cambios"), errores: cuenta("error") },
      filas: resultados
    };
  };
}

type Ctx = Awaited<ReturnType<typeof proveedorDeSesion>>;
/** Lo que decide cada fila; el numero de fila, los codigos y el producto los agrega el bucle. */
type ResultadoAccion = Omit<ResultadoFilaImportacionOferta, "fila" | "sku" | "ean" | "producto">;

async function crearFila(deps: DepsOfertas, ctx: Ctx, usuarioId: number, productoId: number, p: Pedido, simular: boolean): Promise<ResultadoAccion> {
  if (p.precioCaja === undefined) throw error("precio_caja: es obligatorio para una oferta nueva");
  // Una oferta nueva no puede nacer pausada (borrador -> publicada <-> pausada): queda como borrador, que tampoco se muestra.
  const estado: OfertaEstado = p.estado === "pausada" ? "borrador" : "publicada";
  const preparada = await prepararNuevaOferta(deps, ctx, usuarioId, {
    productoId,
    precioUnitario: p.precioCaja,
    unidadesPorCaja: p.unidadesPorCaja ?? null,
    cajasDisponibles: p.cajasDisponibles ?? null,
    minimoCompra: p.minimoCajas ?? null,
    ...VALORES_OFERTA_NUEVA,
    estado
  });
  const fila: ResultadoAccion = {
    accion: "crear",
    estado,
    cambios: [
      `precio ${clp(p.precioCaja)}`,
      ...(p.unidadesPorCaja !== undefined ? [`${plural(p.unidadesPorCaja, "unidad", "unidades")} por caja`] : []),
      ...(p.minimoCajas !== undefined ? [`minimo ${plural(p.minimoCajas, "caja", "cajas")}`] : []),
      `cajas ${cajasTexto(p.cajasDisponibles ?? null)}`
    ],
    ...(p.estado === "pausada" && { aviso: "Una oferta nueva no puede nacer pausada: se crea como borrador (no se muestra a los compradores)" })
  };
  if (simular) {
    if (quedaEnRevision(preparada)) fila.revisionPrecio = true;
  } else {
    const r = await guardarNuevaOferta(deps, preparada, usuarioId);
    fila.ofertaId = r.oferta.id;
    if (r.revisionPrecio) fila.revisionPrecio = true;
  }
  return fila;
}

async function actualizarFila(
  deps: DepsOfertas,
  ctx: Ctx,
  usuarioId: number,
  antes: OfertaProveedorDto,
  p: Pedido,
  simular: boolean,
  motivo: string
): Promise<ResultadoAccion> {
  const { cambios, textos } = cambiosSobre(antes, p);
  if (textos.length === 0) return { accion: "sin_cambios", ofertaId: antes.id, estado: antes.estado };
  const preparada = await prepararCambiosOferta(deps, ctx, usuarioId, antes, { ...cambios, motivo });
  const fila: ResultadoAccion = { accion: "actualizar", ofertaId: antes.id, estado: cambios.estado ?? antes.estado, cambios: textos };
  if (simular) {
    if (preparada.cambiaPorUnidad && quedaEnRevision(preparada)) fila.revisionPrecio = true;
  } else {
    const r = await guardarCambiosOferta(deps, preparada, usuarioId);
    if (r.revisionPrecio) fila.revisionPrecio = true;
  }
  return fila;
}
