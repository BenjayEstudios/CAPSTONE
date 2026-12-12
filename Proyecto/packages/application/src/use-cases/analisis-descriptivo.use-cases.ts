import {
  analisisQuerySchema,
  type AnalisisDescriptivoDto,
  type AnalisisRepository,
  type CategoriaAnalisis,
  type KpiAnalisis,
  type PeriodoAnalisis,
  type RangoMes,
  type ResumenUsoListaIA,
  type UsoListaIARepository
} from "@cotizapp/domain";
import { validar } from "../validacion.js";
import { mesActual, mesAnteriorDe, tasaEntre, variacionPct } from "./dashboard.use-cases.js";
import { fechaChile, inicioDiaChile, sumarDias } from "./liquidaciones.use-cases.js";

// BI descriptivo del admin (GET /dashboard/analisis, 2026-12-12): responde
// "¿que ha sucedido?" en un periodo, comparado con el periodo anterior de
// igual largo, y traduce cada bloque a una frase en espanol de Chile. Las
// frases son funciones puras (testeadas aparte) para que el texto siempre
// cuadre con las cifras que se muestran.

export const TOP_ANALISIS = 5;
export const TOP_TERMINOS_ANALISIS = 5;
/**
 * Supuesto del ahorro de tiempo de la lectura con IA: cuanto toma tipear a
 * mano UNA oferta de la lista en el panel (buscar el producto en el catalogo,
 * escribir precio de la caja, unidades por caja y cupo, y guardar). Medido a
 * ojo en el panel: ~1 minuto por fila. Documentado en
 * docs/cambios/2026-12-12-bi-descriptivo-y-tecnologia-emergente.md.
 */
export const SEGUNDOS_MANUALES_POR_FILA = 60;
/** Bajo este % de variacion (en valor absoluto) se dice "estable". */
export const UMBRAL_ESTABLE_PCT = 2;

const DIAS: Record<Exclude<PeriodoAnalisis, "mes">, number> = { "7d": 7, "30d": 30, "90d": 90 };
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

export interface PeriodosAnalisis {
  actual: { desde: string; hasta: string; rango: RangoMes };
  anterior: { desde: string; hasta: string; rango: RangoMes };
  etiqueta: string;
  etiquetaAnterior: string;
}

/** "diciembre de 2026" */
export function nombreMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  return `${MESES[m - 1]} de ${a}`;
}
const ultimoDiaDe = (mes: string): string => {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
};
const diasEntre = (desde: string, hasta: string) => Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86400000) + 1;
const rango = (desde: string, hasta: string): RangoMes => ({ desde: inicioDiaChile(desde), hastaExclusivo: inicioDiaChile(sumarDias(hasta, 1)) });

/**
 * Periodo pedido y su anterior equivalente, en dias de Chile.
 * - 7d/30d/90d: los ultimos N dias hasta hoy (inclusive) vs los N dias previos.
 * - mes: el mes calendario completo vs el anterior completo; si es el mes en
 *   curso, del 1 a hoy vs el mismo tramo del mes anterior (no un mes parcial
 *   contra uno completo).
 */
export function periodosDeAnalisis(periodo: PeriodoAnalisis, mes: string | undefined, ahora: Date): PeriodosAnalisis {
  const hoy = fechaChile(ahora);
  if (periodo !== "mes") {
    const n = DIAS[periodo];
    const desde = sumarDias(hoy, -(n - 1));
    const antHasta = sumarDias(desde, -1);
    const antDesde = sumarDias(desde, -n);
    return {
      actual: { desde, hasta: hoy, rango: rango(desde, hoy) },
      anterior: { desde: antDesde, hasta: antHasta, rango: rango(antDesde, antHasta) },
      etiqueta: `los últimos ${n} días`,
      etiquetaAnterior: `los ${n} días anteriores`
    };
  }
  const m = mes ?? mesActual(ahora);
  const desde = `${m}-01`;
  const enCurso = m === mesActual(ahora);
  const hasta = enCurso ? hoy : ultimoDiaDe(m);
  const previo = mesAnteriorDe(m);
  const antDesde = `${previo}-01`;
  const antUltimo = ultimoDiaDe(previo);
  const tramo = sumarDias(antDesde, diasEntre(desde, hasta) - 1);
  const antHasta = enCurso && tramo < antUltimo ? tramo : antUltimo;
  return {
    actual: { desde, hasta, rango: rango(desde, hasta) },
    anterior: { desde: antDesde, hasta: antHasta, rango: rango(antDesde, antHasta) },
    etiqueta: enCurso ? `${nombreMes(m)} (hasta el ${Number(hoy.slice(8))})` : nombreMes(m),
    etiquetaAnterior: enCurso ? `el mismo tramo de ${nombreMes(previo)}` : nombreMes(previo)
  };
}

