// Cliente mínimo de Open Food Facts (OFF) para buscar la foto frontal de un
// producto (KAN-222). Solo lee la API pública de OFF; no escribe nada allá.
//
// Licencias de OFF: los datos son ODbL y las IMÁGENES son CC BY-SA 3.0. Por
// eso cada candidato lleva su atribución (autor, página del producto en OFF
// y licencia), que hay que mostrar junto a la foto (ver
// docs/desarrollo/FOTOS-DE-PRODUCTOS.md).
import { ANCHO_MINIMO_IMAGEN } from "@cotizapp/domain";

export const OFF_BASE = "https://world.openfoodfacts.org";
export const OFF_IMAGENES = "https://images.openfoodfacts.org/images/products";
export const LICENCIA_IMAGENES = "CC BY-SA 3.0";
export const URL_LICENCIA = "https://creativecommons.org/licenses/by-sa/3.0/deed.es";
// Genérico del proyecto, sin datos personales (OFF pide identificar la app).
export const USER_AGENT_POR_DEFECTO = "Cotizapp-FotosProductos/1.0 (proyecto academico)";

// OFF pide no pasar de 100 lecturas de producto por minuto y 10 búsquedas
// por minuto. Vamos bastante más lento: 1 lectura por segundo y 1 búsqueda
// cada 7 segundos.
export const INTERVALO_PRODUCTO_MS = 1_000;
export const INTERVALO_BUSQUEDA_MS = 7_000;
export const INTERVALO_IMAGEN_MS = 1_000;

type Fetch = typeof fetch;

interface TamanoOff {
  w?: number;
  h?: number;
}

// Forma de "images" en la API v2 de OFF: claves numéricas = fotos subidas
// (con uploader), claves "front_es", "front_en"... = recortes seleccionados.
interface ImagenOff {
  imgid?: string | number;
  rev?: string | number;
  uploader?: string;
  sizes?: Record<string, TamanoOff | undefined>;
}

export interface ProductoOff {
  code?: string;
  product_name?: string;
  brands?: string;
  lang?: string;
  images?: Record<string, ImagenOff | undefined>;
}

export interface Candidato {
  offCodigo: string;
  offNombre: string;
  imagenUrl: string;
  ancho: number;
  alto: number;
  autor: string;
  paginaOff: string;
  licencia: string;
  atribucion: string;
}

export type Eleccion = { candidato: Candidato } | { motivo: string };

// Carpeta de las imágenes de un código en el servidor de OFF:
// 3017620422003 -> 301/762/042/2003; códigos de 8 dígitos o menos, tal cual.
export function carpetaOff(codigo: string): string {
  if (codigo.length <= 8) return codigo;
  const relleno = codigo.padStart(13, "0");
  return `${relleno.slice(0, 3)}/${relleno.slice(3, 6)}/${relleno.slice(6, 9)}/${relleno.slice(9)}`;
}

export function paginaProductoOff(codigo: string): string {
  return `${OFF_BASE}/product/${codigo}`;
}

export function atribucion(autor: string, pagina: string): string {
  const quien = autor ? `${autor} / Open Food Facts` : "Open Food Facts";
  return `Foto: ${quien} (${pagina}), ${LICENCIA_IMAGENES} (${URL_LICENCIA})`;
}

// Orden de preferencia de los recortes frontales: español, el idioma del
// producto, inglés y después cualquier otro front_*.
function clavesFrontales(p: ProductoOff): string[] {
  const imagenes = p.images ?? {};
  const preferidas = ["front_es", p.lang ? `front_${p.lang}` : "", "front_en"].filter(Boolean);
  const otras = Object.keys(imagenes).filter((k) => k.startsWith("front_") && !preferidas.includes(k)).sort();
  return [...new Set([...preferidas, ...otras])].filter((k) => imagenes[k]);
}

// Elige la foto frontal más grande que cumpla el ancho mínimo de Cotizapp
// (ANCHO_MINIMO_IMAGEN, el mismo que valida POST /productos/:id/imagenes/archivo).
// Primero el recorte seleccionado ("full"); si es chico, la foto original de
// donde salió (sin recortar, suele ser más grande).
export function elegirImagen(p: ProductoOff): Eleccion {
  const codigo = p.code ?? "";
  if (!codigo) return { motivo: "producto de OFF sin código" };
  const imagenes = p.images ?? {};
  const frontales = clavesFrontales(p);
  if (frontales.length === 0) return { motivo: "OFF no tiene foto frontal" };

  const carpeta = carpetaOff(codigo);
  const pagina = paginaProductoOff(codigo);
  const armar = (url: string, t: TamanoOff, autor: string): Eleccion => ({
    candidato: {
      offCodigo: codigo,
      offNombre: [p.product_name, p.brands].filter(Boolean).join(" - "),
      imagenUrl: url,
      ancho: t.w ?? 0,
      alto: t.h ?? 0,
      autor,
      paginaOff: pagina,
      licencia: LICENCIA_IMAGENES,
      atribucion: atribucion(autor, pagina)
    }
  });

  let mayor = 0;
  for (const clave of frontales) {
    const sel = imagenes[clave]!;
    const original = sel.imgid !== undefined ? imagenes[String(sel.imgid)] : undefined;
    const autor = original?.uploader ?? "";
    const recorte = sel.sizes?.full;
    if (recorte?.w && recorte.w >= ANCHO_MINIMO_IMAGEN && sel.rev !== undefined) {
      return armar(`${OFF_IMAGENES}/${carpeta}/${clave}.${sel.rev}.full.jpg`, recorte, autor);
    }
    const completa = original?.sizes?.full;
    if (completa?.w && completa.w >= ANCHO_MINIMO_IMAGEN) {
      return armar(`${OFF_IMAGENES}/${carpeta}/${sel.imgid}.jpg`, completa, autor);
    }
    mayor = Math.max(mayor, recorte?.w ?? 0, completa?.w ?? 0);
  }
  return { motivo: `foto frontal de ${mayor} px de ancho, menos que el mínimo de ${ANCHO_MINIMO_IMAGEN}` };
}

