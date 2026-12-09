import {
  PESO_POR_BULTO_KG,
  cotizarDespachoQuerySchema,
  type DespachoRepository,
  type EnvioCourier,
  type OrdenRepository,
  type ServicioCourier,
  type UsuarioRepository
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { validar } from "../validacion.js";
import { cambiarEstadoEnvio, obtenerOrden } from "./ordenes.use-cases.js";

// Courier preparado via Envíame (KAN-215). Hoy cada proveedor despacha con
// su flota y su tarifa (no cambia). Esto suma una cotizacion referencial y
// crea el envio en el courier cuando el proveedor lo marca "despachado".
// Ver docs/negocio/LOGISTICA-BLUE-EXPRESS.md.

const msg = (err: unknown) => (err instanceof Error ? err.message : String(err)).slice(0, 300);

/**
 * GET /despachos/cotizar: tarifa y plazo del courier desde la bodega del
 * proveedor hasta una comuna. Es referencial: no cambia el costo de despacho
 * del checkout (que sigue siendo el del proveedor).
 */
export function cotizarDespacho(deps: { despachoRepository: DespachoRepository; courier: ServicioCourier }) {
  return async (query: unknown) => {
    const q = validar(cotizarDespachoQuerySchema, query ?? {});
    const [origen, destino] = await Promise.all([
      deps.despachoRepository.origenProveedor(q.proveedorId),
      deps.despachoRepository.comuna(q.comunaDestino)
    ]);
    if (!origen) throw new ErrorAplicacion(404, "PROVEEDOR_SIN_ORIGEN", "El proveedor no existe o no tiene una bodega registrada");
    if (!destino) throw new ErrorAplicacion(404, "COMUNA_NO_ENCONTRADA", "La comuna de destino no existe");
    const pesoKg = q.pesoKg ?? q.bultos * PESO_POR_BULTO_KG;
    let c;
    try {
      c = await deps.courier.cotizar({ origen, destino, bultos: q.bultos, pesoKg });
    } catch (err) {
      throw new ErrorAplicacion(502, "COURIER_NO_DISPONIBLE", `No se pudo cotizar con el courier: ${msg(err)}`);
    }
    return {
      referencial: true,
      integracion: deps.courier.nombre,
      courier: c.courier,
      servicio: c.servicio,
      tarifa: c.tarifa,
      plazoHoras: c.plazoHoras,
      proveedorId: q.proveedorId,
      origen: { comunaId: origen.comunaId, comuna: origen.comuna },
      destino: { comunaId: destino.comunaId, comuna: destino.comuna },
      bultos: q.bultos,
      pesoKg
    };
  };
}

export interface EnvioCourierPresentado {
  integracion: string;
  courier: string;
  codigoSeguimiento: string;
  etiquetaUrl: string | null;
}

interface DepsCourier {
  despachoRepository: DespachoRepository;
  courier: ServicioCourier;
  log?: (mensaje: string, error?: unknown) => void;
}

/**
 * Crea el envio en el courier para un envio con modalidad despacho y lo
 * guarda (auditoria_log, operacion crear_envio_courier). Idempotente: si ya
 * hay uno, lo devuelve sin volver a crearlo. null si el envio es retiro o le
 * faltan datos (bodega del proveedor o direccion de entrega). Lanza si el
 * courier falla.
 */
export function crearEnvioCourier(deps: DepsCourier) {
  return async (usuarioId: number, envioId: number): Promise<EnvioCourierPresentado | null> => {
    const previo = await deps.despachoRepository.envioCourier(envioId);
    if (previo) return { integracion: deps.courier.nombre, courier: previo.courier, codigoSeguimiento: previo.codigoSeguimiento, etiquetaUrl: previo.etiquetaUrl };
    const d = await deps.despachoRepository.datosEnvio(envioId);
    if (!d || d.modalidad !== "despacho") return null;
    if (!d.origen || !d.destino || !d.destinatario) {
      deps.log?.(`El envio ${envioId} no tiene bodega de origen o direccion de entrega: no se crea en el courier`);
      return null;
    }
    const bultos = Math.max(1, d.cajas);
    const creado: EnvioCourier = await deps.courier.crearEnvio({
      referencia: `${d.ordenCodigo}-E${d.envioId}`,
      origen: d.origen,
      destino: d.destino,
      bultos,
      pesoKg: bultos * PESO_POR_BULTO_KG,
      destinatario: d.destinatario,
      descripcion: `Pedido ${d.ordenCodigo}: ${bultos} ${bultos === 1 ? "caja" : "cajas"} de insumos`,
      valorDeclarado: d.subtotal
    });
    await deps.despachoRepository.registrarEnvioCourier({
      usuarioId,
      entidad: "orden_envio",
      entidadId: envioId,
      accion: "editar",
      datosAntes: null,
      datosDespues: {
        operacion: "crear_envio_courier",
        ordenId: d.ordenId,
        integracion: deps.courier.nombre,
        courier: creado.courier,
        codigoSeguimiento: creado.codigoSeguimiento,
        idExterno: creado.idExterno,
        etiquetaUrl: creado.etiquetaUrl
      }
    });
    return { integracion: deps.courier.nombre, courier: creado.courier, codigoSeguimiento: creado.codigoSeguimiento, etiquetaUrl: creado.etiquetaUrl };
  };
}

type DepsOrdenes = { ordenRepository: OrdenRepository; usuarioRepository: UsuarioRepository; ahora?: () => Date };

/**
 * PATCH /ordenes/envios/:id/estado con courier: cambia el estado como
 * siempre y, si queda "despachado", crea el envio en el courier. El cambio de
 * estado ya quedo guardado: si el courier falla, se registra en el log y la
 * respuesta trae `envioCourier: null` (se puede crear despues). Las demas
 * transiciones responden igual que antes (sin `envioCourier`).
 */
export function cambiarEstadoEnvioConCourier(deps: DepsOrdenes & Partial<DepsCourier> & { crearAlDespachar?: boolean }) {
  return async (usuarioId: number, envioId: number, input: unknown) => {
    const r = await cambiarEstadoEnvio(deps)(usuarioId, envioId, input);
    if (r.estado !== "despachado" || !deps.courier || !deps.despachoRepository || deps.crearAlDespachar === false) return r;
    try {
      const envioCourier = await crearEnvioCourier({ despachoRepository: deps.despachoRepository, courier: deps.courier, log: deps.log })(usuarioId, envioId);
      return { ...r, envioCourier };
    } catch (err) {
      deps.log?.(`No se pudo crear el envio ${envioId} en el courier`, err);
      return { ...r, envioCourier: null };
    }
  };
}

/**
 * GET /ordenes/envios/:id/seguimiento: el envio del courier y su estado. Lo
 * ve quien puede ver la orden (comprador dueno, proveedor del envio o admin).
 */
export function seguimientoEnvio(deps: DepsOrdenes & DepsCourier) {
  return async (usuarioId: number, envioId: number) => {
    const envio = await deps.ordenRepository.buscarEnvio(envioId);
    if (!envio) throw new ErrorAplicacion(404, "ENVIO_NO_ENCONTRADO", "Envio no encontrado");
    const orden = await obtenerOrden(deps)(usuarioId, envio.ordenId).catch((err: unknown) => {
      if (err instanceof ErrorAplicacion && err.statusCode === 404) return null;
      throw err;
    });
    if (!orden || !orden.envios.some((e) => e.id === envioId)) throw new ErrorAplicacion(404, "ENVIO_NO_ENCONTRADO", "Envio no encontrado");
    const reg = await deps.despachoRepository.envioCourier(envioId);
    if (!reg) throw new ErrorAplicacion(404, "SIN_ENVIO_COURIER", "Este envio no se despacho por courier");
    let seguimiento;
    try {
      seguimiento = await deps.courier.seguimiento(reg.idExterno);
    } catch (err) {
      deps.log?.(`No se pudo consultar el seguimiento del envio ${envioId}`, err);
      seguimiento = { estado: "desconocido" as const, detalle: "No se pudo consultar al courier", actualizadoEn: null };
    }
    return {
      envioId,
      ordenId: envio.ordenId,
      courier: reg.courier,
      codigoSeguimiento: reg.codigoSeguimiento,
      etiquetaUrl: reg.etiquetaUrl,
      creadoEn: reg.creadoEn,
      ...seguimiento
    };
  };
}
