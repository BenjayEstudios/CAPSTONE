import type {
  ColaTrabajos,
  DatosVentaPagada,
  EmisorWebhook,
  EventoVentaPagada,
  ResultadoEntregaWebhook,
  RespuestaWebhook,
  WebhookProveedorRepository
} from "@cotizapp/domain";
import type { CriptoIntegracion } from "./integracion.use-cases.js";

// Aviso de venta por webhook (KAN-228). Cuando una orden queda pagada se
// encola una entrega "venta.pagada" por cada proveedor de la orden con webhook
// activo; el envio (firmado con HMAC-SHA256) lo hace entregarWebhook, una vez
// en el momento (sin bloquear el pago) y despues el job job:webhooks con
// reintentos y backoff exponencial hasta MAX_INTENTOS_WEBHOOK.
//
// KAN-237, outbox + cola: proveedor_webhook_entrega sigue siendo la fuente de
// verdad (estado, intentos, proximo intento, historial del proveedor). Con
// Redis, deps.programar agenda en la cola "webhooks" el proximo intento de la
// entrega a la hora exacta que calculo entregarWebhook (mismo calendario), y
// job:webhooks pasa a ser un barrido de respaldo que solo toma las huerfanas
// (vencidas hace mas de HUERFANA_TRAS_MS). La toma exclusiva (tomar) sigue
// siendo la que impide que el worker y el barrido envien la misma entrega.

export const MAX_INTENTOS_WEBHOOK = 10;
/** Primer reintento al minuto; despues se duplica hasta 6 horas. */
export const BACKOFF_BASE_MS = 60_000;
export const BACKOFF_TOPE_MS = 6 * 60 * 60_000;
/** Una entrega en "enviando" por mas de esto se da por abandonada (el proceso murio) y se retoma. */
export const ABANDONO_ENVIO_MS = 5 * 60_000;
/**
 * Con la cola (KAN-237), el barrido solo toma las entregas vencidas hace mas
 * de esto: las que la cola deberia haber despachado y no lo hizo (Redis perdio
 * el job, o Redis estuvo caido cuando habia que agendarla).
 */
export const HUERFANA_TRAS_MS = 5 * 60_000;

export const CABECERA_FIRMA = "X-Cotizapp-Firma";
export const CABECERA_EVENTO = "X-Cotizapp-Evento";
export const CABECERA_ENTREGA = "X-Cotizapp-Entrega";
export const CABECERA_INTENTO = "X-Cotizapp-Intento";

export interface DepsAvisoVenta {
  webhookRepository: WebhookProveedorRepository;
  emisor: EmisorWebhook;
  cripto: CriptoIntegracion;
  ahora?: () => Date;
  log?: (mensaje: string, error?: unknown) => void;
  /**
   * KAN-237: agenda el intento `intento + 1` de la entrega para `cuando` (en
   * la cola "webhooks"). Solo con Redis; sin el, el proximo intento lo toma
   * job:webhooks como siempre. Puede lanzar: quien lo llama lo atrapa.
   */
  programar?: (entregaId: number, cuando: Date, intento: number) => Promise<void>;
}

/** Espera antes del intento siguiente, despues de `intentos` fallidos: 1, 2, 4, 8... minutos, tope 6 h. */
export function backoffWebhook(intentos: number): number {
  return Math.min(BACKOFF_TOPE_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, intentos - 1));
}

/** Valor de X-Cotizapp-Firma: "sha256=" + HMAC-SHA256 (hex) del cuerpo exacto con el secreto. */
export function firmaWebhook(cripto: CriptoIntegracion, secreto: string, cuerpo: string): string {
  return `sha256=${cripto.hmacSha256(secreto, cuerpo)}`;
}

/**
 * El evento venta.pagada para UN proveedor: solo su envio y sus lineas, y del
 * despacho solo comuna y region. Sin datos personales del comprador (nombre,
 * correo, telefono, RUT ni direccion exacta): el proveedor los ve en su panel.
 */
export function eventoVentaPagada(
  datos: DatosVentaPagada,
  envio: DatosVentaPagada["envios"][number],
  id: string,
  creadoEn: Date
): EventoVentaPagada {
  return {
    id,
    evento: "venta.pagada",
    creadoEn: creadoEn.toISOString(),
    datos: {
      ordenId: datos.ordenId,
      folio: datos.folio,
      envioId: envio.envioId,
      pagadaEn: datos.pagadaEn.toISOString(),
      modalidad: envio.modalidad,
      comuna: envio.comuna,
      region: envio.region,
      plazoHoras: envio.plazoHoras,
      lineas: envio.lineas,
      subtotal: envio.lineas.reduce((s, l) => s + l.total, 0),
      costoDespacho: envio.costoDespacho,
      moneda: "CLP"
    }
  };
}

