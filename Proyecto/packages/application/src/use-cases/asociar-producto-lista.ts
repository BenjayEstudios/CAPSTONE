import type { FilaListaExtraida, NivelConfianza, Producto, ProductoRepository, ViaAsociacionIA } from "@cotizapp/domain";

// Asociacion de una fila de una lista de precios con el catalogo maestro
// (KAN-236). Orden:
//  1. EAN y despues SKU, si la fila los trae y existen: confianza alta.
//  2. Si no, nombre + marca con la busqueda del catalogo (FULLTEXT del nombre)
//     y se elige el candidato con mejor puntaje: nombre 60 %, marca 25 %,
//     formato 15 %. alta >= 0,8; media >= 0,6; baja >= 0,4; menos, sin
//     candidato. Si el segundo queda a menos de 0,05 del primero, la
//     confianza baja un nivel (es ambiguo).

export type RepositorioAsociacion = Pick<ProductoRepository, "buscarPorEan" | "buscarPorSku" | "buscarCandidatos">;

export interface Asociacion {
  producto: Producto;
  via: ViaAsociacionIA;
  confianza: NivelConfianza;
  /** 0 a 1 (1 por codigo). */
  puntaje: number;
}

/** Candidatos que se piden al catalogo por fila. */
export const CANDIDATOS_POR_FILA = 10;
export const UMBRALES_CONFIANZA = { alta: 0.8, media: 0.6, baja: 0.4 } as const;
const MARGEN_AMBIGUO = 0.05;

const PALABRAS_VACIAS = new Set(["de", "del", "la", "las", "el", "los", "en", "con", "para", "por", "y", "x", "un", "una", "sin"]);

const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Plural simple, igual que la busqueda del catalogo: "quesos" -> "queso".
function singular(t: string): string {
  if (t.length >= 5 && t.endsWith("es")) return t.slice(0, -2);
  if (t.length >= 4 && t.endsWith("s")) return t.slice(0, -1);
  return t;
}

/** Palabras de un texto para comparar: sin tildes ni plurales, sin palabras vacias. Los numeros cuentan ("grado 1" != "grado 2"). */
export function palabras(s: string | null): Set<string> {
  if (!s) return new Set();
  const ts = normalizar(s)
    // "3,5" es un numero, no dos.
    .replace(/(\d),(\d)/g, "$1.$2")
    .split(/[^a-z0-9.]+/)
    .map((t) => t.replace(/^\.+|\.+$/g, ""))
    .filter((t) => (/^\d/.test(t) ? t.length > 0 : t.length >= 2 && !PALABRAS_VACIAS.has(t)))
    .map(singular);
  return new Set(ts);
}

/** Coeficiente de Dice: 2|A n B| / (|A| + |B|). */
function dice(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let comunes = 0;
  for (const t of a) if (b.has(t)) comunes += 1;
  return (2 * comunes) / (a.size + b.size);
}

const marcaClave = (s: string | null) => (s ? normalizar(s).replace(/[^a-z0-9]/g, "") : "");

/** Puntaje 0..1 de que la fila sea el producto. Sin dato de un lado, marca y formato cuentan a medias. */
export function puntajeCandidato(f: Pick<FilaListaExtraida, "nombre" | "marca" | "formato">, p: Pick<Producto, "nombre" | "marca" | "formato">): number {
  const nombre = dice(palabras(f.nombre), palabras(p.nombre));
  const mf = marcaClave(f.marca);
  const mp = marcaClave(p.marca);
  const marca = !mf || !mp ? 0.5 : mf === mp ? 1 : 0;
  const formato = !f.formato || !p.formato ? 0.5 : dice(palabras(f.formato), palabras(p.formato));
  return 0.6 * nombre + 0.25 * marca + 0.15 * formato;
}

const NIVELES: NivelConfianza[] = ["alta", "media", "baja"];

function nivel(puntaje: number): NivelConfianza | null {
  if (puntaje >= UMBRALES_CONFIANZA.alta) return "alta";
  if (puntaje >= UMBRALES_CONFIANZA.media) return "media";
  if (puntaje >= UMBRALES_CONFIANZA.baja) return "baja";
  return null;
}

/** La menor de dos confianzas (para combinar la de lectura con la de asociacion). */
export function menorConfianza(a: NivelConfianza, b: NivelConfianza): NivelConfianza {
  return NIVELES[Math.max(NIVELES.indexOf(a), NIVELES.indexOf(b))]!;
}

export async function asociarFila(repo: RepositorioAsociacion, f: FilaListaExtraida): Promise<Asociacion | null> {
  const ean = f.ean?.replace(/\D/g, "") || null;
  if (ean) {
    const p = await repo.buscarPorEan(ean);
    if (p && p.estado === "publicado") return { producto: p, via: "ean", confianza: "alta", puntaje: 1 };
  }
  const sku = f.sku?.trim().toUpperCase() || null;
  if (sku) {
    const p = await repo.buscarPorSku(sku);
    if (p && p.estado === "publicado") return { producto: p, via: "sku", confianza: "alta", puntaje: 1 };
  }

  const texto = [f.nombre, f.marca].filter(Boolean).join(" ");
  const candidatos = await repo.buscarCandidatos(texto, CANDIDATOS_POR_FILA);
  const ordenados = candidatos
    .map((p) => ({ p, puntaje: puntajeCandidato(f, p) }))
    .sort((a, b) => b.puntaje - a.puntaje || a.p.id - b.p.id);
  const [mejor, segundo] = ordenados;
  if (!mejor) return null;
  let confianza = nivel(mejor.puntaje);
  if (!confianza) return null;
  if (segundo && mejor.puntaje - segundo.puntaje < MARGEN_AMBIGUO) {
    const bajado = NIVELES[NIVELES.indexOf(confianza) + 1];
    confianza = bajado ?? "baja";
  }
  return { producto: mejor.p, via: "nombre", confianza, puntaje: Math.round(mejor.puntaje * 100) / 100 };
}
