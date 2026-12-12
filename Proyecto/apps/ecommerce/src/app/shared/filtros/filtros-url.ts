import { ActivatedRoute, ParamMap, Router } from "@angular/router";

// Filtros persistidos en la URL (2026-12-12): cada modulo del panel del
// proveedor lee sus filtros de los query params y los escribe al cambiar, asi
// un enlace o Atras/Adelante reproducen la vista. replaceUrl evita llenar el
// historial con cada tecla; el scroll no se mueve (KAN-249: mismo path).

export type ValoresFiltro = Record<string, string | number | null | undefined>;

/** Lee los parametros pedidos; vacio o ausente = null. */
export function leerFiltros<K extends string>(params: ParamMap, claves: readonly K[]): Record<K, string | null> {
  const r = {} as Record<K, string | null>;
  for (const k of claves) {
    const v = params.get(k);
    r[k] = v && v.trim() ? v : null;
  }
  return r;
}

/** Escribe los filtros en la URL actual; null, undefined o "" quitan el parametro. */
export function escribirFiltros(router: Router, route: ActivatedRoute, valores: ValoresFiltro): Promise<boolean> {
  const queryParams: Record<string, string | null> = {};
  for (const [k, v] of Object.entries(valores)) {
    queryParams[k] = v === null || v === undefined || String(v).trim() === "" ? null : String(v);
  }
  return router.navigate([], { relativeTo: route, queryParams, queryParamsHandling: "merge", replaceUrl: true });
}

/** Cuantos filtros tienen valor (para el boton "Limpiar filtros"). */
export function filtrosActivos(valores: ValoresFiltro): number {
  return Object.values(valores).filter((v) => v !== null && v !== undefined && String(v).trim() !== "").length;
}

/** Texto en minusculas y sin tildes, para buscar en el navegador. */
export function normalizar(texto: string | null | undefined): string {
  return (texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}
