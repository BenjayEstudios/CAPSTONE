// Reglas de compra que comparten la ficha, el carro, el checkout y el panel
// del proveedor. Son las mismas que valida el backend (planificarOrden en
// carro.use-cases.ts y precioPorUnidad en packages/domain): el precio de la
// oferta es el de UNA CAJA, la cantidad va en cajas y el minimo de compra
// tambien va en cajas (KAN-212).
import { formatearClp } from "./formato";

export interface DatosMinimo {
  minimoCompra: number | null;
}

/** Unidades que trae la caja: sin dato (o 0) se vende de a 1. */
export function unidadesDeCaja(unidadesPorCaja: number | null | undefined): number {
  return unidadesPorCaja && unidadesPorCaja > 0 ? unidadesPorCaja : 1;
}

/** Precio de una unidad de la caja, redondeado al peso: 49960 por caja de 4 -> 12490. */
export function precioPorUnidad(precioCaja: number, unidadesPorCaja: number | null | undefined): number {
  return Math.round(precioCaja / unidadesDeCaja(unidadesPorCaja));
}

/** Cajas que hay que pedir para cumplir el minimo de compra (en cajas); al menos 1. */
export function cajasMinimas(o: DatosMinimo): number {
  return Math.max(1, o.minimoCompra ?? 1);
}

/** "1 caja" / "3 cajas". */
export function cajas(n: number): string {
  return `${n} ${n === 1 ? "caja" : "cajas"}`;
}

/** "1 unidad" / "4 unidades". */
export function unidades(n: number): string {
  return `${n} ${n === 1 ? "unidad" : "unidades"}`;
}

/** "Mínimo 2 cajas" / "Sin mínimo". */
export function textoMinimo(minimoCompra: number | null): string {
  return minimoCompra && minimoCompra > 1 ? `Mínimo ${cajas(minimoCompra)}` : "Sin mínimo";
}

/**
 * "$49.960 por caja (4 unidades) · $12.490 c/u". Con una sola unidad por caja
 * el precio por unidad es el mismo y no se repite.
 */
export function textoPrecioCaja(precioCaja: number, unidadesPorCaja: number | null | undefined): string {
  const n = unidadesDeCaja(unidadesPorCaja);
  const caja = `${formatearClp(precioCaja)} por caja (${unidades(n)})`;
  return n === 1 ? caja : `${caja} · ${formatearClp(precioPorUnidad(precioCaja, n))} c/u`;
}
