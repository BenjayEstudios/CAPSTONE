// Fotos de productos desde Open Food Facts (KAN-222). Guía de uso:
// docs/desarrollo/FOTOS-DE-PRODUCTOS.md. Resumen:
//
//   pnpm fotos:off                      # --prueba (default): consulta OFF y muestra
//                                       # qué foto tomaría; no descarga ni sube nada
//   pnpm fotos:off --descargar          # baja las fotos a la carpeta de revisión
//                                       # y escribe revision.csv
//   (una persona revisa las fotos y escribe "si" en la columna "aprobada")
//   pnpm fotos:off --aplicar            # sube SOLO las aprobadas, por la API
//
// Opciones: --carpeta <dir> (default ./fotos-off-revision), --limite <n>.
// Variables: COTIZAPP_API_URL (default http://localhost:8000; en QA
// https://cotizapp.duckdns.org/api), COTIZAPP_TOKEN o COTIZAPP_EMAIL +
// COTIZAPP_CLAVE (+ COTIZAPP_CODIGO_MFA), OFF_USER_AGENT (opcional).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { AtribucionImagenDto } from "@cotizapp/domain";
import { ApiCotizapp, type ProductoSinFoto } from "./api-cotizapp.js";
import { escribirCsv, leerCsv } from "./csv.js";
import { buscarCandidato, ClienteOff, LICENCIA_IMAGENES, URL_LICENCIA } from "./open-food-facts.js";

export const COLUMNAS_REVISION = [
  "producto_id",
  "sku",
  "ean",
  "nombre",
  "busqueda",
  "off_codigo",
  "off_nombre",
  "imagen_url",
  "ancho",
  "alto",
  "archivo",
  // Opcional: quién publica la foto ("Open Food Facts", "Jumbo.cl",
  // "Unsplash"). Si falta, solo una fila de OFF la deduce.
  "fuente",
  "licencia",
  "autor",
  "atribucion",
  "pagina_off",
  "motivo",
  "aprobada"
] as const;

export const COLUMNAS_APLICADAS = ["producto_id", "sku", "nombre", "url_cotizapp", "imagen_url", "fuente", "licencia", "autor", "atribucion", "pagina_off", "aplicada_en"] as const;

const APROBADA = new Set(["si", "sí", "s", "x", "yes", "y", "1"]);

const FUENTE_OFF = "Open Food Facts";

/** true si la fila viene de Open Food Facts (código OFF o página en openfoodfacts.org). */
function esDeOff(f: Record<string, string | undefined>): boolean {
  if ((f.off_codigo ?? "").trim()) return true;
  try {
    const host = new URL(f.pagina_off ?? "").hostname;
    return host === "openfoodfacts.org" || host.endsWith(".openfoodfacts.org");
  } catch {
    return false;
  }
}

/**
 * Atribución que viaja con la imagen (KAN-222), tomada de la fila de
 * revision.csv. "Open Food Facts" y CC BY-SA 3.0 son solo el respaldo de las
 * filas de OFF: una foto de otra fuente (Jumbo.cl, Unsplash) nunca queda
 * atribuida a OFF ni con el enlace a CC BY-SA. Devuelve un error si la fila no
 * trae fuente o licencia y no es de OFF.
 */
export function atribucionDeFila(f: Record<string, string | undefined>): AtribucionImagenDto | { error: string } {
  const deOff = esDeOff(f);
  const fuente = (f.fuente ?? "").trim() || (deOff ? FUENTE_OFF : "");
  const licencia = (f.licencia ?? "").trim() || (deOff ? LICENCIA_IMAGENES : "");
  if (!fuente) return { error: "sin fuente (columna fuente vacía y la fila no es de Open Food Facts)" };
  if (!licencia) return { error: "sin licencia" };
  return {
    fuente,
    autor: (f.autor ?? "").trim() || null,
    licencia,
    licenciaUrl: /^CC BY-SA\b/i.test(licencia) ? URL_LICENCIA : null,
    urlFuente: (f.pagina_off ?? "").trim() || null
  };
}

type Modo = "prueba" | "descargar" | "aplicar";