/**
 * Encola el aviso de una orden recien pagada. NUNCA lanza: lo llama el
 * retorno de la pasarela despues de confirmar el pago, y un problema aca no
 * puede afectar esa confirmacion. Devuelve los ids encolados (vacio si no hay
 * proveedores con webhook o si fallo).
 */
export function encolarAvisoVenta(deps: DepsAvisoVenta) {
  return async (ordenId: number): Promise<number[]> => {
    try {
      const datos = await deps.webhookRepository.datosVentaPagada(ordenId);
      if (!datos?.envios.length) return [];
      const webhooks = await deps.webhookRepository.activosDe([...new Set(datos.envios.map((e) => e.proveedorId))]);
      if (!webhooks.length) return [];
      const conWebhook = new Set(webhooks.map((w) => w.organizacionId));
      const ahora = deps.ahora?.() ?? new Date();
      const entregas = datos.envios
        .filter((e) => conWebhook.has(e.proveedorId))
        .map((e) => ({
          organizacionId: e.proveedorId,
          evento: "venta.pagada" as const,
          ordenId: datos.ordenId,
          payload: JSON.stringify(eventoVentaPagada(datos, e, `evt_${deps.cripto.aleatorio(12)}`, ahora))
        }));
      return await deps.webhookRepository.encolar(entregas);
    } catch (err) {
      deps.log?.(`No se pudo encolar el aviso de venta de la orden ${ordenId}`, err);
      return [];
    }
  };
}

/** Encola un evento "prueba" (sin datos de ventas) para el proveedor. */
export function encolarEventoPrueba(deps: DepsAvisoVenta) {
  return async (organizacionId: number): Promise<number> => {
    const ahora = deps.ahora?.() ?? new Date();
    const payload = JSON.stringify({
      id: `evt_${deps.cripto.aleatorio(12)}`,
      evento: "prueba",
      creadoEn: ahora.toISOString(),
      datos: { mensaje: "Evento de prueba de Cotizapp: si lo recibes y la firma valida, tu webhook esta listo." }
    });
    const [id] = await deps.webhookRepository.encolar([{ organizacionId, evento: "prueba", ordenId: null, payload }]);
    return id as number;
  };
}

/**
 * Envia una entrega si esta lista (la toma de forma exclusiva: si otro
 * proceso la tomo, devuelve null sin enviar). 2xx = entregada; si no, se
 * reprograma con backoff o, al llegar al tope de intentos, queda fallida. Un
 * evento "prueba" tiene un solo intento. Solo lanza si falla la base.
 */
export function entregarWebhook(deps: DepsAvisoVenta) {
  return async (entregaId: number): Promise<ResultadoEntregaWebhook | null> => {
    const ahora = deps.ahora ?? (() => new Date());
    const e = await deps.webhookRepository.tomar(entregaId, ahora(), ABANDONO_ENVIO_MS);
    if (!e) return null;
    const intentos = e.intentos + 1;
    const maximo = e.evento === "prueba" ? 1 : MAX_INTENTOS_WEBHOOK;

    let resp: RespuestaWebhook;
    if (!e.webhook) {
      resp = { ok: false, codigoHttp: null, error: "El proveedor no tiene un webhook activo" };
    } else {
      try {
        resp = await deps.emisor.enviar({
          url: e.webhook.url,
          cuerpo: e.payload,
          cabeceras: {
            [CABECERA_EVENTO]: e.evento,
            [CABECERA_FIRMA]: firmaWebhook(deps.cripto, e.webhook.secreto, e.payload),
            [CABECERA_ENTREGA]: String(e.id),
            [CABECERA_INTENTO]: String(intentos)
          }
        });
      } catch (err) {
        resp = { ok: false, codigoHttp: null, error: err instanceof Error ? err.message : String(err) };
      }
    }

    const fin = ahora();
    const r: ResultadoEntregaWebhook = resp.ok
      ? { estado: "entregada", intentos, proximoIntentoEn: null, codigoHttp: resp.codigoHttp, error: null, entregadaEn: fin }
      : !e.webhook || intentos >= maximo
        ? { estado: "fallida", intentos, proximoIntentoEn: null, codigoHttp: resp.codigoHttp, error: resp.error, entregadaEn: null }
        : {
            estado: "pendiente",
            intentos,
            proximoIntentoEn: new Date(fin.getTime() + backoffWebhook(intentos)),
            codigoHttp: resp.codigoHttp,
            error: resp.error,
            entregadaEn: null
          };
    await deps.webhookRepository.registrarResultado(e.id, r);
    // Con la cola, el proximo intento queda agendado a su hora exacta. Si no
    // se puede agendar, la entrega queda pendiente en la base y la recoge el
    // barrido de job:webhooks: nunca se pierde.
    if (r.estado === "pendiente" && r.proximoIntentoEn && deps.programar) {
      try {
        await deps.programar(e.id, r.proximoIntentoEn, intentos);
      } catch (err) {
        deps.log?.(`No se pudo agendar el intento ${intentos + 1} del webhook ${e.id} (lo recoge job:webhooks)`, err);
      }
    }
    return r;
  };
}