// ---- Formato de las frases (es-CL) ----
const fmtClp = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 });
const fmtNum = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 });
const clp = (n: number) => fmtClp.format(Math.round(n));
const num = (n: number) => fmtNum.format(n);
/** 12,5 -> "12,5"; 34,2 -> "34" (desde 10 sin decimales). */
export function porcentajeAnalisis(v: number): string {
  const a = Math.abs(v);
  return a >= 10 ? String(Math.round(a)) : a.toFixed(1).replace(".", ",").replace(/,0$/, "");
}
/** Participacion en [0, 1] a "34%". */
const parte = (p: number) => `${porcentajeAnalisis(p * 100)}%`;
const plural = (n: number, uno: string, varios: string) => `${num(n)} ${n === 1 ? uno : varios}`;

export const kpiAnalisis = (valor: number, anterior: number): KpiAnalisis => ({ valor, anterior, variacionPct: variacionPct(valor, anterior) });

/** La categoria que mas explica la variacion: la que mas subio si las ventas subieron, la que mas bajo si bajaron. */
export function impulsora(categorias: CategoriaAnalisis[], sube: boolean): CategoriaAnalisis | null {
  let mejor: CategoriaAnalisis | null = null;
  for (const c of categorias) {
    const d = c.monto - c.anterior;
    if (sube ? d <= 0 : d >= 0) continue;
    if (!mejor || (sube ? d > mejor.monto - mejor.anterior : d < mejor.monto - mejor.anterior)) mejor = c;
  }
  return mejor;
}

export function fraseVentas(gmv: KpiAnalisis, ordenes: number, etiqueta: string, etiquetaAnterior: string, categorias: CategoriaAnalisis[]): string {
  if (gmv.valor === 0 && gmv.anterior === 0) return `No hubo ventas pagadas en ${etiqueta} ni en ${etiquetaAnterior}.`;
  if (gmv.valor === 0) return `No hubo ventas pagadas en ${etiqueta}; en ${etiquetaAnterior} se vendieron ${clp(gmv.anterior)}.`;
  const base = `${clp(gmv.valor)} en ${plural(ordenes, "orden", "órdenes")}`;
  if (gmv.variacionPct === null) return `Se vendieron ${base}; en ${etiquetaAnterior} no hubo ventas, así que no hay base de comparación.`;
  if (Math.abs(gmv.variacionPct) < UMBRAL_ESTABLE_PCT) return `Las ventas se mantuvieron estables respecto a ${etiquetaAnterior}: ${base}.`;
  const sube = gmv.variacionPct > 0;
  const cat = impulsora(categorias, sube);
  const motivo = cat
    ? sube
      ? `, impulsadas por ${cat.nombre} (+${clp(cat.monto - cat.anterior)})`
      : `, sobre todo por menos ventas en ${cat.nombre} (−${clp(cat.anterior - cat.monto)})`
    : "";
  return `Las ventas ${sube ? "subieron" : "bajaron"} ${porcentajeAnalisis(gmv.variacionPct)}% respecto a ${etiquetaAnterior}: ${base}${motivo}.`;
}

export function fraseCategorias(items: CategoriaAnalisis[]): string {
  const top = items[0];
  if (!top) return "No hubo ventas por categoría en el período.";
  let f = `${top.nombre} fue la categoría con más ventas: ${clp(top.monto)}, el ${parte(top.participacion)} del total.`;
  const crecio = items
    .filter((c) => c.variacionPct !== null && c.variacionPct > 0 && c.categoriaId !== top.categoriaId)
    .sort((a, b) => b.variacionPct! - a.variacionPct!)[0];
  if (crecio) f += ` La que más creció fue ${crecio.nombre} (+${porcentajeAnalisis(crecio.variacionPct!)}%).`;
  return f;
}

