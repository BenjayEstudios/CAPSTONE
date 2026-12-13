import { AnalisisDescriptivo, PeriodoAnalisis } from "../../core/models/dashboard.models";
import { etiquetaDia, maximoEscala } from "./dashboard.util";

// BI descriptivo (2026-12-12): geometria del grafico y formatos, puros y
// testeados (analisis.util.spec.ts). Colores validados con la skill dataviz
// (validate_palette.js, superficie #fafdfd): serie principal #00897b y
// segunda serie #b7791f pasan banda de luminosidad, croma, separacion para
// daltonismo (ΔE 11,1) y contraste >= 3:1. El teal de marca #138a80 no pasa
// el piso de croma para series, por eso el grafico usa #00897b.

export const PERIODOS: Array<{ valor: PeriodoAnalisis; etiqueta: string }> = [
  { valor: "7d", etiqueta: "7 días" },
  { valor: "30d", etiqueta: "30 días" },
  { valor: "90d", etiqueta: "90 días" },
  { valor: "mes", etiqueta: "Mes" }
];

const fmtNum = (n: number, dec = 1) => n.toLocaleString("es-CL", { maximumFractionDigits: dec });

/** Monto compacto para ejes y tarjetas chicas: $950, $12 mil, $1,3 M. */
export function clpCompacto(n: number): string {
  const a = Math.abs(n);
  const signo = n < 0 ? "-" : "";
  if (a >= 1_000_000) return `${signo}$${fmtNum(a / 1_000_000)} M`;
  if (a >= 1_000) return `${signo}$${fmtNum(a / 1_000, 0)} mil`;
  return `${signo}$${fmtNum(a, 0)}`;
}

/** Participacion en [0, 1] a "28 %". */
export function formatoParte(p: number): string {
  return `${fmtNum(p * 100, p < 0.1 ? 1 : 0)} %`;
}

/** Diferencia entre dos tasas en [0, 1], en puntos: "+1,2 pp", "-0,5 pp"; null si falta una. */
export function variacionPuntos(actual: number | null, anterior: number | null): string | null {
  if (actual === null || anterior === null) return null;
  const d = Math.round((actual - anterior) * 1000) / 10;
  return `${d > 0 ? "+" : d < 0 ? "-" : ""}${fmtNum(Math.abs(d))} pp`;
}

/** "13 nov – 12 dic" */
export function rangoCorto(desde: string, hasta: string): string {
  return desde === hasta ? etiquetaDia(desde) : `${etiquetaDia(desde)} – ${etiquetaDia(hasta)}`;
}

export interface PuntoSerie {
  x: number;
  yActual: number;
  yAnterior: number | null;
  fecha: string;
  monto: number;
  fechaAnterior: string | null;
  montoAnterior: number;
}
export interface GeometriaSerie {
  ancho: number;
  alto: number;
  izq: number;
  der: number;
  base: number;
  sup: number;
  maximo: number;
  ticks: Array<{ valor: number; y: number }>;
  /** Trazos SVG (2 px): periodo actual y anterior. */
  lineaActual: string;
  lineaAnterior: string;
  /** Lavado del area bajo la linea actual (~10 % de opacidad). */
  areaActual: string;
  puntos: PuntoSerie[];
  /** Ancho de la zona de hover de cada dia (mas grande que la marca). */
  paso: number;
  /** Fechas a rotular en el eje X: primera, del medio y ultima. */
  etiquetasX: Array<{ x: number; fecha: string; ancla: "start" | "middle" | "end" }>;
}

/** Lineas de monto por dia (actual y anterior alineadas por posicion) en un viewBox fijo. Puro, sin DOM. */
export function geometriaSerie(serie: AnalisisDescriptivo["serie"], ancho = 720, alto = 240): GeometriaSerie {
  const izq = 64;
  const der = 16;
  const sup = 14;
  const base = alto - 28;
  const util = base - sup;
  const maximo = maximoEscala(Math.max(0, ...serie.map((d) => Math.max(d.monto, d.montoAnterior))));
  const ticks = [0, 1, 2, 3].map((i) => ({ valor: (maximo * i) / 3, y: base - (util * i) / 3 }));
  const n = serie.length;
  const paso = n > 1 ? (ancho - izq - der) / (n - 1) : ancho - izq - der;
  const xDe = (i: number) => (n > 1 ? izq + paso * i : izq + (ancho - izq - der) / 2);
  const yDe = (v: number) => base - (v / maximo) * util;
  const puntos: PuntoSerie[] = serie.map((d, i) => ({
    x: xDe(i),
    yActual: yDe(d.monto),
    yAnterior: d.fechaAnterior === null ? null : yDe(d.montoAnterior),
    fecha: d.fecha,
    monto: d.monto,
    fechaAnterior: d.fechaAnterior,
    montoAnterior: d.montoAnterior
  }));
  const r = (v: number) => Math.round(v * 10) / 10;
  const lineaActual = puntos.map((p, i) => `${i === 0 ? "M" : "L"}${r(p.x)},${r(p.yActual)}`).join(" ");
  const conAnterior = puntos.filter((p) => p.yAnterior !== null);
  const lineaAnterior = conAnterior.map((p, i) => `${i === 0 ? "M" : "L"}${r(p.x)},${r(p.yAnterior!)}`).join(" ");
  const areaActual = puntos.length ? `${lineaActual} L${r(puntos.at(-1)!.x)},${base} L${r(puntos[0]!.x)},${base} Z` : "";
  const etiquetasX: GeometriaSerie["etiquetasX"] = [];
  if (n > 0) etiquetasX.push({ x: puntos[0]!.x, fecha: serie[0]!.fecha, ancla: n === 1 ? "middle" : "start" });
  if (n > 2) etiquetasX.push({ x: puntos[Math.floor((n - 1) / 2)]!.x, fecha: serie[Math.floor((n - 1) / 2)]!.fecha, ancla: "middle" });
  if (n > 1) etiquetasX.push({ x: puntos[n - 1]!.x, fecha: serie[n - 1]!.fecha, ancla: "end" });
  return { ancho, alto, izq, der, base, sup, maximo, ticks, lineaActual, lineaAnterior, areaActual, puntos, paso: n > 1 ? paso : ancho - izq - der, etiquetasX };
}

/** Barras ordenadas: ancho relativo al mayor (en %), nunca negativo. */
export function anchoRelativo(valor: number, maximo: number): number {
  return maximo <= 0 ? 0 : Math.max(0, Math.min(100, (valor / maximo) * 100));
}

export interface SegmentoCompradores {
  clave: "nuevos" | "recurrentes";
  etiqueta: string;
  valor: number;
  parte: number;
}
/** Barra segmentada nuevos / recurrentes; un segmento en 0 no se dibuja. */
export function segmentosCompradores(nuevos: number, recurrentes: number): SegmentoCompradores[] {
  const total = nuevos + recurrentes;
  if (total === 0) return [];
  const s: SegmentoCompradores[] = [
    { clave: "nuevos", etiqueta: "Nuevos", valor: nuevos, parte: nuevos / total },
    { clave: "recurrentes", etiqueta: "Recurrentes", valor: recurrentes, parte: recurrentes / total }
  ];
  return s.filter((x) => x.valor > 0);
}
