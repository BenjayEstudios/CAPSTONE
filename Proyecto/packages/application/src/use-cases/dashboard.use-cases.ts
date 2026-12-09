import {
  dashboardQuerySchema,
  type AnaliticaRepository,
  type DashboardRepository,
  type MontoDia,
  type ProductoSalud,
  type RangoMes,
  type TerminoSinResultados
} from "@cotizapp/domain";
import { validar } from "../validacion.js";
import { fechaChile, inicioDiaChile, sumarDias } from "./liquidaciones.use-cases.js";

// KAN-113. Definiciones (documentadas en apps/backend/README.md):
// - Orden contada: estado_pago = 'pagado' y estado <> 'reembolsada' (pendientes, fallidas y reembolsadas no cuentan).
//   Se asigna al mes por creada_en. "Monto transado" = suma de orden.total de ordenes contadas,
//   descontando sus reembolsos parciales (notas de credito, DTE 61) desde el 2026-12-09: la orden
//   reembolsada entera ya no cuenta, y una parcial cuenta por lo que no se devolvio.
// - Comision = suma de comision_monto de envios no cancelados de ordenes contadas.
// - Proveedores activos = proveedores en estado 'activa' con al menos un envio no cancelado en el mes.
// - Meses y dias en hora de Chile (America/Santiago, KAN-218): el rango del mes va de la medianoche
//   de Chile del dia 1 a la del mes siguiente, y el monto por dia se agrupa por dia de Chile.

export const TOP_PROVEEDORES = 10;
export const MAX_DETALLE_SALUD = 20;
export const TOP_TERMINOS_SIN_RESULTADO = 10;
const ZONA = "America/Santiago";

export interface Kpi {
  valor: number;
  anterior: number;
  /** Variacion % vs mes anterior (1 decimal); null si el mes anterior fue 0. */
  variacionPct: number | null;
}
export interface Semana {
  inicio: string;
  fin: string;
  monto: number;
}
export type ProblemaCatalogo = "sin_imagen" | "sin_ofertas" | "duplicada";

export function mesActual(ahora: Date = new Date()): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit" }).formatToParts(ahora);
  return `${p.find((x) => x.type === "year")!.value}-${p.find((x) => x.type === "month")!.value}`;
}


