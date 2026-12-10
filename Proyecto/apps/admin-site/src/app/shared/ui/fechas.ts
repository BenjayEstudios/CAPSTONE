// Fechas en es-CL para los controles propios del admin-site. Los <input
// type="date|month"> nativos se muestran con el idioma del navegador ("December
// 2026", "mm/dd/yyyy"); estos helpers arman las etiquetas en espanol.

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** "2026-12" -> "diciembre 2026"; null si no es un mes valido. */
export function etiquetaMes(mes: string): string | null {
  const m = /^(\d{4})-(\d{2})$/.exec(mes);
  if (!m) return null;
  const i = Number(m[2]) - 1;
  return i >= 0 && i < 12 ? `${MESES[i]} ${m[1]}` : null;
}

/** Los `cantidad` meses hasta `max` (incluido), del mas nuevo al mas viejo, como "AAAA-MM". */
export function mesesHasta(max: string, cantidad = 24): string[] {
  const m = /^(\d{4})-(\d{2})$/.exec(max);
  if (!m) return [];
  let anio = Number(m[1]);
  let mes = Number(m[2]);
  const salida: string[] = [];
  for (let k = 0; k < cantidad; k++) {
    salida.push(`${anio}-${String(mes).padStart(2, "0")}`);
    mes -= 1;
    if (mes === 0) {
      mes = 12;
      anio -= 1;
    }
  }
  return salida;
}

/** "2026-12-08" -> "08-12-2026"; "" si no es ISO. */
export function isoATexto(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
}

/**
 * "08-12-2026", "8/12/2026" o "2026-12-08" -> "2026-12-08". "" si esta vacio;
 * null si no es una fecha real (31-02-2026, texto a medias).
 */
export function textoAIso(texto: string): string | null {
  const t = texto.trim();
  if (!t) return "";
  let d: number, m: number, a: number;
  const cl = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(t);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (cl) [d, m, a] = [Number(cl[1]), Number(cl[2]), Number(cl[3])];
  else if (iso) [a, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else return null;
  const f = new Date(Date.UTC(a, m - 1, d));
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d) return null;
  return `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
