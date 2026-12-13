import {
  buscarReembolsoQuerySchema,
  crearReembolsoSchema,
  pasarelaDeOrden,
  type ContextoEmision,
  type DevolucionRegistrada,
  type DocumentoTributarioRepository,
  type ModeracionRepository
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { validar } from "../validacion.js";
import { abrirCasoModeracion } from "./moderacion.use-cases.js";
import { desglosarIva, emitirDocumentosOrden, presentarDocumento, urlPdf } from "./documentos-tributarios.use-cases.js";

// KAN-120. Reembolso total o parcial = nota de credito (DTE 61, simulada) + actualizacion del pago.
// Decisiones (el enum estado_pago no tiene "parcial"):
//  - No existe tabla de reembolsos: el acumulado reembolsado = suma de las notas de credito (61) de la orden;
//    el historial y el motivo salen de esas notas + auditoria_log (accion "reembolsar", entidad "orden").
//  - Parcial: estado_pago sigue 'pagado' y la orden no cambia; el saldo reembolsable baja.
//  - Total acumulado (== orden.total): estado_pago = 'reembolsado' y orden.estado = 'reembolsada'.
//  - No cancela envios ni toca liquidaciones (eso es un flujo operativo aparte).

/**
 * PUNTO DE EXTENSION (KAN-148, pasarela de pago): si se entrega `devolverDinero`, se invoca DESPUES de confirmar
 * la transaccion con el monto y la referencia de la pasarela de la orden para devolver el dinero al cliente.
 * Sin hook, el reembolso solo registra el documento y el estado (devolucionPasarela = "no_integrada").
 *
 * Orden y consistencia: la nota de credito y el estado de la orden se confirman primero (una transaccion);
 * despues se llama a la pasarela. Si la pasarela falla, el reembolso queda registrado y la devolucion queda
 * "error" para reintentarla a mano: nunca se revierte la nota ni se deja la orden a medias. El resultado
 * (ok o error, la referencia de la transaccion y la de la devolucion) se guarda en auditoria_log
 * (operacion "devolucion_pasarela") y sale en cada item del historial (`devolucion`).
 */
export interface SolicitudDevolucion {
  ordenId: number;
  ordenCodigo: string;
  monto: number;
  referenciaPasarela: string | null;
  notaCreditoId: number;
  /** KAN-233: pasarela con que se pago la orden (pasarelaDeOrden); null si no se reconoce. */
  pasarela: string | null;
}
/**
 * Lo que devuelve la pasarela; void = sin referencia. Lanza si la devolucion falla. `pasarela`: la que
 * devolvio (para el registro); un error puede traer la que lo intento en su propiedad `pasarela`.
 */
export type DevolverDinero = (
  s: SolicitudDevolucion
) => Promise<{ referencia: string | null; tipo?: string | null; pasarela?: string } | void>;

interface Deps {
  documentoRepository: DocumentoTributarioRepository;
  emisorRut?: string;
  devolverDinero?: DevolverDinero;
  /** Nombre de la pasarela que devuelve ("webpay", "paypal"), para el registro. */
  pasarelaNombre?: string;
  /** KAN-155: si se entrega, cada reembolso abre un caso de moderacion "reembolso" para revisarlo. */
  moderacionRepository?: ModeracionRepository;
  log?: (mensaje: string, error?: unknown) => void;
}

const sumaNotas = (ctx: ContextoEmision) => ctx.documentos.filter((d) => d.tipoDte === 61).reduce((t, d) => t + d.total, 0);

async function resumen(deps: Deps, ordenId: number) {
  const ctx = await deps.documentoRepository.contextoOrden(ordenId);
  if (!ctx) throw new ErrorAplicacion(404, "ORDEN_NO_ENCONTRADA", "Orden no encontrada");
  const registros = await deps.documentoRepository.listarReembolsos(ordenId);
  const reembolsado = sumaNotas(ctx);
  const saldo = Math.max(0, ctx.orden.total - reembolsado);
  return {
    orden: {
      id: ctx.orden.id,
      codigo: ctx.orden.codigo,
      estado: ctx.orden.estado,
      estadoPago: ctx.orden.estadoPago,
      total: ctx.orden.total,
      pagadoEn: ctx.orden.pagadoEn,
      cliente: ctx.clienteNombre,
      organizacion: ctx.organizacionNombre
    },
    reembolsado,
    saldo,
    reembolsable: ctx.orden.estadoPago === "pagado" && saldo > 0,
    items: registros.map((r) => ({
      id: r.nota.id,
      folio: r.nota.folio,
      monto: r.nota.total,
      motivo: r.motivo,
      usuarioId: r.usuarioId,
      creadoEn: r.creadoEn,
      pdfUrl: urlPdf(r.nota.id),
      devolucion: presentarDevolucion(r.devolucion ?? null)
    }))
  };
}

/** Devolucion por pasarela de una nota: sin registro = "no_integrada" (no se intento). */
function presentarDevolucion(d: DevolucionRegistrada | null) {
  if (!d) return { resultado: "no_integrada" as const, pasarela: null, referencia: null, tipo: null, error: null, creadoEn: null };
  return { resultado: d.resultado, pasarela: d.pasarela, referencia: d.referencia, tipo: d.tipo, error: d.error, creadoEn: d.creadoEn };
}

export function listarReembolsosOrden(deps: Deps) {
  return (ordenId: number) => resumen(deps, ordenId);
}

/** Busca una orden por su folio visible (CM-90412) y devuelve su resumen de reembolsos. */
export function buscarReembolsosPorCodigo(deps: Deps) {
  return async (input: unknown) => {
    const { codigo } = validar(buscarReembolsoQuerySchema, input);
    const id = await deps.documentoRepository.buscarOrdenIdPorCodigo(codigo.toUpperCase());
    if (id === null) throw new ErrorAplicacion(404, "ORDEN_NO_ENCONTRADA", `No existe la orden ${codigo}`);
    return resumen(deps, id);
  };
}

/**
 * Opciones del reembolso que dispara otro flujo (2026-12-12): la anulacion de
 * lineas del proveedor pasa el envio para que la nota de credito quede ligada
 * a el (el proveedor la ve y la descarga) y el origen para la auditoria.
 */
export interface OpcionesReembolso {
  ordenEnvioId?: number;
  origen?: "anulacion_proveedor";
}

export function crearReembolso(deps: Deps) {
  return async (usuarioId: number, ordenId: number, input: unknown, opciones: OpcionesReembolso = {}) => {
    const dto = validar(crearReembolsoSchema, input);
    const previo = await deps.documentoRepository.contextoOrden(ordenId);
    if (!previo) throw new ErrorAplicacion(404, "ORDEN_NO_ENCONTRADA", "Orden no encontrada");
    if (previo.orden.estadoPago === "pagado") {
      // Garantiza boleta/factura original antes de la nota de credito (idempotente).
      await emitirDocumentosOrden(deps)(ordenId, usuarioId);
    } else if (previo.orden.estadoPago !== "reembolsado") {
      throw new ErrorAplicacion(409, "ORDEN_NO_PAGADA", "La orden no esta pagada: no se puede reembolsar");
    }

    const nota = await deps.documentoRepository.registrarReembolso(ordenId, async (ctx) => {
      const { orden } = ctx;
      if (orden.estadoPago !== "pagado" && orden.estadoPago !== "reembolsado") {
        throw new ErrorAplicacion(409, "ORDEN_NO_PAGADA", "La orden no esta pagada: no se puede reembolsar");
      }
      const original = ctx.documentos.find((d) => d.tipoDte === 33 || d.tipoDte === 39);
      if (!original) throw new ErrorAplicacion(409, "SIN_DOCUMENTO_ORIGINAL", "La orden no tiene boleta ni factura que corregir");
      const reembolsado = sumaNotas(ctx);
      const saldo = orden.total - reembolsado;
      const monto = dto.monto ?? saldo;
      if (saldo <= 0 || monto > saldo) {
        throw new ErrorAplicacion(409, "MONTO_EXCEDE_SALDO", `El monto excede el saldo reembolsable ($${Math.max(0, saldo)})`, {
          saldo: Math.max(0, saldo),
          reembolsado,
          solicitado: monto
        });
      }
      const acumulado = reembolsado + monto;
      const total = acumulado === orden.total;
      return {
        nota: {
          tipoDte: 61,
          ordenId: orden.id,
          ordenEnvioId: opciones.ordenEnvioId ?? null,
          emisorRut: original.emisorRut,
          receptorRut: original.receptorRut,
          ...desglosarIva(monto),
          total: monto
        },
        estadoPago: total ? "reembolsado" : undefined,
        estadoOrden: total ? "reembolsada" : undefined,
        auditoria: (n) => [
          {
            usuarioId,
            entidad: "orden",
            entidadId: orden.id,
            accion: "reembolsar",
            datosAntes: { estado: orden.estado, estadoPago: orden.estadoPago, reembolsado },
            datosDespues: {
              operacion: "reembolso",
              notaCreditoId: n.id,
              folio: n.folio,
              documentoOriginalId: original.id,
              monto,
              motivo: dto.motivo,
              esTotal: total,
              estado: total ? "reembolsada" : orden.estado,
              estadoPago: total ? "reembolsado" : orden.estadoPago,
              reembolsado: acumulado,
              saldo: orden.total - acumulado,
              simulado: true,
              ...(opciones.origen ? { origen: opciones.origen, ordenEnvioId: opciones.ordenEnvioId ?? null } : {})
            }
          }
        ]
      };
    });

    if (deps.moderacionRepository) {
      try {
        await abrirCasoModeracion({ moderacionRepository: deps.moderacionRepository })(
          "reembolso",
          "orden",
          ordenId,
          `Reembolso de $${nota.total.toLocaleString("es-CL")} en la orden ${previo.orden.codigo}: ${dto.motivo}`.slice(0, 300),
          usuarioId
        );
      } catch (err) {
        deps.log?.(`No se pudo abrir el caso de moderacion del reembolso de la orden ${ordenId}`, err);
      }
    }

    // Despues de confirmar: devolver el dinero por la pasarela y guardar el resultado.
    let devolucionPasarela: "no_integrada" | "ok" | "error" = "no_integrada";
    if (deps.devolverDinero) {
      let referenciaDevolucion: string | null = null;
      let tipo: string | null = null;
      let error: string | null = null;
      // KAN-233: se devuelve por la pasarela con que se pago (con varias habilitadas no es la por defecto).
      const pasarelaDelPago = pasarelaDeOrden(previo.orden, null);
      let pasarelaUsada: string | null = null;
      try {
        const r = await deps.devolverDinero({
          ordenId,
          ordenCodigo: previo.orden.codigo,
          monto: nota.total,
          referenciaPasarela: previo.orden.referenciaPasarela,
          notaCreditoId: nota.id,
          pasarela: pasarelaDelPago
        });
        pasarelaUsada = r?.pasarela ?? null;
        referenciaDevolucion = r?.referencia ?? null;
        tipo = r?.tipo ?? null;
        devolucionPasarela = "ok";
      } catch (err) {
        devolucionPasarela = "error";
        const intentada = (err as { pasarela?: unknown } | null)?.pasarela;
        pasarelaUsada = typeof intentada === "string" ? intentada : null;
        error = (err instanceof Error ? err.message : String(err)).slice(0, 300);
        deps.log?.(`No se pudo devolver el dinero del reembolso de la orden ${ordenId} por la pasarela`, err);
      }
      try {
        await deps.documentoRepository.registrarDevolucion({
          usuarioId,
          entidad: "orden",
          entidadId: ordenId,
          accion: "editar",
          datosAntes: null,
          datosDespues: {
            operacion: "devolucion_pasarela",
            notaCreditoId: nota.id,
            monto: nota.total,
            resultado: devolucionPasarela,
            pasarela: pasarelaUsada ?? deps.pasarelaNombre ?? null,
            referenciaPasarela: previo.orden.referenciaPasarela,
            referenciaDevolucion,
            tipo,
            error
          }
        });
      } catch (err) {
        deps.log?.(`No se pudo registrar el resultado de la devolucion de la orden ${ordenId}`, err);
      }
    }
    return { ...(await resumen(deps, ordenId)), notaCredito: presentarDocumento(nota, previo.orden.codigo), devolucionPasarela };
  };
}
