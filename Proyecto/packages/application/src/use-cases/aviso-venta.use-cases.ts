import type {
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

export const MAX_INTENTOS_WEBHOOK = 10;
/** Primer reintento al minuto; despues se duplica hasta 6 horas. */
export const BACKOFF_BASE_MS = 60_000;
export const BACKOFF_TOPE_MS = 6 * 60 * 60_000;
/** Una entrega en "enviando" por mas de esto se da por abandonada (el proceso murio) y se retoma. */
export const ABANDONO_ENVIO_MS = 5 * 60_000;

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
    return r;
  };
}

/**
 * El job job:webhooks: envia las entregas listas, de a `lote`, hasta que no
 * quede ninguna o se llegue a `maxLotes`. Un error de una entrega se registra
 * y se sigue con las demas.
 */
export function procesarEntregasWebhook(deps: DepsAvisoVenta) {
  return async (opciones: { lote?: number; maxLotes?: number } = {}) => {
    const lote = opciones.lote ?? 50;
    const maxLotes = opciones.maxLotes ?? 20;
    const r = { procesadas: 0, entregadas: 0, reprogramadas: 0, fallidas: 0, errores: 0 };
    const vistas = new Set<number>();
    for (let i = 0; i < maxLotes; i++) {
      const ids = (await deps.webhookRepository.pendientes(deps.ahora?.() ?? new Date(), lote)).filter((id) => !vistas.has(id));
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