export function fraseProductos(items: Array<{ nombre: string; cajas: number; monto: number }>): string {
  const top = items[0];
  if (!top) return "No se vendieron productos en el período.";
  return `El producto más vendido fue ${top.nombre}: ${plural(top.cajas, "caja", "cajas")} por ${clp(top.monto)}.`;
}

export function fraseProveedores(items: Array<{ nombre: string; participacion: number }>): string {
  const top = items[0];
  if (!top) return "Ningún proveedor tuvo ventas en el período.";
  let f = `${top.nombre} lideró con el ${parte(top.participacion)} de las ventas`;
  if (items.length >= 3) f += `; los 3 primeros proveedores concentran el ${parte(items.slice(0, 3).reduce((s, p) => s + p.participacion, 0))}`;
  return `${f}.`;
}

export function fraseCompradores(total: number, nuevos: number, totalAnterior: number, etiquetaAnterior: string): string {
  if (total === 0) return "No hubo empresas con órdenes pagadas en el período.";
  const recurrentes = total - nuevos;
  let f = `Compraron ${plural(total, "empresa", "empresas")}: ${num(nuevos)} por primera vez (${parte(nuevos / total)}) y ${num(recurrentes)} que ya habían comprado antes.`;
  if (totalAnterior > 0) f += ` En ${etiquetaAnterior} fueron ${num(totalAnterior)}.`;
  return f;
}

export function fraseBusquedas(total: number, sinResultados: number, tasaAnterior: number | null, terminos: Array<{ termino: string; veces: number }>): string {
  if (total === 0) return "No se registraron búsquedas en la tienda en el período.";
  if (sinResultados === 0) return `Las ${num(total)} búsquedas del período encontraron productos.`;
  const t = terminos[0];
  let f = `El ${parte(sinResultados / total)} de las búsquedas (${num(sinResultados)} de ${num(total)}) no encontró productos`;
  f += t ? `; lo más buscado sin resultado fue «${t.termino}» (${plural(t.veces, "vez", "veces")}).` : ".";
  if (tasaAnterior !== null) f += ` Antes era el ${parte(tasaAnterior)}.`;
  return `${f} Es demanda que el catálogo todavía no cubre.`;
}

export function fraseConversion(vistas: number, clicks: number, conversiones: number, tasaAnterior: number | null, etiquetaAnterior: string): string {
  if (vistas === 0) return "No hay eventos de navegación en el período, así que no se puede medir la conversión.";
  const cada100 = (t: number) => porcentajeAnalisis(t * 100);
  let f = `De cada 100 vistas de producto, ${cada100(conversiones / vistas)} terminaron en compra (${plural(conversiones, "compra", "compras")} tras ${plural(clicks, "clic", "clics")} en ofertas)`;
  f += tasaAnterior !== null ? `; en ${etiquetaAnterior} eran ${cada100(tasaAnterior)}.` : ".";
  return f;
}

export function fraseComunas(items: Array<{ nombre: string; ordenes: number; monto: number }>, ordenesPeriodo: number): string {
  const top = items[0];
  if (!top) return "Las órdenes del período no tienen comuna de entrega registrada.";
  const share = ordenesPeriodo > 0 ? `, el ${parte(top.ordenes / ordenesPeriodo)} de las órdenes` : "";
  return `${top.nombre} concentró la mayor demanda: ${plural(top.ordenes, "orden", "órdenes")} por ${clp(top.monto)}${share}.`;
}

export function minutosAhorrados(r: Pick<ResumenUsoListaIA, "ofertasCreadas" | "ofertasActualizadas">, segundosPorFila = SEGUNDOS_MANUALES_POR_FILA): number {
  return Math.round(((r.ofertasCreadas + r.ofertasActualizadas) * segundosPorFila) / 60);
}

