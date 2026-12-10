// Puerto del emisor HTTP de webhooks (KAN-228). Adaptadores en
// @cotizapp/infrastructure: EmisorWebhookFetch (fetch con timeout) y
// EmisorWebhookMemoria (tests).

export interface SolicitudWebhook {
  url: string;
  /** Cuerpo JSON ya serializado: es exactamente lo que se firmo. */
  cuerpo: string;
  cabeceras: Record<string, string>;
}

export interface RespuestaWebhook {
  /** true solo con un 2xx. */
  ok: boolean;
  /** null si no hubo respuesta (timeout, DNS, conexion rechazada, URL no permitida). */
  codigoHttp: number | null;
  /** Motivo corto del fallo, null si ok. */
  error: string | null;
}

export interface EmisorWebhook {
  /** Nunca lanza: un fallo de red vuelve como { ok: false, error }. */
  enviar(s: SolicitudWebhook): Promise<RespuestaWebhook>;
}
