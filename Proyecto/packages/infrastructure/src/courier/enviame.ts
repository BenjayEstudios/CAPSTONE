import type {
  CotizacionCourier,
  EnvioCourier,
  EstadoCourier,
  SeguimientoCourier,
  ServicioCourier,
  SolicitudCotizacionCourier,
  SolicitudEnvioCourier
} from "@cotizapp/domain";

// Adaptador de ServicioCourier para Envíame (KAN-215), el agregador de
// couriers que incluye a Blue Express (carrier "BLX"). ESQUELETO: las llamadas
// estan escritas segun https://docs.enviame.io/en/docs/v2 (revisado el
// 2026-12-08) pero NO se han probado contra la red; falta un contrato y una
// API key de stage. Se activa con COURIER_DRIVER=enviame y ENVIAME_API_KEY.
//
// Mapeo (por confirmar contra stage):
// - cotizar     -> GET  {base}/api/v1/prices?from_place_code&to_place_code&weight&carrier
//                  (place_code = codigo CUT de la comuna, comuna.codigo).
//                  La doc no publica la forma de la respuesta: se lee de forma
//                  defensiva (data[] con price|amount|total y days|deadline).
// - crearEnvio  -> POST {base}/api/s2/v2/companies/{empresaId}/deliveries
//                  shipping_order (imported_id = referencia, n_packages,
//                  weight, order_price, content_description),
//                  shipping_destination (customer, delivery_address con
//                  place = comuna y full_address), carrier (carrier_code).
//                  Respuesta: data.identifier (id), data.tracking_number,
//                  data.label (PDF) si el carrier la genera al crear.
// - seguimiento -> GET  {base}/api/s2/v2/deliveries/{id}/tracking
//                  data.status.code: CREATED, IN_TRANSIT, OUT_FOR_DELIVERY,
//                  DELIVERED, ... (ver ESTADOS_ENVIAME).
// Autenticacion: la doc nombra el esquema "api-key" y el endpoint de precios
// usa la cabecera x-api-key: se envian ambas.

export const ENVIAME_URL_STAGE = "https://stage.api.enviame.io";
export const ENVIAME_URL_PRODUCCION = "https://api.enviame.io";

export interface OpcionesEnviame {
  apiKey: string;
  /** id_seller de la empresa en Envíame; obligatorio para crear envios. */
  empresaId?: string;
  /** ENVIAME_URL_STAGE o ENVIAME_URL_PRODUCCION. */
  baseUrl: string;
  /** Carrier por defecto (Blue Express = "BLX"). */
  carrier?: string;
  timeoutMs?: number;
  /** Para tests. */
  fetch?: typeof fetch;
}

export class ErrorEnviame extends Error {
  constructor(readonly status: number, mensaje: string) {
    super(`Enviame ${status}: ${mensaje}`);
    this.name = "ErrorEnviame";
  }
}

/** Codigos de estado de Envíame -> estado propio. Lo que no esta aca queda "desconocido". */
export const ESTADOS_ENVIAME: Record<string, EstadoCourier> = {
  CREATED: "creado",
  READY_TO_SHIP: "creado",
  PICKED_UP: "retirado",
  IN_TRANSIT: "en_transito",
  OUT_FOR_DELIVERY: "en_reparto",
  DELIVERED: "entregado",
  FAILED_DELIVERY: "incidencia",
  EXCEPTION: "incidencia",
  RETURNED: "incidencia"
};

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === "object" ? (v as Json) : {});
const num = (...vs: unknown[]) => {
  for (const v of vs) {
    const n = typeof v === "string" ? Number(v) : v;
    if (typeof n === "number" && Number.isFinite(n)) return n;
  }
  return null;
};
const texto = (...vs: unknown[]) => {
  for (const v of vs) if ((typeof v === "string" && v) || typeof v === "number") return String(v);
  return null;
};

export class Enviame implements ServicioCourier {
  readonly nombre = "enviame";
  private readonly fetch: typeof fetch;
  private readonly carrier: string;

  constructor(private readonly opciones: OpcionesEnviame) {
    this.fetch = opciones.fetch ?? globalThis.fetch;
    this.carrier = opciones.carrier ?? "BLX";
  }