// Espera lo necesario para que entre dos llamadas pasen al menos intervaloMs.
export class Limitador {
  private ultima = -Infinity;
  constructor(
    private readonly intervaloMs: number,
    private readonly ahora: () => number = Date.now,
    private readonly dormir: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))
  ) {}

  async turno(): Promise<void> {
    const espera = this.ultima + this.intervaloMs - this.ahora();
    if (espera > 0) await this.dormir(espera);
    this.ultima = this.ahora();
  }
}

const CAMPOS = "code,product_name,brands,lang,images";

export class ClienteOff {
  private readonly productos: Limitador;
  private readonly busquedas: Limitador;
  private readonly imagenes: Limitador;

  constructor(
    private readonly deps: {
      fetch: Fetch;
      userAgent?: string;
      ahora?: () => number;
      dormir?: (ms: number) => Promise<void>;
    }
  ) {
    this.productos = new Limitador(INTERVALO_PRODUCTO_MS, deps.ahora, deps.dormir);
    this.busquedas = new Limitador(INTERVALO_BUSQUEDA_MS, deps.ahora, deps.dormir);
    this.imagenes = new Limitador(INTERVALO_IMAGEN_MS, deps.ahora, deps.dormir);
  }

  private async pedir(url: string): Promise<Response> {
    const r = await this.deps.fetch(url, { headers: { "User-Agent": this.deps.userAgent ?? USER_AGENT_POR_DEFECTO } });
    if (r.status === 429) throw new Error("Open Food Facts respondió 429 (demasiadas solicitudes): espera unos minutos.");
    return r;
  }

  async porCodigo(codigo: string): Promise<ProductoOff | null> {
    await this.productos.turno();
    const r = await this.pedir(`${OFF_BASE}/api/v2/product/${encodeURIComponent(codigo)}.json?fields=${CAMPOS}`);
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`OFF /product/${codigo}: HTTP ${r.status}`);
    const cuerpo = (await r.json()) as { status?: number; product?: ProductoOff };
    return cuerpo.status === 1 && cuerpo.product ? cuerpo.product : null;
  }

  async porNombre(texto: string, cuantos = 5): Promise<ProductoOff[]> {
    await this.busquedas.turno();
    const q = new URLSearchParams({
      search_terms: texto,
      search_simple: "1",
      action: "process",
      json: "1",
      page_size: String(cuantos),
      fields: CAMPOS
    });
    const r = await this.pedir(`${OFF_BASE}/cgi/search.pl?${q}`);
    if (!r.ok) throw new Error(`OFF búsqueda "${texto}": HTTP ${r.status}`);
    const cuerpo = (await r.json()) as { products?: ProductoOff[] };
    return cuerpo.products ?? [];
  }

  async descargar(url: string): Promise<Buffer> {
    if (!url.startsWith(`${OFF_IMAGENES}/`)) throw new Error(`URL fuera de images.openfoodfacts.org: ${url}`);
    await this.imagenes.turno();
    const r = await this.pedir(url);
    if (!r.ok) throw new Error(`Descarga ${url}: HTTP ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  }
}

// Busca por código de barras si hay EAN y, si no aparece (o no tiene una
// foto que sirva), por nombre: el primer resultado con foto apta.
export async function buscarCandidato(
  off: ClienteOff,
  producto: { ean: string | null; nombre: string; marca?: string | null }
): Promise<Eleccion & { busqueda: "codigo" | "nombre" | "" }> {
  let motivo = "";
  if (producto.ean) {
    const p = await off.porCodigo(producto.ean);
    if (p) {
      const e = elegirImagen(p);
      if ("candidato" in e) return { ...e, busqueda: "codigo" };
      motivo = `por código: ${e.motivo}`;
    } else {
      motivo = "código no está en OFF";
    }
  }
  const texto = [producto.nombre, producto.marca && !producto.nombre.toLowerCase().includes(producto.marca.toLowerCase()) ? producto.marca : ""]
    .filter(Boolean)
    .join(" ");
  const resultados = await off.porNombre(texto);
  for (const p of resultados) {
    const e = elegirImagen(p);
    if ("candidato" in e) return { ...e, busqueda: "nombre" };
  }
  const porNombre = resultados.length === 0 ? "sin resultados por nombre" : "ningún resultado por nombre con foto apta";
  return { motivo: [motivo, porNombre].filter(Boolean).join("; "), busqueda: "" };
}
