import {
  anularLineasSchema,
  TEXTO_MOTIVO_ANULACION,
  type DocumentoTributarioRepository,
  type EventoEnvio,
  type MotivoAnulacion,
  type ModeracionRepository,
  type OrdenEnvioEstado,
  type OrdenLinea,
  type OrdenRepository,
  type PlanAnulacion,
  type RegistroAuditoria,
  type ServicioCorreo,
  type UsuarioRepository
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { validar } from "../validacion.js";
import { clp, TEXTO_ESTADO_ENVIO_CORREO } from "./correo-bloques.js";
import { enviarEstadoPedido, enviarProductosAnulados } from "./correos.js";
import { NOMBRE_DTE } from "./documento-pdf.js";
import { urlPdf } from "./documentos-tributarios.use-cases.js";
import { envioCorreo } from "./notificar-orden-pagada.use-case.js";
import { estadoOrdenDesdeEnvios, resolverAlcance, siguienteEstadoEnvio } from "./ordenes.use-cases.js";
import { crearReembolso, type DevolverDinero } from "./reembolsos.use-cases.js";
import { cambiarEstadoEnvioConCourier } from "./despachos.use-cases.js";

// Ordenes de venta del proveedor, 2026-12-12 (revision de Samuel para la
// presentacion): el detalle completo de un envio (que preparar, cliente,
// entrega, montos, documentos, historial y calificacion), el resumen para el
// badge y el aviso de nueva orden, la anulacion de lineas con su reembolso y
// el correo al comprador por cada cambio de estado.
// Logica de reembolso: docs/decisiones/REEMBOLSOS-Y-ANULACIONES.md.

interface DepsBase {
  ordenRepository: OrdenRepository;
  usuarioRepository: UsuarioRepository;
}

async function proveedorDeSesion(deps: DepsBase, usuarioId: number): Promise<number> {
  const ctx = await deps.usuarioRepository.buscarPorId(usuarioId);
  if (!ctx || ctx.usuario.estado !== "activo") throw new ErrorAplicacion(401, "UNAUTHORIZED", "Sesion invalida");
  const alcance = resolverAlcance(ctx);
  if (alcance.tipo !== "proveedor") throw new ErrorAplicacion(403, "SOLO_PROVEEDORES", "Solo un proveedor tiene ordenes de venta");
  return alcance.proveedorId;
}

/** Envio del proveedor; uno ajeno es indistinguible de uno inexistente. */
async function envioPropio(deps: DepsBase, proveedorId: number, envioId: number) {
  const envio = await deps.ordenRepository.buscarEnvio(envioId);
  if (!envio || envio.proveedorId !== proveedorId) throw new ErrorAplicacion(404, "ENVIO_NO_ENCONTRADO", "Envio no encontrado");
  return envio;
}

/** Estados desde los que el proveedor puede anular lineas: antes de que el pedido salga. */
export const ESTADOS_ANULABLES: readonly OrdenEnvioEstado[] = ["por_despachar", "en_preparacion"];

// ---------------------------------------------------------------------------
// GET /proveedor/ventas/resumen

/** Badge de "Ordenes" y aviso de nueva orden: por despachar, en preparacion y la ultima venta. */
export function resumenVentasProveedor(deps: DepsBase) {
  return async (usuarioId: number) => {
    const proveedorId = await proveedorDeSesion(deps, usuarioId);
    const r = await deps.ordenRepository.resumenVentas(proveedorId);
    return { porDespachar: r.porDespachar, enPreparacion: r.enPreparacion, pendientes: r.porDespachar + r.enPreparacion, ultima: r.ultima };
  };
}

// ---------------------------------------------------------------------------
// GET /proveedor/ventas/:id

const ETIQUETA_ESTADO: Record<OrdenEnvioEstado, string> = {
  por_despachar: "Por despachar",
  en_preparacion: "En preparación",
  listo_retiro: "Listo para retiro",
  despachado: "Despachado",
  entregado: "Entregado",
  cancelado: "Cancelado"
};

export interface EventoHistorial {
  fecha: Date;
  tipo: "creada" | "pagada" | "estado" | "anulacion" | "courier" | "correo" | "calificacion";
  /** Solo en tipo "estado": el estado al que paso. */
  estado?: OrdenEnvioEstado;
  texto: string;
  usuario: string | null;
}

const PLURAL = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Lo que dice cada fila de auditoria del envio; null = no se muestra. */
export function eventoHistorial(e: EventoEnvio): EventoHistorial | null {
  const d = (e.datosDespues ?? {}) as Record<string, unknown>;
  const base = { fecha: e.creadoEn, usuario: e.usuarioNombre };
  switch (d.operacion) {
    case "cambiar_estado_envio": {
      const estado = d.estado as OrdenEnvioEstado;
      if (!ETIQUETA_ESTADO[estado]) return null;
      return { ...base, tipo: "estado", estado, texto: ETIQUETA_ESTADO[estado] };
    }
    case "anular_lineas": {
      const n = Array.isArray(d.lineas) ? d.lineas.length : 0;
      const motivo = TEXTO_MOTIVO_ANULACION[d.motivo as MotivoAnulacion] ?? "Otro motivo";
      const detalle = typeof d.detalle === "string" && d.detalle ? `: ${d.detalle}` : "";
      const monto = typeof d.monto === "number" ? ` · se devuelven ${clp(d.monto)}` : "";
      return { ...base, tipo: "anulacion", texto: `Anulaste ${PLURAL(n, "producto", "productos")} (${motivo}${detalle})${monto}` };
    }
    case "crear_envio_courier":
      return {
        ...base,
        tipo: "courier",
        texto: `Envío creado en el courier${typeof d.courier === "string" && d.courier ? ` ${d.courier}` : ""}${typeof d.codigoSeguimiento === "string" ? ` · código ${d.codigoSeguimiento}` : ""}`
      };
    case "correo_estado_envio":
    case "correo_productos_anulados": {
      const que = d.operacion === "correo_productos_anulados" ? "productos anulados" : TEXTO_ESTADO_ENVIO_CORREO[d.estado as OrdenEnvioEstado] ?? "cambio de estado";
      return { ...base, tipo: "correo", texto: d.resultado === "ok" ? `Avisamos al comprador por correo (${que})` : `No pudimos enviar el correo al comprador (${que})` };
    }
    default:
      return null;
  }
}

function presentarLinea(l: OrdenLinea) {
  return {
    id: l.id,
    ofertaId: l.ofertaId,
    productoId: l.productoId,
    nombreProducto: l.nombreProducto,
    formato: l.formato,
    precioUnitario: l.precioUnitario,
    cantidad: l.cantidad,
    totalLinea: l.totalLinea,
    anulada: l.anuladaEn
      ? {
          en: l.anuladaEn,
          motivo: l.motivoAnulacion ?? "otro",
          motivoTexto: TEXTO_MOTIVO_ANULACION[l.motivoAnulacion ?? "otro"],
          detalle: l.detalleAnulacion ?? null
        }
      : null
  };
}

/** Detalle completo de una venta: lo que el proveedor necesita para prepararla y entregarla. */
export function detalleVentaProveedor(deps: DepsBase) {
  return async (usuarioId: number, envioId: number) => {
    const proveedorId = await proveedorDeSesion(deps, usuarioId);
    const envio = await envioPropio(deps, proveedorId, envioId);
    const [oc, extras] = await Promise.all([
      deps.ordenRepository.buscarPorId(envio.ordenId, { tipo: "proveedor", proveedorId }),
      deps.ordenRepository.extrasVenta(envioId)
    ]);
    const e = oc?.envios.find((x) => x.id === envioId);
    if (!oc || !e) throw new ErrorAplicacion(404, "ENVIO_NO_ENCONTRADO", "Envio no encontrado");
    const { orden } = oc;

    const lineas = (e.lineas ?? []).map(presentarLinea);
    const anulado = lineas.filter((l) => l.anulada).reduce((t, l) => t + l.totalLinea, 0);
    const despacho = e.costoDespacho ?? 0;
    // Si se anulo todo, el despacho tambien se devolvio: el proveedor no lo recibe.
    const todoAnulado = lineas.length > 0 && lineas.every((l) => l.anulada);
    const comision = e.comisionMonto ?? 0;
    const recibes = e.estado === "cancelado" ? 0 : e.subtotal + despacho - comision;

    const historial: EventoHistorial[] = [{ fecha: orden.creadaEn, tipo: "creada", texto: "Orden creada", usuario: null }];
    if (orden.pagadoEn) historial.push({ fecha: orden.pagadoEn, tipo: "pagada", texto: "Pago aprobado: te llegó la orden", usuario: null });
    for (const ev of extras.eventos) {
      const h = eventoHistorial(ev);
      if (h) historial.push(h);
    }
    if (e.calificacion) {
      historial.push({ fecha: e.calificacion.creadaEn, tipo: "calificacion", texto: `El comprador te calificó con ${e.calificacion.puntaje} de 5`, usuario: null });
    }
    historial.sort((a, b) => a.fecha.getTime() - b.fecha.getTime());

    const compartida = extras.enviosEnOrden > 1;
    const documentos = extras.documentos.map((d) => {
      const propio = d.ordenEnvioId === envioId;
      // Guia de su envio y notas de credito de sus anulaciones: con monto y PDF. La boleta o factura de la
      // orden: solo tipo y folio si la orden tiene otros proveedores (su total no es del proveedor).
      return {
        id: d.id,
        tipoDte: d.tipoDte,
        tipoNombre: NOMBRE_DTE[d.tipoDte] ?? "DOCUMENTO",
        folio: d.folio,
        total: propio || !compartida ? d.total : null,
        emitidoEn: d.emitidoEn,
        pdfUrl: propio && (d.tipoDte === 52 || d.tipoDte === 61) ? urlPdf(d.id) : null
      };
    });

    const anulable = ESTADOS_ANULABLES.includes(e.estado) && orden.estadoPago === "pagado" && orden.estado !== "reembolsada";
    return {
      envioId: e.id,
      ordenId: orden.id,
      folio: orden.codigo,
      estado: e.estado,
      ordenEstado: orden.estado,
      estadoPago: orden.estadoPago,
      modalidad: e.modalidad,
      plazoHoras: e.plazoHoras,
      creadaEn: orden.creadaEn,
      pagadoEn: orden.pagadoEn,
      actualizadoEn: e.actualizadoEn,
      requiereFactura: orden.requiereFactura,
      siguiente: siguienteEstadoEnvio(e.modalidad, e.estado, orden.estado),
      puedeAnular: anulable && lineas.some((l) => !l.anulada),
      cliente: {
        organizacionId: extras.cliente.organizacionId,
        nombre: extras.cliente.nombre,
        razonSocial: extras.cliente.razonSocial,
        rut: extras.cliente.rut,
        email: extras.cliente.email,
        telefono: extras.cliente.telefono,
        contacto: { nombre: extras.cliente.contactoNombre, email: extras.cliente.contactoEmail, telefono: extras.cliente.contactoTelefono }
      },
      direccionEntrega: e.modalidad === "despacho" ? oc.direccionEntrega : null,
      puntoRetiro: e.puntoRetiro ?? null,
      courier: e.courier ?? null,
      lineas,
      montos: {
        productos: e.subtotal,
        anulado,
        despacho,
        despachoDevuelto: todoAnulado ? despacho : 0,
        comisionPct: e.comisionPct,
        comision,
        recibes,
        liquidacion: extras.liquidacion
      },
      documentos,
      historial,
      calificacion: e.calificacion ?? null
    };
  };
}

// ---------------------------------------------------------------------------
// Correo al comprador por cambio de estado (nunca lanza)

interface DepsCorreo extends DepsBase {
  servicioCorreo?: ServicioCorreo;
  /** Base de Mis pedidos (ej. https://.../pedidos); el enlace es <base>/<id>. */
  urlPedidos?: string;
  log?: (mensaje: string, error?: unknown) => void;
}

const urlPedido = (base: string | undefined, ordenId: number) => (base ? `${base.replace(/\/$/, "")}/${ordenId}` : undefined);

/**
 * Avisa al comprador el estado actual de la parte de un proveedor. Se llama
 * despues de confirmar el cambio: si el correo falla se registra en
 * auditoria_log (operacion correo_estado_envio, resultado "error") y el cambio
 * de estado queda igual. Nunca lanza.
 */
export function notificarEstadoEnvio(deps: DepsCorreo) {
  return async (
    envioId: number,
    estado: OrdenEnvioEstado,
    opciones: { usuarioId?: number | null; codigoSeguimiento?: string | null } = {}
  ): Promise<"ok" | "error" | "omitido"> => {
    if (!deps.servicioCorreo || estado === "por_despachar") return "omitido";
    let resultado: "ok" | "error" | "omitido" = "omitido";
    let error: string | null = null;
    let para: string | null = null;
    try {
      const envio = await deps.ordenRepository.buscarEnvio(envioId);
      const oc = envio ? await deps.ordenRepository.buscarPorId(envio.ordenId, { tipo: "todas" }) : null;
      const e = oc?.envios.find((x) => x.id === envioId);
      const comprador = oc ? await deps.usuarioRepository.buscarPorId(oc.orden.usuarioId) : null;
      if (!oc || !e || !comprador) return "omitido";
      para = comprador.usuario.email;
      await enviarEstadoPedido(deps.servicioCorreo, {
        para,
        nombre: comprador.usuario.nombre,
        folio: oc.orden.codigo,
        urlPedido: urlPedido(deps.urlPedidos, oc.orden.id),
        detalle: { estado, envio: envioCorreo(e, oc.direccionEntrega), codigoSeguimiento: opciones.codigoSeguimiento ?? null }
      });
      resultado = "ok";
    } catch (err) {
      resultado = "error";
      error = (err instanceof Error ? err.message : String(err)).slice(0, 300);
      deps.log?.(`No se pudo enviar el correo de estado del envio ${envioId}`, err);
    }
    await auditarCorreo(deps, {
      usuarioId: opciones.usuarioId ?? null,
      envioId,
      datos: { operacion: "correo_estado_envio", estado, resultado, para, error }
    });
    return resultado;
  };
}

/**
 * PATCH /ordenes/envios/:id/estado con el aviso al comprador: cambia el estado
 * (y crea el envio en el courier al despachar, KAN-215) y despues manda el
 * correo. El correo nunca cambia la respuesta del cambio de estado; su
 * resultado sale aparte en `correoComprador` ("ok" | "error" | "omitido").
 */
export function cambiarEstadoEnvioConAviso(deps: Parameters<typeof cambiarEstadoEnvioConCourier>[0] & DepsCorreo) {
  return async (usuarioId: number, envioId: number, input: unknown) => {
    const r = await cambiarEstadoEnvioConCourier(deps)(usuarioId, envioId, input);
    const codigo = "envioCourier" in r ? (r.envioCourier?.codigoSeguimiento ?? null) : null;
    const correoComprador = await notificarEstadoEnvio(deps)(envioId, r.estado, { usuarioId, codigoSeguimiento: codigo });
    return { ...r, correoComprador };
  };
}

async function auditarCorreo(deps: DepsCorreo, r: { usuarioId: number | null; envioId: number; datos: Record<string, unknown> }) {
  try {
    await deps.ordenRepository.registrarAuditoria({
      usuarioId: r.usuarioId,
      entidad: "orden_envio",
      entidadId: r.envioId,
      accion: "editar",
      datosAntes: null,
      datosDespues: r.datos
    });
  } catch (err) {
    deps.log?.(`No se pudo registrar el correo del envio ${r.envioId}`, err);
  }
}

// ---------------------------------------------------------------------------
// POST /proveedor/ventas/:id/anular

interface DepsAnulacion extends DepsCorreo {
  documentoRepository: DocumentoTributarioRepository;
  emisorRut?: string;
  devolverDinero?: DevolverDinero;
  pasarelaNombre?: string;
  moderacionRepository?: ModeracionRepository;
}

export type ResultadoReembolsoAnulacion =
  | {
      resultado: "ok";
      notaCredito: { id: number; folio: number; total: number };
      devolucionPasarela: "ok" | "error" | "no_integrada";
    }
  | { resultado: "error"; notaCredito: null; devolucionPasarela: null; error: string }
  | { resultado: "omitido"; notaCredito: null; devolucionPasarela: null };

/**
 * El proveedor anula una o mas lineas de su envio antes de despacharlo. En
 * orden, y cada paso sin deshacer el anterior:
 *  1. Una transaccion marca las lineas (fecha, motivo y detalle), baja el
 *     subtotal y la comision del envio (lo que se liquida), lo cancela si no le
 *     quedan lineas, recalcula el estado y la comision total de la orden y
 *     audita (operacion anular_lineas).
 *  2. Reembolso parcial por el flujo de siempre (crearReembolso): nota de
 *     credito ligada al envio + devolucion por la pasarela del pago. Monto =
 *     lineas anuladas + el despacho si se anulo todo lo del proveedor. Si
 *     falla, la anulacion queda y el reembolso se hace a mano desde el admin
 *     (Reembolsos); la respuesta lo dice.
 *  3. Correo al comprador (productos_anulados), auditado. Nunca lanza.
 */
export function anularLineasVenta(deps: DepsAnulacion) {
  return async (usuarioId: number, envioId: number, input: unknown) => {
    const proveedorId = await proveedorDeSesion(deps, usuarioId);
    const dto = validar(anularLineasSchema, input);
    await envioPropio(deps, proveedorId, envioId);
    const pedidas = [...new Set(dto.lineas)];

    let resumen:
      | {
          ordenId: number;
          folio: string;
          estado: OrdenEnvioEstado;
          ordenEstado: string;
          lineas: OrdenLinea[];
          montoLineas: number;
          despachoDevuelto: number;
          subtotal: number;
          comision: number;
        }
      | undefined;

    await deps.ordenRepository.anularLineas(envioId, async (c): Promise<PlanAnulacion> => {
      if (c.orden.estado === "pendiente_pago" || c.orden.estadoPago !== "pagado") {
        if (c.orden.estado === "reembolsada") throw new ErrorAplicacion(409, "ORDEN_REEMBOLSADA", "La orden fue reembolsada");
        throw new ErrorAplicacion(409, "ORDEN_NO_PAGADA", "La orden aun no esta pagada");
      }
      if (c.orden.estado === "reembolsada") throw new ErrorAplicacion(409, "ORDEN_REEMBOLSADA", "La orden fue reembolsada");
      if (!ESTADOS_ANULABLES.includes(c.envio.estado)) {
        throw new ErrorAplicacion(409, "ENVIO_NO_ANULABLE", "Solo se pueden anular productos antes de despachar o dejar listo el retiro", {
          estado: c.envio.estado
        });
      }
      const ajenas = pedidas.filter((id) => !c.lineas.some((l) => l.id === id));
      if (ajenas.length) throw new ErrorAplicacion(400, "LINEA_INVALIDA", "Alguno de los productos no es de este envio", { lineas: ajenas });
      const yaAnuladas = c.lineas.filter((l) => pedidas.includes(l.id) && l.anuladaEn);
      if (yaAnuladas.length) {
        throw new ErrorAplicacion(409, "LINEA_YA_ANULADA", "Alguno de los productos ya estaba anulado", { lineas: yaAnuladas.map((l) => l.id) });
      }

      const anuladas = c.lineas.filter((l) => pedidas.includes(l.id));
      const vigentes = c.lineas.filter((l) => !l.anuladaEn && !pedidas.includes(l.id));
      const subtotal = vigentes.reduce((t, l) => t + l.totalLinea, 0);
      const pct = Number(c.envio.comisionPct) || 0;
      const comisionMonto = Math.round((subtotal * pct) / 100);
      const todo = vigentes.length === 0;
      const estadoEnvio: OrdenEnvioEstado = todo ? "cancelado" : c.envio.estado;
      const estados = c.hermanos.map((h) => (h.id === c.envio.id ? estadoEnvio : h.estado));
      const estadoOrden = estadoOrdenDesdeEnvios(estados) ?? c.orden.estado;
      const montoLineas = anuladas.reduce((t, l) => t + l.totalLinea, 0);
      const despachoDevuelto = todo ? (c.envio.costoDespacho ?? 0) : 0;
      const detalle = dto.detalle ?? null;

      const auditoria: RegistroAuditoria[] = [
        {
          usuarioId,
          entidad: "orden_envio",
          entidadId: c.envio.id,
          accion: "editar",
          datosAntes: { estado: c.envio.estado, subtotal: c.envio.subtotal, comisionMonto: c.envio.comisionMonto },
          datosDespues: {
            operacion: "anular_lineas",
            ordenId: c.orden.id,
            lineas: anuladas.map((l) => ({ id: l.id, producto: l.nombreProducto, cantidad: l.cantidad, total: l.totalLinea })),
            motivo: dto.motivo,
            detalle,
            subtotal,
            comisionMonto,
            estado: estadoEnvio,
            despachoDevuelto,
            monto: montoLineas + despachoDevuelto
          }
        }
      ];
      if (estadoOrden !== c.orden.estado) {
        auditoria.push({
          usuarioId,
          entidad: "orden",
          entidadId: c.orden.id,
          accion: "editar",
          datosAntes: { estado: c.orden.estado },
          datosDespues: { operacion: "recalcular_estado_orden", estado: estadoOrden, envioId: c.envio.id }
        });
      }
      resumen = {
        ordenId: c.orden.id,
        folio: c.orden.codigo,
        estado: estadoEnvio,
        ordenEstado: estadoOrden,
        lineas: anuladas,
        montoLineas,
        despachoDevuelto,
        subtotal,
        comision: comisionMonto
      };
      return {
        lineasIds: anuladas.map((l) => l.id),
        motivo: dto.motivo,
        detalle,
        subtotal,
        comisionMonto,
        comisionRestada: c.envio.comisionMonto - comisionMonto,
        estadoEnvio,
        estadoOrden,
        auditoria
      };
    });
    const r = resumen as NonNullable<typeof resumen>;
    const monto = r.montoLineas + r.despachoDevuelto;
    const motivoTexto = TEXTO_MOTIVO_ANULACION[dto.motivo] + (dto.detalle ? `: ${dto.detalle}` : "");

    // 2. Reembolso por el flujo existente (nota de credito + pasarela).
    let reembolso: ResultadoReembolsoAnulacion = { resultado: "omitido", notaCredito: null, devolucionPasarela: null };
    if (monto > 0) {
      try {
        const nr = await crearReembolso(deps)(
          usuarioId,
          r.ordenId,
          { monto, motivo: `Anulación del proveedor (${r.lineas.length} ${r.lineas.length === 1 ? "producto" : "productos"}): ${motivoTexto}`.slice(0, 300) },
          { ordenEnvioId: envioId, origen: "anulacion_proveedor" }
        );
        reembolso = {
          resultado: "ok",
          notaCredito: { id: nr.notaCredito.id, folio: nr.notaCredito.folio, total: nr.notaCredito.total },
          devolucionPasarela: nr.devolucionPasarela
        };
      } catch (err) {
        const mensaje = (err instanceof Error ? err.message : String(err)).slice(0, 300);
        reembolso = { resultado: "error", notaCredito: null, devolucionPasarela: null, error: mensaje };
        deps.log?.(`No se pudo reembolsar la anulacion del envio ${envioId}`, err);
        await auditarCorreo(deps, {
          usuarioId,
          envioId,
          datos: { operacion: "reembolso_anulacion_pendiente", ordenId: r.ordenId, monto, error: mensaje }
        });
      }
    }

    // 3. Correo al comprador (nunca rompe la anulacion).
    let correo: "ok" | "error" | "omitido" = "omitido";
    if (deps.servicioCorreo) {
      let para: string | null = null;
      let error: string | null = null;
      try {
        const oc = await deps.ordenRepository.buscarPorId(r.ordenId, { tipo: "todas" });
        const e = oc?.envios.find((x) => x.id === envioId);
        const comprador = oc ? await deps.usuarioRepository.buscarPorId(oc.orden.usuarioId) : null;
        if (oc && e && comprador) {
          para = comprador.usuario.email;
          await enviarProductosAnulados(deps.servicioCorreo, {
            para,
            nombre: comprador.usuario.nombre,
            folio: oc.orden.codigo,
            motivo: motivoTexto.charAt(0).toLowerCase() + motivoTexto.slice(1),
            urlPedido: urlPedido(deps.urlPedidos, oc.orden.id),
            detalle: {
              proveedor: e.proveedorNombre,
              lineas: r.lineas.map((l) => ({ producto: l.nombreProducto, formato: l.formato, cajas: l.cantidad, precioCaja: l.precioUnitario, total: l.totalLinea })),
              despachoDevuelto: r.despachoDevuelto || null,
              total: monto
            }
          });
          correo = "ok";
        }
      } catch (err) {
        correo = "error";
        error = (err instanceof Error ? err.message : String(err)).slice(0, 300);
        deps.log?.(`No se pudo enviar el correo de anulacion del envio ${envioId}`, err);
      }
      if (correo !== "omitido") {
        await auditarCorreo(deps, { usuarioId, envioId, datos: { operacion: "correo_productos_anulados", resultado: correo, para, error, monto } });
      }
    }

    return {
      envioId,
      ordenId: r.ordenId,
      folio: r.folio,
      estado: r.estado,
      ordenEstado: r.ordenEstado,
      lineasAnuladas: r.lineas.map((l) => l.id),
      monto,
      despachoDevuelto: r.despachoDevuelto,
      subtotal: r.subtotal,
      comision: r.comision,
      reembolso,
      correo
    };
  };
}
