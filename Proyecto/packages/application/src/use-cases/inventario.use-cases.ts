import {
  codigoBarrasParamSchema,
  codigosEquivalentes,
  idParamSchema,
  igualarCupoSchema,
  listarMovimientosQuerySchema,
  MAX_CAJAS_INVENTARIO,
  registrarMovimientoSchema,
  type InventarioRepository,
  type MovimientoInventarioDto,
  type OfertaProveedorDto,
  type ProductoInventarioDto,
  type RegistroAuditoria,
  type StockInventarioDto,
  type TipoMovimientoInventario,
  type UsuarioConContexto,
  type UsuarioRepository,
  type VentaCotizappPendiente
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { validar } from "../validacion.js";
import { actualizarOferta, type DepsOfertas } from "./ofertas.use-cases.js";

// Modulo de inventario del proveedor (KAN-230, plan Empresa en vista previa).
// Opcional: registra entradas, ventas del local y conteos para que el cupo de
// Cotizapp (oferta.cajas_disponibles) pueda igualarse al stock real. Siempre
// sobre el inventario de la organizacion de la sesion. El permiso
// (publicar_precio_stock) lo exige la ruta.
//
// Decision: el stock nunca queda negativo. Una venta del local mayor que el
// stock se rechaza (409 STOCK_INSUFICIENTE): si el conteo real es otro, el
// proveedor registra un ajuste. La venta por Cotizapp no se puede rechazar
// (ya se cobro): descuenta lo que haya y deja el stock en 0.

export interface DepsInventario {
  inventarioRepository: InventarioRepository;
  usuarioRepository: UsuarioRepository;
}

async function proveedorDeSesion(deps: { usuarioRepository: UsuarioRepository }, usuarioId: number): Promise<UsuarioConContexto> {
  const ctx = await deps.usuarioRepository.buscarPorId(usuarioId);
  if (!ctx || ctx.usuario.estado === "suspendido") throw new ErrorAplicacion(401, "UNAUTHORIZED", "Sesion invalida");
  if (ctx.organizacion.tipo !== "proveedor") {
    throw new ErrorAplicacion(403, "SOLO_PROVEEDORES", "Solo un proveedor puede llevar inventario");
  }
  return ctx;
}

const productoNoEncontrado = () => new ErrorAplicacion(404, "PRODUCTO_NO_ENCONTRADO", "El producto no existe en el catalogo maestro");

/**
 * Variacion con signo que deja el movimiento sobre el stock actual.
 * - entrada: +cantidad. venta_local: -cantidad, sin dejar el stock negativo.
 * - ajuste: cantidad es la cifra contada; la variacion es la diferencia.
 * - venta_cotizapp: -cantidad, hasta 0 (la venta ya se pago, no se rechaza).
 */
export function calcularVariacion(tipo: TipoMovimientoInventario, cantidad: number, stockActual: number): number {
  switch (tipo) {
    case "entrada":
      if (stockActual + cantidad > MAX_CAJAS_INVENTARIO) {
        throw new ErrorAplicacion(409, "STOCK_FUERA_DE_RANGO", `El stock no puede superar ${MAX_CAJAS_INVENTARIO.toLocaleString("es-CL")} cajas`);
      }
      return cantidad;
    case "venta_local":
      if (cantidad > stockActual) {
        throw new ErrorAplicacion(
          409,
          "STOCK_INSUFICIENTE",
          `Tu inventario tiene ${stockActual} ${stockActual === 1 ? "caja" : "cajas"}: no puedes registrar una venta de ${cantidad}. Si el conteo real es otro, registra un ajuste.`,
          { stockActual }
        );
      }
      return -cantidad;
    case "ajuste":
      return cantidad - stockActual;
    case "venta_cotizapp":
      return -Math.min(cantidad, stockActual);
  }
}

function auditoriaMovimiento(proveedorId: number, cajasSolicitadas: number) {
  return (mov: MovimientoInventarioDto, cajasAntes: number): RegistroAuditoria => ({
    usuarioId: null,
    entidad: "inventario_movimiento",
    entidadId: mov.id,
    accion: "crear",
    datosAntes: { cajas: cajasAntes },
    datosDespues: {
      operacion: "movimiento_inventario",
      proveedorId,
      productoId: mov.productoId,
      tipo: mov.tipo,
      cajasSolicitadas,
      cantidad: mov.cantidad,
      cajas: mov.cajasResultantes,
      ordenId: mov.ordenId
    }
  });
}

// GET /inventario/codigo/:codigo: lo que leyo el lector (o se tipeo). El
// producto del catalogo, su stock en el inventario y el cupo de su oferta.
export function escanearCodigo(deps: DepsInventario) {
  return async (usuarioId: number, params: unknown): Promise<StockInventarioDto> => {
    const ctx = await proveedorDeSesion(deps, usuarioId);
    const { codigo } = validar(codigoBarrasParamSchema, params);
    const producto = await deps.inventarioRepository.buscarProductoPorCodigo(codigosEquivalentes(codigo));
    // Un borrador no es parte del catalogo maestro todavia: se trata como inexistente.
    if (!producto || producto.estado === "borrador") {
      throw new ErrorAplicacion(
        404,
        "CODIGO_NO_ENCONTRADO",
        `El codigo ${codigo} no esta en el catalogo maestro de Cotizapp. Revisa que se haya leido completo; si el producto existe, pide al equipo de Cotizapp que le cargue este codigo.`,
        { codigo }
      );
    }
    return deps.inventarioRepository.fila(ctx.organizacion.id, producto);
  };
}

// POST /inventario/movimientos: entrada, venta en el local o ajuste a un
// conteo. Actualiza el stock y deja el movimiento y su auditoria en una transaccion.
export function registrarMovimientoInventario(deps: DepsInventario) {
  return async (usuarioId: number, input: unknown): Promise<{ movimiento: MovimientoInventarioDto; stock: StockInventarioDto }> => {
    const ctx = await proveedorDeSesion(deps, usuarioId);
    const d = validar(registrarMovimientoSchema, input);
    const producto = await deps.inventarioRepository.buscarProducto(d.productoId);
    if (!producto || producto.estado === "borrador") throw productoNoEncontrado();
    const proveedorId = ctx.organizacion.id;
    // Un producto archivado ya no se agrega al inventario, pero si se sigue moviendo el que ya estaba.
    if (producto.estado === "archivado" && (await deps.inventarioRepository.fila(proveedorId, producto)).cajas === null) {
      throw new ErrorAplicacion(409, "PRODUCTO_NO_DISPONIBLE", "El producto esta archivado en el catalogo maestro");
    }
    const auditoria = auditoriaMovimiento(proveedorId, d.cantidad);
    const movimiento = await deps.inventarioRepository.registrarMovimiento(
      { proveedorId, productoId: producto.id, tipo: d.tipo, usuarioId, nota: d.nota || null, ordenId: null },
      (stockActual) => calcularVariacion(d.tipo, d.cantidad, stockActual),
      (mov, antes) => ({ ...auditoria(mov, antes), usuarioId })
    );
    return { movimiento, stock: await deps.inventarioRepository.fila(proveedorId, producto) };
  };
}

// GET /inventario: el stock de cada producto del inventario con el cupo de su oferta.
export function listarInventario(deps: DepsInventario) {
  return async (usuarioId: number): Promise<{ items: StockInventarioDto[] }> => {
    const ctx = await proveedorDeSesion(deps, usuarioId);
    return { items: await deps.inventarioRepository.listarStock(ctx.organizacion.id) };
  };
}

// GET /inventario/movimientos?productoId&limite: los ultimos movimientos.
export function listarMovimientosInventario(deps: DepsInventario) {
  return async (usuarioId: number, query: unknown): Promise<{ items: MovimientoInventarioDto[] }> => {
    const ctx = await proveedorDeSesion(deps, usuarioId);
    const f = validar(listarMovimientosQuerySchema, query ?? {});
    return { items: await deps.inventarioRepository.listarMovimientos(ctx.organizacion.id, f) };
  };
}

// POST /inventario/productos/:id/igualar-cupo { cajas? }: deja el cupo de la
// oferta en el cupo libre del inventario (stock - reservadas) o en una cifra
// menor. Pasa por la edicion de ofertas (actualizarOferta): mismas
// validaciones, fila en oferta_precio_historial y, ademas, auditoria_log.
export function igualarCupo(deps: DepsInventario & DepsOfertas) {
  return async (usuarioId: number, params: unknown, input: unknown): Promise<{ oferta: OfertaProveedorDto; stock: StockInventarioDto }> => {
    const ctx = await proveedorDeSesion(deps, usuarioId);
    const { id } = validar(idParamSchema, params);
    const d = validar(igualarCupoSchema, input ?? {});
    const producto: ProductoInventarioDto | null = await deps.inventarioRepository.buscarProducto(id);
    if (!producto) throw productoNoEncontrado();
    const fila = await deps.inventarioRepository.fila(ctx.organizacion.id, producto);
    if (fila.cajas === null || fila.cupoLibre === null) {
      throw new ErrorAplicacion(409, "SIN_INVENTARIO", "Este producto no esta en tu inventario: registra primero una entrada o un conteo");
    }
    if (!fila.oferta) {
      throw new ErrorAplicacion(404, "OFERTA_NO_ENCONTRADA", "No tienes una oferta para este producto: creala en \"Asignarme un producto\"");
    }
    const cajas = d.cajas ?? fila.cupoLibre;
    if (cajas > fila.cupoLibre) {
      throw new ErrorAplicacion(
        409,
        "CUPO_SOBRE_STOCK",
        `El cupo no puede superar tu stock libre: ${fila.cupoLibre} ${fila.cupoLibre === 1 ? "caja" : "cajas"} (stock ${fila.cajas}, reservadas ${fila.reservadas})`,
        { cupoLibre: fila.cupoLibre, cajas: fila.cajas, reservadas: fila.reservadas }
      );
    }
    const { oferta } = await actualizarOferta(deps)(
      usuarioId,
      { id: fila.oferta.id },
      { cajasDisponibles: cajas, motivo: "Igualar cupo al inventario" },
      {
        auditoria: (antes) => ({
          usuarioId,
          entidad: "oferta",
          entidadId: antes.id,
          accion: "editar",
          datosAntes: { cajasDisponibles: antes.cajasDisponibles },
          datosDespues: {
            operacion: "igualar_cupo_inventario",
            cajasDisponibles: cajas,
            stockInventario: fila.cajas,
            reservadas: fila.reservadas
          }
        })
      }
    );
    return { oferta, stock: await deps.inventarioRepository.fila(ctx.organizacion.id, producto) };
  };
}

/**
 * Al pagarse una orden: registra venta_cotizapp en el inventario de cada
 * proveedor que tiene ese producto en su inventario (el resto no lleva
 * inventario y no se toca). Idempotente: una venta ya registrada para esa
 * orden no se repite. Nunca lanza: cada movimiento que falla se informa por
 * `log` y no detiene a los demas. Devuelve cuantos movimientos registro.
 */
export function registrarVentasCotizapp(deps: { inventarioRepository: InventarioRepository; log?: (mensaje: string, error?: unknown) => void }) {
  return async (ordenId: number): Promise<number> => {
    let pendientes: VentaCotizappPendiente[];
    try {
      pendientes = await deps.inventarioRepository.ventasCotizappPendientes(ordenId);
    } catch (err) {
      deps.log?.(`No se pudo leer las ventas de la orden ${ordenId} para el inventario`, err);
      return 0;
    }
    let registrados = 0;
    for (const v of pendientes) {
      try {
        await deps.inventarioRepository.registrarMovimiento(
          { proveedorId: v.proveedorId, productoId: v.productoId, tipo: "venta_cotizapp", usuarioId: null, nota: `${v.cajas} ${v.cajas === 1 ? "caja vendida" : "cajas vendidas"} por Cotizapp`, ordenId },
          (stockActual) => calcularVariacion("venta_cotizapp", v.cajas, stockActual),
          auditoriaMovimiento(v.proveedorId, v.cajas)
        );
        registrados++;
      } catch (err) {
        deps.log?.(`No se pudo descontar del inventario el producto ${v.productoId} de la orden ${ordenId}`, err);
      }
    }
    return registrados;
  };
}
