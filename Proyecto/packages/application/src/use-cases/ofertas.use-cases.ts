import {
  actualizarOfertaSchema,
  crearOfertaSchema,
  idParamSchema,
  listarMisOfertasQuerySchema,
  precioPorUnidad,
  productosDisponiblesQuerySchema,
  unidadesDeCaja,
  type ModeracionRepository,
  type OfertaProveedorDto,
  type OfertaRepository,
  type ProductoParaOfertar,
  type ResultadoOfertaDto,
  type RevisionPrecioDto,
  type UsuarioConContexto,
  type UsuarioRepository,
  type DatosOferta,
  type OrganizacionEstado,
  type RegistroAuditoria
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { validar } from "../validacion.js";
import { evaluarAlertaPrecio, UMBRAL_ALERTA_PRECIO, type UmbralAlertaPrecio } from "./alerta-precio.js";
import { abrirCasoModeracion } from "./moderacion.use-cases.js";

// Ofertas del proveedor (KAN-146). Todas las operaciones son sobre las
// ofertas de la organizacion del usuario de la sesion, que debe ser un
// proveedor. El permiso (publicar_precio_stock) lo exige la ruta.

export interface DepsOfertas {
  ofertaRepository: OfertaRepository;
  usuarioRepository: UsuarioRepository;
  moderacionRepository: ModeracionRepository;
}

const noEncontrada = () => new ErrorAplicacion(404, "OFERTA_NO_ENCONTRADA", "La oferta no existe");

async function proveedorDeSesion(deps: DepsOfertas, usuarioId: number): Promise<UsuarioConContexto> {
  const ctx = await deps.usuarioRepository.buscarPorId(usuarioId);
  if (!ctx || ctx.usuario.estado === "suspendido") throw new ErrorAplicacion(401, "UNAUTHORIZED", "Sesion invalida");
  if (ctx.organizacion.tipo !== "proveedor") {
    throw new ErrorAplicacion(403, "SOLO_PROVEEDORES", "Solo un proveedor puede gestionar ofertas");
  }
  return ctx;
}

// Una oferta ajena responde 404, igual que una inexistente (no revela que existe).
async function miOferta(deps: DepsOfertas, ctx: UsuarioConContexto, id: number): Promise<OfertaProveedorDto> {
  const oferta = await deps.ofertaRepository.buscarPorId(id);
  if (!oferta || oferta.proveedorId !== ctx.organizacion.id) throw noEncontrada();
  return oferta;
}

function exigirOrganizacionActiva(ctx: OrganizacionEditora) {
  if (ctx.organizacion.estado !== "activa") {
    throw new ErrorAplicacion(409, "PROVEEDOR_NO_ACTIVO", "Tu empresa debe estar aprobada para publicar ofertas");
  }
}

/**
 * Precio maximo POR UNIDAD permitido sin revision: referencia + tope %. La
 * referencia de la ficha es por unidad (por formato), porque el tamano de la
 * caja lo decide cada proveedor (KAN-212). null si el producto no define
 * referencia o tope.
 */
export function precioMaximoSinRevision(p: Pick<ProductoParaOfertar, "precioReferencia" | "topeSobreReferenciaPct">): number | null {
  if (p.precioReferencia === null || p.topeSobreReferenciaPct === null) return null;
  return Math.floor((p.precioReferencia * (100 + p.topeSobreReferenciaPct)) / 100);
}

const clp = (n: number) => "$" + n.toLocaleString("es-CL");

/** Lo que se compara contra el tope: el precio de la caja y cuantas unidades trae. */
interface PrecioOferta {
  precioCaja: number;
  unidadesPorCaja: number | null;
}

// Sobre el tope si el precio por unidad (exacto, sin redondear) supera el maximo por unidad.
function sobreTope(maximo: number | null, p: PrecioOferta): maximo is number {
  return maximo !== null && p.precioCaja / unidadesDeCaja(p.unidadesPorCaja) > maximo;
}

// Tope de publicacion (KAN-102): una oferta PUBLICADA no puede quedar con un
// precio por unidad sobre referencia x (1 + tope%): 409 PRECIO_SOBRE_TOPE con
// el maximo. Un borrador o una pausada si puede (no se muestran al
// comprador); en ese caso se abre (o reutiliza) un caso precio_fuera_rango
// para que un administrador lo revise. Ver docs/decisiones/DECISIONES-CERRADAS.md.
function exigirBajoTope(producto: ProductoParaOfertar, p: PrecioOferta) {
  const maximo = precioMaximoSinRevision(producto);
  if (!sobreTope(maximo, p)) return;
  const unidades = unidadesDeCaja(p.unidadesPorCaja);
  throw new ErrorAplicacion(
    409,
    "PRECIO_SOBRE_TOPE",
    `El precio por unidad supera el tope de publicacion de la ficha (maximo ${clp(maximo)} por unidad, ${clp(maximo * unidades)} por caja de ${unidades})`,
    {
      precioMaximo: maximo,
      precioReferencia: producto.precioReferencia,
      topePct: producto.topeSobreReferenciaPct,
      precioPorUnidad: precioPorUnidad(p.precioCaja, p.unidadesPorCaja),
      unidadesPorCaja: unidades,
      precioMaximoPorCaja: maximo * unidades
    }
  );
}

// Si el precio supera el tope (borrador o pausada), abre o reutiliza el caso de moderacion.
async function revisarTope(
  deps: DepsOfertas,
  producto: ProductoParaOfertar,
  ofertaId: number,
  p: PrecioOferta,
  usuarioId: number
): Promise<RevisionPrecioDto | null> {
  const maximo = precioMaximoSinRevision(producto);
  if (!sobreTope(maximo, p)) return null;
  const unidades = unidadesDeCaja(p.unidadesPorCaja);
  const porUnidad = precioPorUnidad(p.precioCaja, p.unidadesPorCaja);
  const { caso } = await abrirCasoModeracion({ moderacionRepository: deps.moderacionRepository })(
    "precio_fuera_rango",
    "oferta",
    ofertaId,
    `Precio por unidad ${clp(porUnidad)} (caja de ${unidades} a ${clp(p.precioCaja)}) supera en mas de ${producto.topeSobreReferenciaPct}% la referencia de ${clp(producto.precioReferencia as number)} (${producto.nombre})`,
    usuarioId
  );
  return {
    casoId: caso.id,
    precioReferencia: producto.precioReferencia as number,
    topePct: producto.topeSobreReferenciaPct as number,
    precioMaximo: maximo,
    precioPorUnidad: porUnidad,
    precioMaximoPorCaja: maximo * unidades
  };
}

// GET /ofertas: las del proveedor de la sesion, con filtro por estado o texto.
export function listarMisOfertas(deps: DepsOfertas) {
  return async (usuarioId: number, input: unknown) => {
    const ctx = await proveedorDeSesion(deps, usuarioId);
    const f = validar(listarMisOfertasQuerySchema, input);
    const { items, total } = await deps.ofertaRepository.listarDeProveedor(ctx.organizacion.id, f);
    return { items, total, pagina: f.pagina, tamano: f.tamano };
  };
}

// GET /ofertas/productos-disponibles: productos publicados a los que este
// proveedor todavia no les puso oferta (pantalla "Asignarme un producto").
export function listarProductosDisponibles(deps: DepsOfertas) {
  return async (usuarioId: number, input: unknown) => {
    const ctx = await proveedorDeSesion(deps, usuarioId);
    const f = validar(productosDisponiblesQuerySchema, input);
    const { items, total } = await deps.ofertaRepository.productosDisponibles(ctx.organizacion.id, f);
    return { items, total, pagina: f.pagina, tamano: f.tamano };
  };
}

export function obtenerMiOferta(deps: DepsOfertas) {
  return async (usuarioId: number, params: unknown): Promise<OfertaProveedorDto> => {
    const ctx = await proveedorDeSesion(deps, usuarioId);
    return miOferta(deps, ctx, validar(idParamSchema, params).id);
  };
}

// POST /ofertas: una por producto x proveedor (409 si ya existe).
export function crearOferta(deps: DepsOfertas) {
  return async (usuarioId: number, input: unknown): Promise<ResultadoOfertaDto> => {
    const ctx = await proveedorDeSesion(deps, usuarioId);
    const d = validar(crearOfertaSchema, input);
    if (d.estado === "publicada") exigirOrganizacionActiva(ctx);

    const producto = await deps.ofertaRepository.productoParaOfertar(d.productoId);
    if (!producto || producto.estado !== "publicado") {
      throw new ErrorAplicacion(400, "PRODUCTO_NO_DISPONIBLE", "El producto no existe o no esta publicado en el catalogo");
    }
    const precio = { precioCaja: d.precioUnitario, unidadesPorCaja: d.unidadesPorCaja ?? null };
    if (d.estado === "publicada") exigirBajoTope(producto, precio);
    if (await deps.ofertaRepository.buscarPorProductoYProveedor(d.productoId, ctx.organizacion.id)) {
      throw new ErrorAplicacion(409, "OFERTA_DUPLICADA", "Ya tienes una oferta para este producto: editala en vez de crear otra");
    }

    const oferta = await deps.ofertaRepository.crear(
      {
        productoId: d.productoId,
        proveedorId: ctx.organizacion.id,
        precioUnitario: d.precioUnitario,
        unidadesPorCaja: d.unidadesPorCaja ?? null,
        cajasDisponibles: d.cajasDisponibles ?? null,
        minimoCompra: d.minimoCompra ?? null,
        plazoHoras: d.plazoHoras ?? null,
        modalidadEntrega: d.modalidadEntrega,
        notasCliente: d.notasCliente ?? null,
        estado: d.estado
      },
      {
        precioAnterior: null,
        precioNuevo: d.precioUnitario,
        cajasAnteriores: null,
        cajasNuevas: d.cajasDisponibles ?? null,
        motivo: "Creacion de la oferta",
        cambiadoPor: usuarioId
      }
    );
    const revisionPrecio = await revisarTope(deps, producto, oferta.id, precio, usuarioId);
    return { oferta, revisionPrecio };
  };
}

/** Lo que se puede cambiar de una oferta ya validado (PATCH /ofertas/:id o la API de integracion). */
export type CambiosOferta = Partial<Omit<DatosOferta, "estado">> & { estado?: "publicada" | "pausada" };

/** Lo minimo de la organizacion para editar sus ofertas: su id y su estado. */
export interface OrganizacionEditora {
  organizacion: { id: number; estado: OrganizacionEstado };
}

/**
 * Las reglas de editar una oferta, compartidas por PATCH /ofertas/:id y la
 * API de integracion (KAN-228): estado publicada exige proveedor activo, el
 * tope de precio por unidad, el historial de precio y stock y el caso de
 * moderacion. actorId es quien queda en el historial y en la moderacion (el
 * usuario de la sesion, o quien creo el token). auditoria (opcional) se
 * inserta en la misma transaccion que el cambio.
 */
export async function aplicarCambiosOferta(
  deps: DepsOfertas,
  ctx: OrganizacionEditora,
  actorId: number,
  antes: OfertaProveedorDto,
  c: CambiosOferta,
  motivo: string | null | undefined,
  auditoria?: (oferta: OfertaProveedorDto) => RegistroAuditoria
): Promise<ResultadoOfertaDto> {
  if (c.estado === "publicada") exigirOrganizacionActiva(ctx);

  const cambiaPrecio = c.precioUnitario !== undefined && c.precioUnitario !== antes.precioUnitario;
  // Cambiar las unidades de la caja cambia el precio por unidad, que es lo que se compara con el tope (KAN-212).
  const cambiaUnidades = c.unidadesPorCaja !== undefined && c.unidadesPorCaja !== antes.unidadesPorCaja;
  const cambiaPorUnidad = cambiaPrecio || cambiaUnidades;
  const estadoFinal = c.estado ?? antes.estado;
  const precio = {
    precioCaja: c.precioUnitario ?? antes.precioUnitario,
    unidadesPorCaja: c.unidadesPorCaja === undefined ? antes.unidadesPorCaja : c.unidadesPorCaja
  };
  // Publicar o cambiar el precio por unidad de una publicada: no puede quedar sobre el tope.
  const producto = cambiaPorUnidad || c.estado === "publicada" ? await deps.ofertaRepository.productoParaOfertar(antes.productoId) : null;
  if (producto && estadoFinal === "publicada") exigirBajoTope(producto, precio);
  const cambiaCajas = c.cajasDisponibles !== undefined && c.cajasDisponibles !== antes.cajasDisponibles;
  const historial =
    cambiaPrecio || cambiaCajas
      ? {
          precioAnterior: antes.precioUnitario,
          precioNuevo: c.precioUnitario ?? antes.precioUnitario,
          cajasAnteriores: antes.cajasDisponibles,
          cajasNuevas: c.cajasDisponibles === undefined ? antes.cajasDisponibles : c.cajasDisponibles,
          motivo: motivo ?? null,
          cambiadoPor: actorId
        }
      : null;

  const cambios = Object.fromEntries(Object.entries(c).filter(([, v]) => v !== undefined));
  const oferta = auditoria
    ? await deps.ofertaRepository.actualizar(antes.id, cambios, historial, auditoria(antes))
    : await deps.ofertaRepository.actualizar(antes.id, cambios, historial);

  let revisionPrecio: RevisionPrecioDto | null = null;
  if (cambiaPorUnidad && producto) revisionPrecio = await revisarTope(deps, producto, oferta.id, precio, actorId);
  return { oferta, revisionPrecio };
}

// PATCH /ofertas/:id. Estados: borrador -> publicada <-> pausada (una oferta
// publicada no vuelve a borrador). Cambio de precio o de cajas -> historial.
export function actualizarOferta(deps: DepsOfertas) {
  return async (usuarioId: number, params: unknown, input: unknown): Promise<ResultadoOfertaDto> => {
    const ctx = await proveedorDeSesion(deps, usuarioId);
    const antes = await miOferta(deps, ctx, validar(idParamSchema, params).id);
    const { motivo, ...c } = validar(actualizarOfertaSchema, input);
    return aplicarCambiosOferta(deps, ctx, usuarioId, antes, c, motivo);
  };
}

// GET /ofertas/comparacion (KAN-104): por cada oferta publicada mia, su
// posicion entre las del mismo producto, el precio mas bajo y la diferencia.
// Se compara por precio por unidad (KAN-212): las cajas pueden ser de distinto tamano.
// Cada fila trae `alerta` si supera al mas barato por mas del umbral (KAN-213).
export function compararMisPrecios(deps: DepsOfertas & { umbralAlertaPrecio?: UmbralAlertaPrecio }) {
  return async (usuarioId: number) => {
    const ctx = await proveedorDeSesion(deps, usuarioId);
    const filas = await deps.ofertaRepository.comparacion(ctx.organizacion.id);
    const u = deps.umbralAlertaPrecio ?? UMBRAL_ALERTA_PRECIO;
    return { items: filas.map((c) => ({ ...c, alerta: evaluarAlertaPrecio(c, u) })) };
  };
}

// GET /ofertas/:id/historial (KAN-103): los ultimos cambios de precio y stock de una oferta mia.
export function historialMiOferta(deps: DepsOfertas) {
  return async (usuarioId: number, params: unknown) => {
    const ctx = await proveedorDeSesion(deps, usuarioId);
    const oferta = await miOferta(deps, ctx, validar(idParamSchema, params).id);
    return { items: await deps.ofertaRepository.historial(oferta.id, 20) };
  };
}

// DELETE /ofertas/:id: solo borradores sin ventas. Una oferta que ya se
// publico se pausa, para no perder su historial ni las ordenes que la citan.
export function eliminarOferta(deps: DepsOfertas) {
  return async (usuarioId: number, params: unknown): Promise<void> => {
    const ctx = await proveedorDeSesion(deps, usuarioId);
    const oferta = await miOferta(deps, ctx, validar(idParamSchema, params).id);
    if (oferta.estado !== "borrador" || (await deps.ofertaRepository.tieneVentas(oferta.id))) {
      throw new ErrorAplicacion(409, "OFERTA_NO_ELIMINABLE", "Solo se puede eliminar un borrador: una oferta ya publicada se pausa");
    }
    await deps.ofertaRepository.eliminar(oferta.id);
  };
}
