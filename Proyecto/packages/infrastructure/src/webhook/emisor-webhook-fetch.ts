import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { EmisorWebhook, RespuestaWebhook, SolicitudWebhook } from "@cotizapp/domain";

// Emisor de webhooks con fetch (KAN-228). Reglas:
// - Solo https. Con permitirRedLocal (solo desarrollo, WEBHOOK_PERMITIR_RED_LOCAL)
//   tambien http y direcciones locales, para probar con un receptor en el
//   mismo computador.
// - Sin permitirRedLocal, se rechaza un host que resuelva a una direccion
//   privada, de loopback o link-local: la URL la escribe el proveedor y no
//   debe servir para que el backend llame a servicios internos (SSRF). Queda
//   una ventana entre la resolucion y la conexion (DNS rebinding): aceptado
//   para el alcance actual, documentado en API-PARA-PROVEEDORES.md.
// - No sigue redirecciones (un 3xx cuenta como fallo) y corta a los timeoutMs.
// - Nunca lanza.

export interface OpcionesEmisorWebhook {
  timeoutMs?: number;
  permitirRedLocal?: boolean;
  /** Para tests: reemplaza fetch y la resolucion DNS. */
  fetch?: typeof fetch;
  resolver?: (host: string) => Promise<string[]>;
}

const PRIVADAS_V4: Array<[number, number]> = [
  [0x0a000000, 8], // 10/8
  [0x7f000000, 8], // 127/8
  [0xac100000, 12], // 172.16/12
  [0xc0a80000, 16], // 192.168/16
  [0xa9fe0000, 16], // 169.254/16 (link-local, metadata de nubes)
  [0x64400000, 10], // 100.64/10 (CGNAT)
  [0x00000000, 8] // 0/8
];

/** true si la IP es privada, de loopback, link-local o no enrutable. */
export function esDireccionLocal(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const n = ip.split(".").reduce((a, o) => (a << 8) + Number(o), 0) >>> 0;
    return PRIVADAS_V4.some(([red, bits]) => (n >>> (32 - bits)) === (red >>> (32 - bits)));
  }
  if (v === 6) {
    const x = ip.toLowerCase();
    if (x === "::1" || x === "::") return true;
    if (x.startsWith("::ffff:")) return esDireccionLocal(x.slice(7));
    return /^f[cd]/.test(x) || /^fe[89ab]/.test(x);
  }
  return true;
}

const resolverDns = async (host: string) => (await lookup(host, { all: true })).map((d) => d.address);

export class EmisorWebhookFetch implements EmisorWebhook {
  private readonly timeoutMs: number;
  private readonly permitirRedLocal: boolean;
  private readonly fetch: typeof fetch;
  private readonly resolver: (host: string) => Promise<string[]>;

  constructor(o: OpcionesEmisorWebhook = {}) {
    this.timeoutMs = o.timeoutMs ?? 10_000;
    this.permitirRedLocal = o.permitirRedLocal ?? false;
    this.fetch = o.fetch ?? fetch;
    this.resolver = o.resolver ?? resolverDns;
  }

  /** null si la URL se puede usar; si no, el motivo. */
  async revisarUrl(url: string): Promise<string | null> {
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      return "URL invalida";
    }
    if (this.permitirRedLocal) return u.protocol === "https:" || u.protocol === "http:" ? null : "Protocolo no permitido";
    if (u.protocol !== "https:") return "Solo se permite https";
    const host = u.hostname.replace(/^\[|\]$/g, "");
    let ips: string[];
    try {
      ips = isIP(host) ? [host] : await this.resolver(host);
    } catch {
      return "No se pudo resolver el host";
    }
    if (!ips.length || ips.some(esDireccionLocal)) return "El host apunta a una red local";
    return null;
  }

  async enviar(s: SolicitudWebhook): Promise<RespuestaWebhook> {
    const motivo = await this.revisarUrl(s.url);
    if (motivo) return { ok: false, codigoHttp: null, error: motivo };
    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), this.timeoutMs);
    try {
      const r = await this.fetch(s.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": "Cotizapp-Webhooks/1", ...s.cabeceras },
        body: s.cuerpo,
        redirect: "manual",
        signal: corte.signal
      });
      // El cuerpo de la respuesta no se usa: se descarta sin leerlo entero.
      await r.body?.cancel().catch(() => undefined);
      const ok = r.status >= 200 && r.status < 300;
      return { ok, codigoHttp: r.status, error: ok ? null : `Respuesta HTTP ${r.status}` };
    } catch (err) {
      const abortado = (err as { name?: string }).name === "AbortError";
      return { ok: false, codigoHttp: null, error: abortado ? `Sin respuesta en ${this.timeoutMs} ms` : `Error de conexion: ${(err as Error).message}`.slice(0, 200) };
    } finally {
      clearTimeout(reloj);
    }
  }
}

/** Emisor para tests: guarda cada solicitud y responde lo que se le indique. */
export class EmisorWebhookMemoria implements EmisorWebhook {
  readonly enviados: SolicitudWebhook[] = [];
  constructor(public respuesta: RespuestaWebhook = { ok: true, codigoHttp: 200, error: null }) {}
  async enviar(s: SolicitudWebhook): Promise<RespuestaWebhook> {
    this.enviados.push(s);
    return this.respuesta;
  }
}