/**
 * El job job:webhooks: envia las entregas listas, de a `lote`, hasta que no
 * quede ninguna o se llegue a `maxLotes`. Un error de una entrega se registra
 * y se sigue con las demas.
 */
export function procesarEntregasWebhook(deps: DepsAvisoVenta) {
  /**
   * soloHuerfanasMs (KAN-237, con Redis): solo las vencidas hace mas de esto;
   * las demas las despacha la cola. Sin el (sin Redis), todas las vencidas,
   * como siempre.
   */
  return async (opciones: { lote?: number; maxLotes?: number; soloHuerfanasMs?: number } = {}) => {
    const lote = opciones.lote ?? 50;
    const maxLotes = opciones.maxLotes ?? 20;
    const r = { procesadas: 0, entregadas: 0, reprogramadas: 0, fallidas: 0, errores: 0 };
    const vistas = new Set<number>();
    for (let i = 0; i < maxLotes; i++) {
      const corte = new Date((deps.ahora?.() ?? new Date()).getTime() - (opciones.soloHuerfanasMs ?? 0));
      const ids = (await deps.webhookRepository.pendientes(corte, lote)).filter((id) => !vistas.has(id));
      if (!ids.length) break;
      for (const id of ids) {
        vistas.add(id);
        try {
          const res = await entregarWebhook(deps)(id);
          if (!res) continue;
          r.procesadas++;
          if (res.estado === "entregada") r.entregadas++;
          else if (res.estado === "fallida") r.fallidas++;
          else r.reprogramadas++;
        } catch (err) {
          r.errores++;
          deps.log?.(`No se pudo procesar la entrega de webhook ${id}`, err);
        }
      }
    }
    return r;
  };
}

// ---------------------------------------------------------------------------
// Cola "webhooks" (KAN-237)

/** Margen sobre la hora del proximo intento: el job nunca llega antes de que la fila este lista para tomar. */
export const MARGEN_PROGRAMACION_MS = 1500;

/**
 * El `programar` de DepsAvisoVenta sobre la cola: un job "webhooks:entregar"
 * con el id de la entrega, retrasado hasta su proximo intento. El id del job
 * (entrega + intento) hace que agendar dos veces el mismo intento no cree dos
 * jobs. Encolar falla al instante si Redis no esta (lo atrapa quien llama).
 */
export function programarEnCola(colaTrabajos: ColaTrabajos, ahora: () => Date = () => new Date()) {
  return async (entregaId: number, cuando: Date, intento: number): Promise<void> => {
    await colaTrabajos.encolar({
      cola: "webhooks",
      nombre: "entregar",
      datos: { entregaId },
      retrasoMs: intento === 0 ? 0 : Math.max(0, cuando.getTime() - ahora().getTime()) + MARGEN_PROGRAMACION_MS,
      idUnico: `webhook-${entregaId}-${intento}`
    });
  };
}

/**
 * Manejador del job webhooks:entregar: el mismo envio y firma de siempre
 * (entregarWebhook). Si la entrega ya no esta lista (la tomo el barrido, ya
 * se entrego o se agoto), no hace nada: quien la tomo agenda el siguiente
 * intento. Solo lanza si falla la base, y ahi BullMQ reintenta el job.
 */
export function manejadorEntregarWebhook(deps: DepsAvisoVenta) {
  return async (datos: Record<string, unknown>): Promise<void> => {
    const id = Number(datos.entregaId);
    if (!Number.isInteger(id) || id <= 0) throw new Error("Datos del webhook invalidos: falta entregaId");
    await entregarWebhook(deps)(id);
  };
}

/**
 * Despacho de las entregas recien creadas (aviso de venta). Con la cola, un
 * job inmediato por entrega; si encolar falla (o no hay cola), el envio en el
 * momento sin esperarlo, como antes de KAN-237. Nunca lanza.
 */
export function despacharEntregasWebhook(deps: DepsAvisoVenta) {
  return async (ids: number[]): Promise<void> => {
    for (const id of ids) {
      if (deps.programar) {
        try {
          await deps.programar(id, deps.ahora?.() ?? new Date(), 0);
          continue;
        } catch (err) {
          deps.log?.(`No se pudo encolar el webhook ${id}; se envia en el momento`, err);
        }
      }
      void entregarWebhook(deps)(id).catch((err) => deps.log?.(`Fallo el primer envio del webhook ${id} (lo reintenta job:webhooks)`, err));
    }
  };
}
