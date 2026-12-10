import { createHash } from "node:crypto";
import type {
  CotizacionCourier,
  EnvioCourier,
  EstadoCourier,
  SeguimientoCourier,
  ServicioCourier,
  SolicitudCotizacionCourier,
  SolicitudEnvioCourier
} from "@cotizapp/domain";

// ServicioCourier simulado (KAN-215), el de la demo. Determinista: la misma
// solicitud da la misma tarifa y el mismo codigo, sin estado en memoria, asi
// que sobrevive a reinicios del backend.
//
// - Tarifa: base por tramo (misma comuna, misma region, otra region, region
//   extrema) + un recargo por bulto adicional y por kg sobre 20.
// - Codigo: SIM-<minuto de creacion en base 36>-<6 hex de la referencia>. El
//   seguimiento lee el minuto del propio codigo y avanza con el tiempo:
//   creado (0-2 h), retirado (2-12 h), en_transito (12-36 h), en_reparto
//   (36-48 h) y entregado (48 h o mas).

/** Regiones extremas (Arica, Tarapaca, Antofagasta, Aysen, Magallanes): tramo mas caro y lento. */
const REGIONES_EXTREMAS = new Set(["15", "01", "02", "11", "12"]);

export function tramoSimulado(s: Pick<SolicitudCotizacionCourier, "origen" | "destino">): "comuna" | "region" | "nacional" | "extremo" {
  if (s.origen.comunaId === s.destino.comunaId) return "comuna";
  if (s.origen.regionCodigo === s.destino.regionCodigo) return "region";
  return REGIONES_EXTREMAS.has(s.destino.regionCodigo) || REGIONES_EXTREMAS.has(s.origen.regionCodigo) ? "extremo" : "nacional";
}

const TRAMOS = {
  comuna: { base: 2990, plazoHoras: 24 },
  region: { base: 3990, plazoHoras: 48 },
  nacional: { base: 6990, plazoHoras: 72 },
  extremo: { base: 9990, plazoHoras: 120 }
} as const;

const ETAPAS: Array<{ desdeHoras: number; estado: EstadoCourier; detalle: string }> = [
  { desdeHoras: 48, estado: "entregado", detalle: "Entregado (simulado)" },
  { desdeHoras: 36, estado: "en_reparto", detalle: "En reparto (simulado)" },
  { desdeHoras: 12, estado: "en_transito", detalle: "En transito (simulado)" },
  { desdeHoras: 2, estado: "retirado", detalle: "Retirado en bodega (simulado)" },
  { desdeHoras: 0, estado: "creado", detalle: "Envio creado (simulado)" }
];

export class CourierSimulado implements ServicioCourier {
  readonly nombre = "simulado";

  constructor(private readonly ahora: () => Date = () => new Date()) {}

  async cotizar(s: SolicitudCotizacionCourier): Promise<CotizacionCourier> {
    const t = TRAMOS[tramoSimulado(s)];
    const bultos = Math.max(1, Math.floor(s.bultos));
    const kgExtra = Math.max(0, Math.ceil(s.pesoKg) - 20);
    return { courier: "SIMULADO", servicio: "normal", tarifa: t.base + (bultos - 1) * 1000 + kgExtra * 150, plazoHoras: t.plazoHoras };
  }

  async crearEnvio(s: SolicitudEnvioCourier): Promise<EnvioCourier> {
    const minuto = Math.floor(this.ahora().getTime() / 60_000);
    const huella = createHash("sha256").update(s.referencia).digest("hex").slice(0, 6).toUpperCase();
    const codigo = `SIM-${minuto.toString(36).toUpperCase()}-${huella}`;
    return { courier: "SIMULADO", codigoSeguimiento: codigo, idExterno: codigo, etiquetaUrl: null };
  }

  async seguimiento(idExterno: string): Promise<SeguimientoCourier> {
    const m = /^SIM-([0-9A-Z]+)-[0-9A-F]{6}$/.exec(idExterno);
    if (!m) return { estado: "desconocido", detalle: "Codigo de otro courier", actualizadoEn: null };
    const creado = parseInt(m[1]!, 36) * 60_000;
    const horas = (this.ahora().getTime() - creado) / 3_600_000;
    const etapa = ETAPAS.find((e) => horas >= e.desdeHoras) ?? ETAPAS[ETAPAS.length - 1]!;
    return { estado: etapa.estado, detalle: etapa.detalle, actualizadoEn: new Date(creado + etapa.desdeHoras * 3_600_000) };
  }
}
