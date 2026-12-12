import {
  aprobarSolicitudAnticipoSchema,
  comisionAnticipo,
  listarSolicitudesAnticipoQuerySchema,
  rechazarSolicitudAnticipoSchema,
  solicitarAnticipoSchema,
  tramoComisionAnticipo,
  TRAMOS_COMISION_ANTICIPO,
  vistaPreviaAnticipoQuerySchema,
  type CalculoLiquidacion,
  type EnvioElegibleAnticipo,
  type EnvioPendiente,
  type Liquidacion,
  type MotivoEnvioNoElegible,
  type SolicitudAnticipo,
  type UsuarioRepository
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { validar } from "../validacion.js";
import { clp } from "./correo-bloques.js";
import { plantillaAnticipoResuelto, plantillaSolicitudAnticipoAdmin } from "./correos.js";
import {
  calcularLiquidacion,
  fechaChile,
  inicioDiaChile,
  proveedorDelUsuario,
  registrarCorrida,
  sumarDias,
  type DepsCorridas
} from "./liquidaciones.use-cases.js";

// ---------------------------------------------------------------------------
// Deposito anticipado (2026-12-12): el proveedor elige que entregas adelantar
// y SOLICITA; el admin APRUEBA (se liquida con la misma transaccion de la
// tarea semanal, bajo su candado) o RECHAZA con motivo; el proveedor puede
// CANCELAR una pendiente. Las entregas de una solicitud pendiente quedan
// reservadas (no las toma la liquidacion semanal ni otra solicitud).
// Regla de la comision: comisionAnticipo en domain (TRAMOS_COMISION_ANTICIPO).
// Ver docs/decisiones/LIQUIDACION-ANTICIPADA.md.

export type MotivoAnticipoNoDisponible = "SOLICITUD_PENDIENTE" | "ANTICIPO_ABIERTO" | "SIN_PENDIENTES" | "MONTO_INSUFICIENTE";

const MENSAJES_ANTICIPO: Record<MotivoAnticipoNoDisponible, string> = {
  SOLICITUD_PENDIENTE: "Ya tienes una solicitud de depósito anticipado esperando aprobación. Puedes cancelarla o esperar la respuesta de Cotizapp.",
  ANTICIPO_ABIERTO: "Ya tienes un depósito anticipado en curso. Puedes pedir otro cuando Cotizapp lo marque como pagado.",
  SIN_PENDIENTES: "No tienes entregas pendientes de liquidar: no hay nada que adelantar.",
  MONTO_INSUFICIENTE: "Tu acumulado pendiente no alcanza a cubrir la comisión del depósito anticipado."
};

/** Cuantas solicitudes recientes ve el proveedor en su pestaña. */
const SOLICITUDES_RECIENTES = 5;

/**
 * Candado de la tarea "liquidaciones" (el mismo de la tarea programada): corre
 * `fn` solo si nadie mas esta liquidando. La implementa el backend con
 * ejecutarTarea, asi la aprobacion queda tambien en el historial de la tarea.
 */
export type CandadoLiquidaciones = <T>(fn: () => Promise<T>, resumen: (valor: T) => string) => Promise<{ ocupada: true } | { ocupada: false; valor: T }>;

export interface DepsAnticipo extends DepsCorridas {
  usuarioRepository: UsuarioRepository;
  /** ECOMMERCE_URL: el boton del correo al proveedor (su pestaña Liquidaciones). */
  urlEcommerce?: string;
}

export interface DepsAprobacion extends DepsAnticipo {
  candado: CandadoLiquidaciones;
}

/** La solicitud con su tramo (texto), tal como la ven web, mobile y admin. */
export type SolicitudAnticipoVista = SolicitudAnticipo & { tramo: string | null };
const conTramo = (s: SolicitudAnticipo): SolicitudAnticipoVista => {
  const neto = s.montoBruto - s.comision;
  return { ...s, tramo: neto > 0 ? tramoComisionAnticipo(neto).descripcion : null };
};

/** 409 ENVIO_NO_ELEGIBLE con la lista de ids y su motivo (en error.detalle.envios). */
function errorNoElegibles(envios: Array<{ envioId: number; motivo: MotivoEnvioNoElegible }>) {
  return new ErrorAplicacion(
    409,
    "ENVIO_NO_ELEGIBLE",
    `Algunas entregas ya no se pueden adelantar: ${envios.map((e) => `#${e.envioId}`).join(", ")}. Actualiza la lista.`,
    { envios }
  );
}

/** Por que cada id pedido no esta entre los elegibles (solo se miran los envios del proveedor). */
async function motivosNoElegibles(deps: Pick<DepsCorridas, "liquidacionRepository">, proveedorId: number, ids: number[]) {
  const propios = new Map((await deps.liquidacionRepository.estadoEnvios(proveedorId, ids)).map((e) => [e.id, e]));
  return ids.map((envioId) => {
    const e = propios.get(envioId);
    let motivo: MotivoEnvioNoElegible;
    if (!e) motivo = "NO_ENCONTRADO";
    else if (e.liquidacionId !== null) motivo = "YA_LIQUIDADO";
    else if (e.estado !== "entregado") motivo = "NO_ENTREGADO";
    else if (e.solicitudAnticipoId !== null) motivo = "RESERVADO";
    // Propio, entregado, libre: solo en una carrera (se libero recien). Se informa como reservado.
    else motivo = "RESERVADO";
    return { envioId, motivo };
  });
}

const aElegible = (e: EnvioPendiente, c: CalculoLiquidacion["envios"][number]): EnvioElegibleAnticipo => ({
  envioId: e.id,
  ordenId: e.ordenId,
  ordenCodigo: e.ordenCodigo,
  cliente: e.cliente,
  entregadoEn: e.actualizadoEn,
  montoBruto: c.montoBruto,
  comision: c.comision,
  montoNeto: c.montoNeto
});

/** Montos de un anticipo sobre esas entregas: la comision va por tramos sobre la SUMA neta. */
function calcularAnticipo(envios: EnvioPendiente[]) {
  const c = calcularLiquidacion(envios);
  const fee = comisionAnticipo(c.montoNeto);
  return { c, fee, netoARecibir: Math.max(0, c.montoNeto - fee), elegibles: envios.map((e, i) => aElegible(e, c.envios[i]!)) };
}

/**
 * Estado del deposito anticipado para una seleccion de entregas (sin
 * `seleccion` = todas las elegibles). Un id que no es elegible = 409
 * ENVIO_NO_ELEGIBLE.
 */
async function estadoAnticipo(deps: Pick<DepsCorridas, "liquidacionRepository" | "ahora">, proveedorId: number, seleccion?: number[]) {
  const ahora = (deps.ahora ?? (() => new Date()))();
  const [abierta, pendientes, solicitudes] = await Promise.all([
    deps.liquidacionRepository.anticipoAbierto(proveedorId),
    deps.liquidacionRepository.enviosPendientes(proveedorId),
    deps.liquidacionRepository.solicitudesDelProveedor(proveedorId, SOLICITUDES_RECIENTES)
  ]);
  const solicitudPendiente = solicitudes.find((s) => s.estado === "pendiente") ?? null;
  const elegibles = calcularAnticipo(pendientes).elegibles;
  if (seleccion) {
    const disponibles = new Set(pendientes.map((e) => e.id));
    const faltan = seleccion.filter((id) => !disponibles.has(id));
    if (faltan.length) throw errorNoElegibles(await motivosNoElegibles(deps, proveedorId, faltan));
  }
  const elegidos = seleccion ? pendientes.filter((e) => seleccion.includes(e.id)) : pendientes;
  const { c, fee, netoARecibir } = calcularAnticipo(elegidos);
  const desde = elegidos.length ? fechaChile(new Date(Math.min(...elegidos.map((e) => e.actualizadoEn.getTime())))) : null;
  const hasta = elegidos.length ? fechaChile(ahora) : null;
  let motivo: MotivoAnticipoNoDisponible | null = null;
  if (solicitudPendiente) motivo = "SOLICITUD_PENDIENTE";
  else if (abierta) motivo = "ANTICIPO_ABIERTO";
  else if (!elegidos.length || c.montoNeto <= 0) motivo = "SIN_PENDIENTES";
  else if (c.montoNeto <= fee) motivo = "MONTO_INSUFICIENTE";
  return {
    disponible: motivo === null,
    motivo,
    mensaje: motivo ? MENSAJES_ANTICIPO[motivo] : null,
    acumulado: { envios: elegidos.length, montoBruto: c.montoBruto, comision: c.comision, montoNeto: c.montoNeto, desde, hasta },
    comisionAnticipo: c.montoNeto > 0 ? fee : 0,
    netoARecibir,
    tramo: c.montoNeto > 0 ? tramoComisionAnticipo(c.montoNeto).descripcion : null,
    tramos: TRAMOS_COMISION_ANTICIPO.map((t) => t.descripcion),
    /** La liquidacion anticipada aprobada que sigue sin pagarse (a lo mas una). */
    solicitudAbierta: abierta,
    /** La solicitud esperando aprobacion del admin (a lo mas una). */
    solicitudPendiente: solicitudPendiente ? conTramo(solicitudPendiente) : null,
    /** Las ultimas del proveedor (cualquier estado), mas nuevas primero. */
    solicitudes: solicitudes.map(conTramo),
    /** Todas las entregas elegibles (entregadas, sin liquidar y sin reservar), para elegir. */
    elegibles,
    /** Ids usados en el calculo (sin seleccion = todos los elegibles). */
    seleccion: elegidos.map((e) => e.id)
  };
}

/**
 * GET /liquidaciones/anticipada[?envios=12,15]: lo que recibiria si pide el
 * deposito por esas entregas (sin `envios` = todas), y el estado de sus
 * solicitudes. No escribe.
 */
export function vistaPreviaAnticipo(deps: Pick<DepsAnticipo, "liquidacionRepository" | "usuarioRepository" | "ahora">) {
  return async (usuarioId: number, query?: unknown) => {
    const { envios } = validar(vistaPreviaAnticipoQuerySchema, query ?? {});
    return estadoAnticipo(deps, await proveedorDelUsuario(deps, usuarioId), envios);
  };
}

const cambio = () => new ErrorAplicacion(409, "ACUMULADO_CAMBIO", "Tu acumulado cambió desde que lo revisaste. Revisa el nuevo monto y confirma otra vez.");

/** Interno: el calculo dentro de la transaccion no cuadra con lo confirmado. */
class MontoInsuficiente extends Error {}

/**
 * POST /liquidaciones/anticipada: crea la SOLICITUD (no liquida) por las
 * entregas elegidas (`envios`; sin el, todas las elegibles), reservandolas, y
 * avisa a los admins que aprueban liquidaciones. Lo no elegido sigue para la
 * liquidacion semanal (sin comision de anticipo).
 * 409: ENVIO_NO_ELEGIBLE | SOLICITUD_PENDIENTE | ANTICIPO_ABIERTO | SIN_PENDIENTES | MONTO_INSUFICIENTE | ACUMULADO_CAMBIO.
 */
export function solicitarAnticipo(deps: DepsAnticipo) {
  return async (usuarioId: number, input: unknown): Promise<{ solicitud: SolicitudAnticipoVista }> => {
    const { netoConfirmado, envios } = validar(solicitarAnticipoSchema, input ?? {});
    const proveedorId = await proveedorDelUsuario(deps, usuarioId);
    const previa = await estadoAnticipo(deps, proveedorId, envios);
    if (previa.motivo) throw new ErrorAplicacion(409, previa.motivo, MENSAJES_ANTICIPO[previa.motivo]);
    if (previa.netoARecibir !== netoConfirmado) throw cambio();

    const r = await deps.liquidacionRepository
      .crearSolicitud(
        proveedorId,
        previa.seleccion,
        (bloqueados) => {
          // Se calcula sobre lo bloqueado en la transaccion: si no calza con lo confirmado, se revierte todo.
          const { c, fee, netoARecibir, elegibles } = calcularAnticipo(bloqueados);
          if (c.montoNeto <= fee) throw new MontoInsuficiente();
          if (netoARecibir !== netoConfirmado) throw cambio();
          return { montoBruto: c.montoBruto, comision: c.comision, comisionAnticipo: fee, montoNeto: netoARecibir, envios: elegibles };
        },
        usuarioId
      )
      .catch((e: unknown) => {
        if (e instanceof MontoInsuficiente) throw new ErrorAplicacion(409, "MONTO_INSUFICIENTE", MENSAJES_ANTICIPO.MONTO_INSUFICIENTE);
        throw e;
      });
    if (r.resultado === "pendiente_existente") throw new ErrorAplicacion(409, "SOLICITUD_PENDIENTE", MENSAJES_ANTICIPO.SOLICITUD_PENDIENTE);
    if (r.resultado === "sin_envios") throw new ErrorAplicacion(409, "SIN_PENDIENTES", MENSAJES_ANTICIPO.SIN_PENDIENTES);
    if (r.resultado === "no_elegibles") throw errorNoElegibles(await motivosNoElegibles(deps, proveedorId, r.envioIds));
    await avisarAprobadores(deps, r.solicitud);
    return { solicitud: conTramo(r.solicitud) };
  };
}

/** Correo a los admins que aprueban (liquidar_proveedor total). Nunca lanza: la solicitud ya quedo. */
async function avisarAprobadores(deps: DepsAnticipo, s: SolicitudAnticipo) {
  if (!deps.servicioCorreo) return;
  try {
    const para = await deps.liquidacionRepository.correosAprobadores();
    if (!para.length) return;
    await deps.servicioCorreo.enviar(
      plantillaSolicitudAnticipoAdmin({
        para: para.join(", "),
        solicitud: s.id,
        proveedor: s.proveedorNombre,
        cantidad: s.cantidadEnvios,
        bruto: s.montoBruto,
        comisionAnticipo: s.comisionAnticipo,
        neto: s.montoNeto,
        urlLiquidaciones: deps.urlAdmin ? `${deps.urlAdmin.replace(/\/+$/, "")}/liquidaciones` : undefined
      })
    );
  } catch (err) {
    deps.log?.(`No se pudo avisar la solicitud de anticipo ${s.id} a los admins`, err);
  }
}

/** Correo al proveedor con el resultado. Nunca lanza: la resolucion ya quedo. */
async function avisarProveedor(deps: DepsAnticipo, s: SolicitudAnticipo) {
  if (!deps.servicioCorreo || (s.estado !== "aprobada" && s.estado !== "rechazada")) return;
  try {
    const contacto = await deps.liquidacionRepository.contactoProveedor(s.proveedorId);
    if (!contacto?.email) return;
    await deps.servicioCorreo.enviar(
      plantillaAnticipoResuelto({
        para: contacto.email,
        nombreProveedor: contacto.nombre,
        aprobado: s.estado === "aprobada",
        motivo: s.motivoRechazo,
        cantidad: s.cantidadEnvios,
        neto: s.montoNeto,
        urlLiquidaciones: deps.urlEcommerce ? `${deps.urlEcommerce.replace(/\/+$/, "")}/proveedor/liquidaciones` : undefined
      })
    );
  } catch (err) {
    deps.log?.(`No se pudo avisar al proveedor la solicitud de anticipo ${s.id}`, err);
  }
}

const noEncontrada = () => new ErrorAplicacion(404, "SOLICITUD_NO_ENCONTRADA", "Solicitud de depósito anticipado no encontrada");
const noPendiente = (s: SolicitudAnticipo) =>
  new ErrorAplicacion(409, "SOLICITUD_NO_PENDIENTE", `La solicitud #${s.id} ya no está pendiente (está ${s.estado}).`);

/** POST /liquidaciones/anticipada/solicitudes/:id/cancelar (proveedor): libera las entregas. Una ajena = 404. */
export function cancelarSolicitudAnticipo(deps: Pick<DepsAnticipo, "liquidacionRepository" | "usuarioRepository">) {
  return async (usuarioId: number, id: number): Promise<{ solicitud: SolicitudAnticipoVista }> => {
    const proveedorId = await proveedorDelUsuario(deps, usuarioId);
    const r = await deps.liquidacionRepository.cerrarSolicitud(id, { estado: "cancelada", actorId: usuarioId, proveedorId });
    if (r.resultado === "no_existe") throw noEncontrada();
    if (r.resultado === "no_pendiente") throw noPendiente(r.solicitud);
    return { solicitud: conTramo(r.solicitud) };
  };
}

/** GET /liquidaciones/solicitudes (admin). desde/hasta: fecha de la solicitud en hora de Chile. */
export function listarSolicitudesAnticipo(deps: Pick<DepsCorridas, "liquidacionRepository">) {
  return async (input: unknown) => {
    const f = validar(listarSolicitudesAnticipoQuerySchema, input ?? {});
    if (f.desde && f.hasta && f.hasta < f.desde) throw new ErrorAplicacion(400, "VALIDACION", "hasta: no puede ser anterior a desde");
    const { items, total } = await deps.liquidacionRepository.listarSolicitudes({
      estado: f.estado,
      proveedorId: f.proveedorId,
      desde: f.desde ? inicioDiaChile(f.desde) : undefined,
      hasta: f.hasta ? inicioDiaChile(sumarDias(f.hasta, 1)) : undefined,
      pagina: f.pagina,
      tamano: f.tamano
    });
    return { items: items.map(conTramo), pagina: f.pagina, tamano: f.tamano, total, totalPaginas: Math.max(1, Math.ceil(total / f.tamano)) };
  };
}

/** GET /liquidaciones/solicitudes/:id (admin). */
export function obtenerSolicitudAnticipo(deps: Pick<DepsCorridas, "liquidacionRepository">) {
  return async (id: number) => {
    const s = Number.isInteger(id) && id > 0 ? await deps.liquidacionRepository.buscarSolicitud(id) : null;
    if (!s) throw noEncontrada();
    return conTramo(s);
  };
}

/** Interno: al aprobar, el monto de ahora no es el que el admin confirmo. */
class MontoDistinto extends Error {
  constructor(readonly calculo: { montoBruto: number; comision: number; comisionAnticipo: number; montoNeto: number; tramo: string | null }) {
    super("monto distinto");
  }
}

/**
 * POST /liquidaciones/solicitudes/:id/aprobar (admin): liquida las entregas
 * reservadas con la misma transaccion de la tarea semanal, bajo su candado;
 * crea la corrida (Excel de nomina y correo al banco) y avisa al proveedor.
 * Recalcula: si el neto no es `netoConfirmado`, 409 ACUMULADO_CAMBIO con el
 * calculo nuevo en `detalle` (el admin puede aprobar con ese neto o rechazar).
 * 409: SOLICITUD_NO_PENDIENTE | ACUMULADO_CAMBIO | ENVIO_NO_ELEGIBLE | MONTO_INSUFICIENTE | LIQUIDACION_EN_CURSO.
 */
export function aprobarSolicitudAnticipo(deps: DepsAprobacion) {
  return async (
    id: number,
    input: unknown,
    actorId: number
  ): Promise<{ solicitud: SolicitudAnticipoVista; liquidacion: Liquidacion; corridaId: number | null }> => {
    const { netoConfirmado } = validar(aprobarSolicitudAnticipoSchema, input ?? {});
    const ahora = (deps.ahora ?? (() => new Date()))();
    const r = await deps.candado(
      async () =>
        deps.liquidacionRepository
          .aprobarSolicitud(
            id,
            (envios) => {
              const c = calcularLiquidacion(envios);
              const fee = comisionAnticipo(c.montoNeto);
              const neto = c.montoNeto - fee;
              if (c.montoNeto <= fee) throw new MontoInsuficiente();
              if (neto !== netoConfirmado) {
                throw new MontoDistinto({ montoBruto: c.montoBruto, comision: c.comision, comisionAnticipo: fee, montoNeto: neto, tramo: tramoComisionAnticipo(c.montoNeto).descripcion });
              }
              return {
                ...c,
                comisionAnticipo: fee,
                montoNeto: neto,
                periodoDesde: fechaChile(new Date(Math.min(...envios.map((e) => e.actualizadoEn.getTime())))),
                periodoHasta: fechaChile(ahora)
              };
            },
            actorId
          )
          .catch((e: unknown) => {
            if (e instanceof MontoInsuficiente) throw new ErrorAplicacion(409, "MONTO_INSUFICIENTE", "Con los montos de hoy, las entregas no alcanzan a cubrir la comisión del anticipo: rechaza la solicitud.");
            if (e instanceof MontoDistinto) {
              throw new ErrorAplicacion(
                409,
                "ACUMULADO_CAMBIO",
                `El monto de la solicitud cambió: ahora el proveedor recibiría ${clp(e.calculo.montoNeto)}. Revisa y aprueba con el monto nuevo, o recházala.`,
                e.calculo
              );
            }
            throw e;
          }),
      (x) => (x.resultado === "ok" ? `Depósito anticipado aprobado (solicitud #${id}): liquidación #${x.liquidacion.id}, neto ${clp(x.liquidacion.montoNeto)}` : `Solicitud #${id}: ${x.resultado}`)
    );
    if (r.ocupada) {
      throw new ErrorAplicacion(409, "LIQUIDACION_EN_CURSO", "Se están procesando las liquidaciones en este momento. Inténtalo de nuevo en unos minutos.");
    }
    const x = r.valor;
    if (x.resultado === "no_existe") throw noEncontrada();
    if (x.resultado === "no_pendiente") throw noPendiente(x.solicitud);
    if (x.resultado === "envios_perdidos") {
      throw errorNoElegibles(x.envioIds.map((envioId) => ({ envioId, motivo: "YA_LIQUIDADO" as const })));
    }
    let corridaId: number | null = null;
    try {
      const { corrida } = await registrarCorrida(deps)({
        tipo: "anticipada",
        origen: "proveedor",
        periodoDesde: x.liquidacion.periodoDesde,
        periodoHasta: x.liquidacion.periodoHasta,
        creadaPor: actorId,
        liquidacionIds: [x.liquidacion.id]
      });
      corridaId = corrida.id;
    } catch (err) {
      // La liquidacion ya quedo: el admin la ve igual (sin Excel propio).
      deps.log?.(`No se pudo registrar la corrida del deposito anticipado ${x.liquidacion.id}`, err);
    }
    await avisarProveedor(deps, x.solicitud);
    return { solicitud: conTramo(x.solicitud), liquidacion: { ...x.liquidacion, corridaId }, corridaId };
  };
}

/** POST /liquidaciones/solicitudes/:id/rechazar (admin): motivo obligatorio, libera las entregas y avisa al proveedor. */
export function rechazarSolicitudAnticipo(deps: DepsAnticipo) {
  return async (id: number, input: unknown, actorId: number): Promise<{ solicitud: SolicitudAnticipoVista }> => {
    const { motivo } = validar(rechazarSolicitudAnticipoSchema, input ?? {});
    const r = await deps.liquidacionRepository.cerrarSolicitud(id, { estado: "rechazada", actorId, motivo });
    if (r.resultado === "no_existe") throw noEncontrada();
    if (r.resultado === "no_pendiente") throw noPendiente(r.solicitud);
    await avisarProveedor(deps, r.solicitud);
    return { solicitud: conTramo(r.solicitud) };
  };
}