  private async llamar(metodo: "GET" | "POST", ruta: string, cuerpo?: unknown): Promise<Json> {
    const r = await this.fetch(`${this.opciones.baseUrl.replace(/\/$/, "")}${ruta}`, {
      method: metodo,
      headers: {
        "x-api-key": this.opciones.apiKey,
        "api-key": this.opciones.apiKey,
        Accept: "application/json",
        ...(cuerpo === undefined ? {} : { "Content-Type": "application/json" })
      },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(this.opciones.timeoutMs ?? 15000)
    });
    const crudo = await r.text();
    let json: Json = {};
    try {
      json = crudo ? obj(JSON.parse(crudo)) : {};
    } catch {
      if (r.ok) throw new ErrorEnviame(502, "respuesta que no es JSON");
    }
    if (!r.ok) throw new ErrorEnviame(r.status, texto(json.message, json.error, obj(json.error).message) ?? crudo.slice(0, 200));
    return json;
  }

  async cotizar(s: SolicitudCotizacionCourier): Promise<CotizacionCourier> {
    const q = new URLSearchParams({
      from_place_code: s.origen.comunaCodigo,
      to_place_code: s.destino.comunaCodigo,
      from_place: s.origen.comuna,
      to_place: s.destino.comuna,
      weight: String(Math.max(0.1, s.pesoKg)),
      carrier: this.carrier
    });
    const r = await this.llamar("GET", `/api/v1/prices?${q.toString()}`);
    const lista = Array.isArray(r.data) ? r.data : Array.isArray(obj(r.data).prices) ? (obj(r.data).prices as unknown[]) : [r.data];
    const opciones = lista
      .map((x) => {
        const o = obj(x);
        const tarifa = num(o.price, o.amount, o.total, o.value);
        if (tarifa === null) return null;
        const dias = num(o.days, o.deadline, o.delivery_days, o.transit_days);
        const horas = num(o.hours);
        return {
          courier: texto(o.carrier, o.carrier_code, obj(o.carrier).code) ?? this.carrier,
          servicio: texto(o.service, o.service_code, obj(o.service).name) ?? "normal",
          tarifa: Math.round(tarifa),
          plazoHoras: horas ?? (dias !== null ? dias * 24 : 72)
        };
      })
      .filter((x): x is CotizacionCourier => x !== null)
      .sort((a, b) => a.tarifa - b.tarifa);
    if (opciones.length === 0) throw new ErrorEnviame(404, "sin tarifas para esa ruta");
    return opciones[0]!;
  }

  async crearEnvio(s: SolicitudEnvioCourier): Promise<EnvioCourier> {
    if (!this.opciones.empresaId) throw new ErrorEnviame(400, "falta ENVIAME_EMPRESA_ID para crear envios");
    const r = await this.llamar("POST", `/api/s2/v2/companies/${encodeURIComponent(this.opciones.empresaId)}/deliveries`, {
      shipping_order: {
        imported_id: s.referencia,
        n_packages: s.bultos,
        weight: s.pesoKg,
        order_price: s.valorDeclarado,
        content_description: s.descripcion,
        type: "delivery"
      },
      shipping_origin: { place: s.origen.comuna, place_code: s.origen.comunaCodigo },
      shipping_destination: {
        customer: { name: s.destinatario.nombre, email: s.destinatario.email ?? undefined, phone: s.destinatario.telefono ?? undefined },
        delivery_address: {
          place: s.destino.comuna,
          full_address: s.destinatario.direccion,
          information: s.destinatario.referencia ?? undefined
        }
      },
      carrier: { carrier_code: this.carrier }
    });
    const d = obj(r.data);
    const id = texto(d.identifier, d.id);
    if (!id) throw new ErrorEnviame(502, "la respuesta no trae el id del envio");
    return {
      courier: texto(obj(d.carrier).code, d.carrier) ?? this.carrier,
      codigoSeguimiento: texto(d.tracking_number, d.carrier_tracking_number) ?? id,
      idExterno: id,
      etiquetaUrl: texto(obj(d.label).PDF, obj(d.label).pdf, d.label_url, typeof d.label === "string" ? d.label : null)
    };
  }

  async seguimiento(idExterno: string): Promise<SeguimientoCourier> {
    const r = await this.llamar("GET", `/api/s2/v2/deliveries/${encodeURIComponent(idExterno)}/tracking`);
    const status = obj(obj(r.data).status);
    const codigo = (texto(status.code) ?? "").toUpperCase();
    const fecha = texto(status.created_at);
    return {
      estado: ESTADOS_ENVIAME[codigo] ?? "desconocido",
      detalle: texto(status.name, status.info),
      actualizadoEn: fecha && !Number.isNaN(Date.parse(fecha)) ? new Date(fecha) : null
    };
  }
}