/** Mes "AAAA-MM" en hora de Chile: de la medianoche de Chile del dia 1 a la del dia 1 siguiente. */
export function rangoDeMes(mes: string): RangoMes {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  const siguiente = new Date(Date.UTC(a, m, 1)).toISOString().slice(0, 7);
  return { desde: inicioDiaChile(`${mes}-01`), hastaExclusivo: inicioDiaChile(`${siguiente}-01`) };
}
export function mesAnteriorDe(mes: string): string {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(a, m - 2, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function variacionPct(actual: number, anterior: number): number | null {
  if (anterior === 0) return null;
  return Math.round(((actual - anterior) / anterior) * 1000) / 10;
}

/** Semanas (lunes a domingo) del mes, recortadas a sus limites; incluye semanas sin ventas (monto 0). */
export function semanasDelMes(r: RangoMes, porDia: MontoDia[]): Semana[] {
  const montos = new Map(porDia.map((d) => [d.fecha, d.monto]));
  const semanas: Semana[] = [];
  let actual: Semana | null = null;
  // Dias calendario de Chile del rango (los instantes del rango son medianoches de Chile).
  const ultimo = fechaChile(new Date(r.hastaExclusivo.getTime() - 1));
  for (let f = fechaChile(r.desde); f <= ultimo; f = sumarDias(f, 1)) {
    if (!actual || new Date(`${f}T00:00:00Z`).getUTCDay() === 1) {
      actual = { inicio: f, fin: f, monto: 0 };
      semanas.push(actual);
    }
    actual.fin = f;
    actual.monto += montos.get(f) ?? 0;
  }
  return semanas;
}

const normalizar = (s: string | null | undefined) =>
  (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Duplicada = mismo EAN no nulo, o mismo nombre normalizado + formato normalizado. Devuelve las fichas involucradas (sin repetir). */
export function detectarDuplicadas(productos: ProductoSalud[]): ProductoSalud[] {
  const claves = new Map<string, ProductoSalud[]>();
  const agregar = (k: string, p: ProductoSalud) => claves.set(k, [...(claves.get(k) ?? []), p]);
  for (const p of productos) {
    if (p.ean && p.ean.trim()) agregar(`ean:${p.ean.trim()}`, p);
    const nombre = normalizar(p.nombre);
    if (nombre) agregar(`nom:${nombre}|${normalizar(p.formato)}`, p);
  }
  const ids = new Set<number>();
  for (const g of claves.values()) if (g.length > 1) g.forEach((p) => ids.add(p.id));
  return productos.filter((p) => ids.has(p.id));
}

const kpi = (valor: number, anterior: number): Kpi => ({ valor, anterior, variacionPct: variacionPct(valor, anterior) });

/** parte / total en [0, 1] con 4 decimales; null si el total es 0. */
export function tasaEntre(parte: number, total: number): number | null {
  return total === 0 ? null : Math.round((parte / total) * 10000) / 10000;
}

export interface SaludCatalogo {
  sinImagen: number;
  sinOfertas: number;
  duplicadas: number;
  detalle: Array<{ productoId: number; producto: string; problema: ProblemaCatalogo }>;
}

/**
 * Salud del catalogo (KAN-113, KAN-223): productos publicados sin imagen, sin
 * ofertas publicadas y posibles duplicados (mismo EAN, o mismo nombre y
 * formato normalizados). No mira ordenes: la usan el dashboard del
 * administrador y el del editor de catalogo.
 */
export async function saludCatalogo(repo: DashboardRepository): Promise<SaludCatalogo> {
  const [sinImg, sinOf, candidatos] = await Promise.all([
    repo.productosSinImagen(MAX_DETALLE_SALUD),
    repo.productosSinOfertas(MAX_DETALLE_SALUD),
    repo.productosParaDuplicados()
  ]);
  const dup = detectarDuplicadas(candidatos);

  // Detalle: intercala los problemas para que ninguno quede fuera, hasta 20 en total.
  const listas: Array<{ problema: ProblemaCatalogo; items: ProductoSalud[] }> = [
    { problema: "sin_imagen", items: sinImg.items },
    { problema: "sin_ofertas", items: sinOf.items },
    { problema: "duplicada", items: dup }
  ];
  const detalle: SaludCatalogo["detalle"] = [];
  for (let i = 0; detalle.length < MAX_DETALLE_SALUD && listas.some((l) => i < l.items.length); i++) {
    for (const l of listas) {
      const p = l.items[i];
      if (p && detalle.length < MAX_DETALLE_SALUD) detalle.push({ productoId: p.id, producto: p.nombre, problema: l.problema });
    }
  }
  return { sinImagen: sinImg.total, sinOfertas: sinOf.total, duplicadas: dup.length, detalle };
}

export interface BusquedasSinResultado {
  /** Busquedas registradas en el mes (evento 'busqueda'). */
  total: number;
  /** Busquedas que devolvieron 0 resultados. */
  sinResultados: number;
  /** sinResultados / total, en [0, 1]; null si no hubo busquedas. */
  tasaSinResultados: number | null;
  /** Terminos sin resultado mas buscados (normalizados a minusculas). */
  terminos: TerminoSinResultados[];
}

export function busquedasSinResultado(total: number, sinResultados: number, terminos: TerminoSinResultados[]): BusquedasSinResultado {
  return { total, sinResultados, tasaSinResultados: tasaEntre(sinResultados, total), terminos };
}

export interface DashboardDeps {
  dashboardRepository: DashboardRepository;
  ahora?: () => Date;
}

export function resumenDashboard(deps: DashboardDeps) {
  const repo = deps.dashboardRepository;
  return async (query: unknown) => {
    const { mes: pedido } = validar(dashboardQuerySchema, query);
    const mes = pedido ?? mesActual(deps.ahora?.());
    const mesAnterior = mesAnteriorDe(mes);
    const rango = rangoDeMes(mes);

    const [actual, previo, porDia, proveedores, salud] = await Promise.all([
      repo.totalesMes(rango),
      repo.totalesMes(rangoDeMes(mesAnterior)),
      repo.montoPorDia(rango),
      repo.proveedoresPorVolumen(rango, TOP_PROVEEDORES),
      saludCatalogo(repo)
    ]);

    return {
      mes,
      mesAnterior,
      kpis: {
        ordenes: kpi(actual.ordenes, previo.ordenes),
        montoTransado: kpi(actual.monto, previo.monto),
        comision: kpi(actual.comision, previo.comision),
        proveedoresActivos: kpi(actual.proveedoresActivos, previo.proveedoresActivos)
      },
      semanas: semanasDelMes(rango, porDia),
      proveedoresPorVolumen: proveedores,
      saludCatalogo: salud
    };
  };
}

/**
 * GET /dashboard/catalogo (KAN-223): dashboard del editor de catalogo, sin
 * ordenes ni montos. Salud del catalogo (estado actual, no depende del mes) y
 * busquedas sin resultado del mes pedido (por defecto, el actual).
 */
export function dashboardCatalogo(deps: { dashboardRepository: DashboardRepository; analiticaRepository: AnaliticaRepository; ahora?: () => Date }) {
  return async (query: unknown) => {
    const { mes: pedido } = validar(dashboardQuerySchema, query);
    const mes = pedido ?? mesActual(deps.ahora?.());
    const r = rangoDeMes(mes);
    const rango = { desde: r.desde, hasta: r.hastaExclusivo };
    const [salud, resumen, terminos] = await Promise.all([
      saludCatalogo(deps.dashboardRepository),
      deps.analiticaRepository.resumenBusquedas(rango),
      deps.analiticaRepository.terminosSinResultados(rango, TOP_TERMINOS_SIN_RESULTADO)
    ]);
    return { mes, saludCatalogo: salud, busquedas: busquedasSinResultado(resumen.busquedas, resumen.sinResultados, terminos) };
  };
}

/**
 * GET /dashboard/kpis (KAN-220): KPIs de la plataforma del mes
 * (AnaliticaRepository.kpisPlataforma), con el embudo vista -> clic ->
 * conversion y las busquedas sin resultado (terminosSinResultados), que
 * estaban programados sin ruta. Una conversion es un clic en una oferta que
 * termino en la compra pagada de esa oferta (convirtio = 1, lo marca el
 * backend al aprobarse el pago). Las ordenes pagadas del mes van al lado para
 * contrastar: no toda compra viene de un clic registrado.
 */
export function kpisDashboard(deps: { analiticaRepository: AnaliticaRepository; ahora?: () => Date }) {
  return async (query: unknown) => {
    const { mes: pedido } = validar(dashboardQuerySchema, query);
    const mes = pedido ?? mesActual(deps.ahora?.());
    const r = rangoDeMes(mes);
    const rango = { desde: r.desde, hasta: r.hastaExclusivo };
    const [k, terminos] = await Promise.all([
      deps.analiticaRepository.kpisPlataforma(rango),
      deps.analiticaRepository.terminosSinResultados(rango, TOP_TERMINOS_SIN_RESULTADO)
    ]);
    return {
      mes,
      ventas: {
        ordenesPagadas: k.ordenes,
        gmv: k.gmv,
        ticketPromedio: k.ticketPromedio,
        comisiones: k.comisiones,
        proveedoresConVentas: k.proveedoresConVentas,
        clientesConCompras: k.clientesConCompras
      },
      embudo: {
        vistas: k.vistas,
        clicks: k.clicks,
        conversiones: k.conversiones,
        tasaClick: k.tasaClick,
        tasaConversion: k.tasaConversion,
        tasaVistaConversion: k.tasaVistaConversion,
        /** Ordenes pagadas / vistas: la tasa clasica de ecommerce, para validar contra el embudo. */
        tasaVistaOrden: tasaEntre(k.ordenes, k.vistas)
      },
      busquedas: busquedasSinResultado(k.busquedas, k.busquedasSinResultados, terminos)
    };
  };
}
