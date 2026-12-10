import { ErrorAplicacion } from "../errors.js";

// Lectura de celdas de planillas Excel ya traducidas a escalares: la comparten
// la importacion del catalogo maestro y la de ofertas del proveedor (KAN-227).

export type Celda = string | number | boolean | Date | null | undefined;

/** Encabezado normalizado: sin tildes, en minusculas y con separadores como un espacio. */
export const normalizarEncabezado = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9%]+/g, " ").trim();

export const textoDeCelda = (v: Celda): string | undefined => {
  if (v === null || v === undefined) return undefined;
  const s = String(v).trim();
  return s === "" ? undefined : s;
};

export function numeroDeCelda(v: Celda, campo: string): number | undefined {
  const t = textoDeCelda(v);
  if (t === undefined) return undefined;
  if (typeof v === "number") return v;
  // "$28.000" / "1,5" -> 28000 / 1.5 (punto como miles solo si agrupa de a 3 digitos).
  const limpio = t.replace(/[$\s]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  const n = Number(limpio);
  if (!Number.isFinite(n)) throw new ErrorAplicacion(400, "VALIDACION", `${campo}: "${t}" no es un numero`);
  return n;
}