export function fraseListaIA(r: ResumenUsoListaIA, etiqueta: string): string {
  if (r.lecturas === 0 && r.aplicaciones === 0) {
    return `Todavía no hay lecturas de listas con IA en ${etiqueta}. El proveedor la usa en Mis productos → Cargar lista con IA: sube una foto, un PDF o el texto de su lista y Cotizapp reconoce cada producto del catálogo.`;
  }
  const partes: string[] = [];
  if (r.lecturas > 0) {
    const coincidencia = r.filasLeidas > 0 ? `; el ${parte(r.filasReconocidas / r.filasLeidas)} se reconoció en el catálogo` : "";
    partes.push(`Se ${r.lecturas === 1 ? "leyó 1 lista" : `leyeron ${num(r.lecturas)} listas`} de precios con IA (${plural(r.filasLeidas, "fila", "filas")})${coincidencia}.`);
  }
  const ofertas = r.ofertasCreadas + r.ofertasActualizadas;
  if (ofertas > 0) {
    const min = minutosAhorrados(r);
    const detalle = `${plural(r.ofertasCreadas, "nueva", "nuevas")} y ${plural(r.ofertasActualizadas, "actualizada", "actualizadas")}`;
    partes.push(
      `${ofertas === 1 ? "Se aplicó" : "Se aplicaron"} ${plural(ofertas, "oferta", "ofertas")} (${detalle}) sin tipearlas: cerca de ${plural(min, "minuto", "minutos")} de digitación ${min === 1 ? "ahorrado" : "ahorrados"}.`
    );
  } else {
    partes.push("Aún no se aplicaron ofertas desde esas lecturas.");
  }
  return partes.join(" ");
}

export interface AnalisisDeps {
  analisisRepository: AnalisisRepository;
  usoListaIARepository: Pick<UsoListaIARepository, "resumen">;
  ahora?: () => Date;
}