export interface Dependencias {
  fetch: typeof fetch;
  env: Record<string, string | undefined>;
  log: (linea: string) => void;
  cwd: string;
  ahora?: () => number;
  dormir?: (ms: number) => Promise<void>;
}

function opciones(argv: string[]) {
  let modo: Modo | undefined;
  let carpeta = "fotos-off-revision";
  let limite = Infinity;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--prueba" || a === "--descargar" || a === "--aplicar") {
      const m = a.slice(2) as Modo;
      if (modo && modo !== m) throw new Error("Usa solo uno de --prueba, --descargar o --aplicar.");
      modo = m;
    } else if (a === "--carpeta") {
      carpeta = argv[++i] ?? "";
      if (!carpeta) throw new Error("--carpeta necesita una ruta.");
    } else if (a === "--limite") {
      limite = Number(argv[++i]);
      if (!Number.isInteger(limite) || limite < 1) throw new Error("--limite debe ser un entero >= 1.");
    } else if (a === "--") {
      continue;
    } else {
      throw new Error(`Opción desconocida: ${a}`);
    }
  }
  return { modo: modo ?? "prueba", carpeta, limite };
}

function slug(texto: string): string {
  return (
    texto
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "producto"
  );
}

function esJpgOPng(b: Buffer): boolean {
  const jpg = b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const png = b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return jpg || png;
}

function credenciales(env: Dependencias["env"]) {
  return { token: env.COTIZAPP_TOKEN, email: env.COTIZAPP_EMAIL, clave: env.COTIZAPP_CLAVE, codigoMfa: env.COTIZAPP_CODIGO_MFA };
}

async function buscar(modo: "prueba" | "descargar", dir: string, limite: number, deps: Dependencias, api: ApiCotizapp) {
  const revision = path.join(dir, "revision.csv");
  if (modo === "descargar" && existsSync(revision)) {
    throw new Error(`${revision} ya existe (puede tener aprobaciones). Muévelo o usa otra --carpeta.`);
  }
  const off = new ClienteOff({ fetch: deps.fetch, userAgent: deps.env.OFF_USER_AGENT || undefined, ahora: deps.ahora, dormir: deps.dormir });
  const productos: ProductoSinFoto[] = await api.productosSinFoto(limite);
  deps.log(`${productos.length} producto(s) sin foto.`);
  if (modo === "descargar") mkdirSync(dir, { recursive: true });

  const filas: Array<Record<string, string | number>> = [];
  for (const p of productos) {
    const fila: Record<string, string | number> = { producto_id: p.id, sku: p.sku, ean: p.ean ?? "", nombre: p.nombre, aprobada: "" };
    try {
      const e = await buscarCandidato(off, p);
      fila.busqueda = e.busqueda;
      if ("candidato" in e) {
        const c = e.candidato;
        Object.assign(fila, {
          off_codigo: c.offCodigo,
          off_nombre: c.offNombre,
          imagen_url: c.imagenUrl,
          ancho: c.ancho,
          alto: c.alto,
          fuente: FUENTE_OFF,
          licencia: c.licencia,
          autor: c.autor,
          atribucion: c.atribucion,
          pagina_off: c.paginaOff
        });
        if (modo === "descargar") {
          const bytes = await off.descargar(c.imagenUrl);
          if (!esJpgOPng(bytes)) throw new Error("lo descargado no es JPG ni PNG");
          const archivo = `${p.id}-${slug(p.nombre)}.jpg`;
          writeFileSync(path.join(dir, archivo), bytes);
          fila.archivo = archivo;
        }
        deps.log(`#${p.id} ${p.nombre}: ${e.busqueda === "codigo" ? "por código" : "por NOMBRE (revisar que sea el mismo producto)"} -> ${c.offNombre} ${c.ancho}x${c.alto} ${c.imagenUrl}`);
      } else {
        fila.motivo = e.motivo;
        deps.log(`#${p.id} ${p.nombre}: sin candidato (${e.motivo})`);
      }
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : String(err);
      if (mensaje.includes("429")) throw err;
      fila.motivo = `error: ${mensaje}`;
      deps.log(`#${p.id} ${p.nombre}: error (${mensaje})`);
    }
    filas.push(fila);
  }

  const conCandidato = filas.filter((f) => f.imagen_url).length;
  if (modo === "descargar") {
    writeFileSync(revision, escribirCsv(COLUMNAS_REVISION, filas));
    deps.log(`${conCandidato} foto(s) en ${dir}. Revisa cada una y escribe "si" en la columna "aprobada" de ${revision}; después: --aplicar.`);
  } else {
    deps.log(`Prueba: ${conCandidato} candidato(s); no se descargó ni subió nada. Para bajar las fotos a revisión: --descargar.`);
  }
}

