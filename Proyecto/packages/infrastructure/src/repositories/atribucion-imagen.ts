import type { AtribucionImagen } from "@cotizapp/domain";

// Atribucion de una imagen ajena dentro de producto.imagenes (JSON, claves
// snake_case como el resto del elemento). KAN-222: sin migracion, es una
// clave opcional mas del JSON.
export interface AtribucionJson {
  fuente: string;
  autor?: string;
  licencia: string;
  licencia_url?: string;
  url_fuente?: string;
}

export function atribucionToJson(a: AtribucionImagen): AtribucionJson {
  const j: AtribucionJson = { fuente: a.fuente, licencia: a.licencia };
  if (a.autor) j.autor = a.autor;
  if (a.licenciaUrl) j.licencia_url = a.licenciaUrl;
  if (a.urlFuente) j.url_fuente = a.urlFuente;
  return j;
}

export function atribucionFromJson(j: unknown): AtribucionImagen | undefined {
  if (!j || typeof j !== "object") return undefined;
  const o = j as Partial<AtribucionJson>;
  if (typeof o.fuente !== "string" || typeof o.licencia !== "string") return undefined;
  const a: AtribucionImagen = { fuente: o.fuente, licencia: o.licencia };
  if (typeof o.autor === "string") a.autor = o.autor;
  if (typeof o.licencia_url === "string") a.licenciaUrl = o.licencia_url;
  if (typeof o.url_fuente === "string") a.urlFuente = o.url_fuente;
  return a;
}

// Atribucion de la imagen que muestra el catalogo: la principal o, si no
// hay, la de menor orden (mismo criterio que la URL). null si es propia.
export function atribucionImagenPrincipal(imagenes: unknown): AtribucionImagen | null {
  let lista: unknown = imagenes;
  if (typeof lista === "string") {
    try {
      lista = JSON.parse(lista);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(lista) || lista.length === 0) return null;
  const imgs = lista as Array<{ es_principal?: boolean; orden?: number; atribucion?: unknown }>;
  const elegida = imgs.find((i) => i.es_principal) ?? [...imgs].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0))[0];
  return atribucionFromJson(elegida?.atribucion) ?? null;
}
