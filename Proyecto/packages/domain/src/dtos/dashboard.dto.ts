import { z } from "zod";

const vacio = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

// ?mes=YYYY-MM (opcional; por defecto el mes actual en America/Santiago)
export const dashboardQuerySchema = z.object({
  mes: z.preprocess(vacio, z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "mes debe tener formato YYYY-MM").optional())
});
export type DashboardQueryDto = z.infer<typeof dashboardQuerySchema>;

// GET /dashboard/analisis (BI descriptivo, 2026-12-12): ¿que ha sucedido en el
// periodo? Ultimos 7, 30 o 90 dias (hasta hoy, inclusive) o un mes calendario,
// comparado con el periodo anterior de igual largo. Dias en hora de Chile.
export const PERIODOS_ANALISIS = ["7d", "30d", "90d", "mes"] as const;
export type PeriodoAnalisis = (typeof PERIODOS_ANALISIS)[number];

export const analisisQuerySchema = z.object({
  periodo: z.preprocess(vacio, z.enum(PERIODOS_ANALISIS).default("30d")),
  mes: z.preprocess(vacio, z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "mes debe tener formato YYYY-MM").optional())
});
export type AnalisisQueryDto = z.infer<typeof analisisQuerySchema>;

/** Valor del periodo, el del anterior y la variacion % (1 decimal; null si el anterior fue 0). */
export interface KpiAnalisis {
  valor: number;
  anterior: number;
  variacionPct: number | null;
}

export interface CategoriaAnalisis {
  categoriaId: number;
  nombre: string;
  monto: number;
  anterior: number;
  variacionPct: number | null;
  /** Participacion en las ventas del periodo, en [0, 1]. */
  participacion: number;
}

export interface AnalisisDescriptivoDto {
  periodo: PeriodoAnalisis;
  /** Dias de Chile, inclusivos (AAAA-MM-DD). */
  desde: string;
  hasta: string;
  anterior: { desde: string; hasta: string };
  /** "los últimos 30 días", "diciembre de 2026 (hasta el 12)". */
  etiqueta: string;
  /** "los 30 días anteriores", "el mismo tramo de noviembre de 2026". */
  etiquetaAnterior: string;
  /** Las 3 frases mas importantes, para leer de corrido. */
  resumen: string[];
  ventas: {
    gmv: KpiAnalisis;
    ordenes: KpiAnalisis;
    ticketPromedio: KpiAnalisis;
    comision: KpiAnalisis;
    frase: string;
  };
  /** Monto por dia; `anterior` alineado por posicion (dia 1 con dia 1). */
  serie: Array<{ fecha: string; monto: number; fechaAnterior: string | null; montoAnterior: number }>;
  categorias: { items: CategoriaAnalisis[]; frase: string };
  productos: { items: Array<{ productoId: number; nombre: string; cajas: number; monto: number }>; frase: string };
  proveedores: { items: Array<{ proveedorId: number; nombre: string; ordenes: number; monto: number; participacion: number }>; frase: string };
  compradores: { total: number; nuevos: number; recurrentes: number; totalAnterior: number; frase: string };
  busquedas: {
    total: number;
    sinResultados: number;
    tasaSinResultados: number | null;
    tasaAnterior: number | null;
    terminos: Array<{ termino: string; veces: number }>;
    frase: string;
  };
  conversion: {
    vistas: number;
    clicks: number;
    conversiones: number;
    /** conversiones / vistas, en [0, 1]; null sin vistas. */
    tasa: number | null;
    tasaAnterior: number | null;
    frase: string;
  };
  comunas: { items: Array<{ comunaId: number; nombre: string; ordenes: number; monto: number; participacion: number }>; frase: string };
  /** Tecnologia emergente: lectura de listas de precios con IA (KAN-236). */
  listaPreciosIA: {
    lecturas: number;
    lecturasAnterior: number;
    filasLeidas: number;
    filasReconocidas: number;
    /** filasReconocidas / filasLeidas en [0, 1]; null sin lecturas. */
    coincidencia: number | null;
    aplicaciones: number;
    ofertasCreadas: number;
    ofertasActualizadas: number;
    proveedores: number;
    /** Supuesto: segundos que toma tipear a mano una oferta (buscar el producto y escribir precio, unidades y cupo). */
    segundosPorFila: number;
    minutosAhorrados: number;
    frase: string;
  };
}