async function aplicar(dir: string, limite: number, deps: Dependencias, api: ApiCotizapp) {
  const revision = path.join(dir, "revision.csv");
  if (!existsSync(revision)) throw new Error(`No existe ${revision}: corre primero --descargar.`);
  const aprobadas = leerCsv(readFileSync(revision, "utf8"))
    .filter((f) => APROBADA.has((f.aprobada ?? "").toLowerCase()) && f.archivo)
    .slice(0, limite);
  deps.log(`${aprobadas.length} foto(s) aprobada(s) en ${revision}.`);

  const archivoAplicadas = path.join(dir, "aplicadas.csv");
  const aplicadas: Array<Record<string, string>> = existsSync(archivoAplicadas) ? leerCsv(readFileSync(archivoAplicadas, "utf8")) : [];
  for (const f of aprobadas) {
    const id = Number(f.producto_id);
    const archivo = f.archivo ?? "";
    // Solo un nombre de archivo de la carpeta de revisión, nunca una ruta.
    if (!Number.isInteger(id) || archivo !== path.basename(archivo)) {
      deps.log(`Fila inválida (producto ${f.producto_id}, archivo ${archivo}): se omite.`);
      continue;
    }
    const atribucion = atribucionDeFila(f);
    if ("error" in atribucion) {
      deps.log(`#${id}: ${atribucion.error}; se omite.`);
      continue;
    }
    try {
      const p = await api.producto(id);
      if (p.imagenes.length > 0) {
        deps.log(`#${id} ${p.nombre}: ya tiene foto, no se toca.`);
        continue;
      }
      const subida = await api.subirArchivo(id, archivo, readFileSync(path.join(dir, archivo)));
      // La atribucion viaja con la imagen y se muestra bajo la foto (KAN-222).
      await api.registrarImagenes(id, [
        { url: subida.url, textoAlt: p.nombre, esPrincipal: true, orden: 0, ancho: subida.ancho, alto: subida.alto, atribucion }
      ]);
      aplicadas.push({
        producto_id: String(id),
        sku: p.sku,
        nombre: p.nombre,
        url_cotizapp: subida.url,
        imagen_url: f.imagen_url ?? "",
        fuente: atribucion.fuente,
        licencia: atribucion.licencia,
        autor: f.autor ?? "",
        atribucion: f.atribucion ?? "",
        pagina_off: f.pagina_off ?? "",
        aplicada_en: new Date(deps.ahora?.() ?? Date.now()).toISOString()
      });
      deps.log(`#${id} ${p.nombre}: subida -> ${subida.url}`);
    } catch (err) {
      deps.log(`#${id}: error (${err instanceof Error ? err.message : String(err)})`);
    }
  }
  writeFileSync(archivoAplicadas, escribirCsv(COLUMNAS_APLICADAS, aplicadas));
  deps.log(`Atribuciones de lo subido en ${archivoAplicadas} (guárdalo: las licencias, como CC BY-SA, exigen mostrarlas).`);
}

export async function ejecutar(argv: string[], deps: Dependencias): Promise<void> {
  const { modo, carpeta, limite } = opciones(argv);
  const dir = path.resolve(deps.cwd, carpeta);
  const api = new ApiCotizapp(deps.env.COTIZAPP_API_URL || "http://localhost:8000", deps.fetch);
  await api.ingresar(credenciales(deps.env));
  if (modo === "aplicar") await aplicar(dir, limite, deps, api);
  else await buscar(modo, dir, limite, deps, api);
}
