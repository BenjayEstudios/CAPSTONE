import type { AlertaPrecioCompetenciaDto, ComparacionOfertaBase } from "@cotizapp/domain";

// Regla de los $1.000 (KAN-213, docs/decisiones/DECISIONES-CERRADAS.md):
// cuando el precio de una oferta supera al de la mas barata del mismo
// producto por mas del umbral, se le avisa al proveedor. La oferta se sigue
// mostrando en el comparador. Se compara POR UNIDAD (precio de la caja /
// unidades por caja), igual que el comparador desde KAN-212, porque dos
// proveedores pueden vender cajas de distinto tamano.

/** Parte fija del umbral, en CLP por unidad. */
export const UMBRAL_ALERTA_PRECIO_CLP = 1000;
/** Parte relativa del umbral: % del precio por unidad mas barato. */
export const UMBRAL_ALERTA_PRECIO_PCT = 5;

export interface UmbralAlertaPrecio {
  clp: number;
  pct: number;
}

export const UMBRAL_ALERTA_PRECIO: UmbralAlertaPrecio = { clp: UMBRAL_ALERTA_PRECIO_CLP, pct: UMBRAL_ALERTA_PRECIO_PCT };

/**
 * Umbral por unidad: el mayor entre la parte fija y el % del mas barato.
 * Se trunca al peso: como las diferencias son enteras, "diferencia > umbral
 * truncado" equivale a "diferencia > umbral exacto".
 */
export function umbralAlertaPrecio(precioMasBajoPorUnidad: number, u: UmbralAlertaPrecio = UMBRAL_ALERTA_PRECIO): number {
  return Math.max(u.clp, Math.floor((precioMasBajoPorUnidad * u.pct) / 100));
}

/**
 * La alerta de una fila de "como se compara tu precio", o null si no hay:
 * sin competencia, siendo el mas barato, o con una diferencia igual o menor
 * al umbral.
 */
export function evaluarAlertaPrecio(
  c: ComparacionOfertaBase,
  u: UmbralAlertaPrecio = UMBRAL_ALERTA_PRECIO
): { umbral: number; diferenciaPct: number } | null {
  if (c.total < 2 || c.posicion === 1 || c.precioMasBajoPorUnidad <= 0) return null;
  const umbral = umbralAlertaPrecio(c.precioMasBajoPorUnidad, u);
  if (c.diferenciaPorUnidad <= umbral) return null;
  return { umbral, diferenciaPct: Math.round((c.diferenciaPorUnidad / c.precioMasBajoPorUnidad) * 1000) / 10 };
}

/** Las alertas de GET /alertas/proveedor, de la mayor diferencia en % a la menor. */
export function alertasPrecioCompetencia(
  comparacion: ComparacionOfertaBase[],
  u: UmbralAlertaPrecio = UMBRAL_ALERTA_PRECIO
): AlertaPrecioCompetenciaDto[] {
  const alertas: AlertaPrecioCompetenciaDto[] = [];
  for (const c of comparacion) {
    const a = evaluarAlertaPrecio(c, u);
    if (!a) continue;
    alertas.push({
      ofertaId: c.ofertaId,
      productoId: c.productoId,
      producto: c.producto,
      formato: c.formato,
      unidadesPorCaja: c.unidadesPorCaja,
      miPrecio: c.miPrecio,
      miPrecioPorUnidad: c.miPrecioPorUnidad,
      precioMasBajoPorUnidad: c.precioMasBajoPorUnidad,
      diferenciaPorUnidad: c.diferenciaPorUnidad,
      diferenciaPct: a.diferenciaPct,
      umbral: a.umbral,
      posicion: c.posicion,
      total: c.total
    });
  }
  return alertas.sort((a, b) => b.diferenciaPct - a.diferenciaPct || a.producto.localeCompare(b.producto));
}