/** GET /dashboard/analisis?periodo=7d|30d|90d|mes&mes=AAAA-MM */
export function analisisDescriptivo(deps: AnalisisDeps) {
  const repo = deps.analisisRepository;
  return async (query: unknown): Promise<AnalisisDescriptivoDto> => {
    const q = validar(analisisQuerySchema, query);
    const p = periodosDeAnalisis(q.periodo, q.mes, deps.ahora?.() ?? new Date());
    const a = p.actual.rango;
    const b = p.anterior.rango;

    const [tot, totAnt, dias, diasAnt, cats, catsAnt, productos, proveedores, comp, compAnt, comunas, ev, evAnt, terminos, ia, iaAnt] = await Promise.all([
      repo.totales(a),
      repo.totales(b),
      repo.montoPorDia(a),
      repo.montoPorDia(b),
      repo.ventasPorCategoria(a),
      repo.ventasPorCategoria(b),
      repo.topProductos(a, TOP_ANALISIS),
      repo.topProveedores(a, TOP_ANALISIS),
      repo.compradores(a),
      repo.compradores(b),
      repo.comunas(a, TOP_ANALISIS),
      repo.eventos(a),
      repo.eventos(b),
      repo.terminosSinResultados(a, TOP_TERMINOS_ANALISIS),
      deps.usoListaIARepository.resumen(a),
      deps.usoListaIARepository.resumen(b)
    ]);

    const gmv = kpiAnalisis(tot.gmv, totAnt.gmv);
    const ticket = (t: { gmv: number; ordenes: number }) => (t.ordenes === 0 ? 0 : Math.round(t.gmv / t.ordenes));
    const totalLineas = cats.reduce((s, c) => s + c.monto, 0);
    const share = (m: number) => (totalLineas === 0 ? 0 : Math.round((m / totalLineas) * 10000) / 10000);

    // Todas las categorias que vendieron en alguno de los dos periodos, para que la impulsora pueda ser una que cayo a 0.
    const previas = new Map(catsAnt.map((c) => [c.categoriaId, c]));
    const todas: CategoriaAnalisis[] = cats.map((c) => {
      const ant = previas.get(c.categoriaId)?.monto ?? 0;
      return { ...c, anterior: ant, variacionPct: variacionPct(c.monto, ant), participacion: share(c.monto) };
    });
    for (const c of catsAnt) {
      if (!todas.some((x) => x.categoriaId === c.categoriaId)) {
        todas.push({ ...c, monto: 0, anterior: c.monto, variacionPct: -100, participacion: 0 });
      }
    }
    const categorias = todas.filter((c) => c.monto > 0).slice(0, TOP_ANALISIS);

    const provItems = proveedores.map((x) => ({ proveedorId: x.proveedorId, nombre: x.nombre, ordenes: x.ordenes, monto: x.monto, participacion: share(x.monto) }));
    const comunaItems = comunas.map((c) => ({ ...c, participacion: tasaEntre(c.ordenes, tot.ordenes) ?? 0 }));

    const montos = new Map(dias.map((d) => [d.fecha, d.monto]));
    const montosAnt = new Map(diasAnt.map((d) => [d.fecha, d.monto]));
    const serie: AnalisisDescriptivoDto["serie"] = [];
    for (let i = 0, f = p.actual.desde; f <= p.actual.hasta; i++, f = sumarDias(f, 1)) {
      const fa = sumarDias(p.anterior.desde, i);
      const dentro = fa <= p.anterior.hasta;
      serie.push({ fecha: f, monto: montos.get(f) ?? 0, fechaAnterior: dentro ? fa : null, montoAnterior: dentro ? (montosAnt.get(fa) ?? 0) : 0 });
    }

    const tasaSin = tasaEntre(ev.sinResultados, ev.busquedas);
    const tasaSinAnt = tasaEntre(evAnt.sinResultados, evAnt.busquedas);
    const tasaConv = tasaEntre(ev.conversiones, ev.vistas);
    const tasaConvAnt = tasaEntre(evAnt.conversiones, evAnt.vistas);

    const ventasFrase = fraseVentas(gmv, tot.ordenes, p.etiqueta, p.etiquetaAnterior, todas);
    const categoriasFrase = fraseCategorias(categorias);
    const compradoresFrase = fraseCompradores(comp.total, comp.nuevos, compAnt.total, p.etiquetaAnterior);
    const busquedasFrase = fraseBusquedas(ev.busquedas, ev.sinResultados, tasaSinAnt, terminos);
    const iaFrase = fraseListaIA(ia, p.etiqueta);

    const resumen = [
      ventasFrase,
      categorias.length > 0 ? categoriasFrase : null,
      comp.total > 0 ? compradoresFrase : null,
      ev.busquedas > 0 ? busquedasFrase : null,
      iaFrase
    ]
      .filter((x): x is string => x !== null)
      .slice(0, 3);

    return {
      periodo: q.periodo,
      desde: p.actual.desde,
      hasta: p.actual.hasta,
      anterior: { desde: p.anterior.desde, hasta: p.anterior.hasta },
      etiqueta: p.etiqueta,
      etiquetaAnterior: p.etiquetaAnterior,
      resumen,
      ventas: {
        gmv,
        ordenes: kpiAnalisis(tot.ordenes, totAnt.ordenes),
        ticketPromedio: kpiAnalisis(ticket(tot), ticket(totAnt)),
        comision: kpiAnalisis(tot.comision, totAnt.comision),
        frase: ventasFrase
      },
      serie,
      categorias: { items: categorias, frase: categoriasFrase },
      productos: { items: productos, frase: fraseProductos(productos) },
      proveedores: { items: provItems, frase: fraseProveedores(provItems) },
      compradores: { total: comp.total, nuevos: comp.nuevos, recurrentes: comp.total - comp.nuevos, totalAnterior: compAnt.total, frase: compradoresFrase },
      busquedas: { total: ev.busquedas, sinResultados: ev.sinResultados, tasaSinResultados: tasaSin, tasaAnterior: tasaSinAnt, terminos, frase: busquedasFrase },
      conversion: {
        vistas: ev.vistas,
        clicks: ev.clicks,
        conversiones: ev.conversiones,
        tasa: tasaConv,
        tasaAnterior: tasaConvAnt,
        frase: fraseConversion(ev.vistas, ev.clicks, ev.conversiones, tasaConvAnt, p.etiquetaAnterior)
      },
      comunas: { items: comunaItems, frase: fraseComunas(comunaItems, tot.ordenes) },
      listaPreciosIA: {
        ...ia,
        lecturasAnterior: iaAnt.lecturas,
        coincidencia: tasaEntre(ia.filasReconocidas, ia.filasLeidas),
        segundosPorFila: SEGUNDOS_MANUALES_POR_FILA,
        minutosAhorrados: minutosAhorrados(ia),
        frase: iaFrase
      }
    };
  };
}
