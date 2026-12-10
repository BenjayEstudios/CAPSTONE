import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { reemplazarImagenesSchema } from "@cotizapp/domain";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ApiCotizapp } from "./api-cotizapp.js";
import { atribucionDeFila, COLUMNAS_REVISION, ejecutar } from "./cli.js";
import { escribirCsv, leerCsv } from "./csv.js";
import { carpetaOff, ClienteOff, elegirImagen, Limitador, type ProductoOff } from "./open-food-facts.js";

// Nada de red: todos los fetch son simulados (KAN-222).

const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

const OFF_GRANDE: ProductoOff = {
  code: "7801234567890",
  product_name: "Aceite maravilla 1 L",
  brands: "Marca A",
  lang: "es",
  images: {
    "3": { uploader: "contribuidor-off", sizes: { full: { w: 2000, h: 2400 } } },
    front_es: { imgid: "3", rev: "7", sizes: { full: { w: 1500, h: 1800 } } }
  }
};

// Recorte chico, pero la foto original sí alcanza.
const OFF_ORIGINAL: ProductoOff = {
  code: "12345678",
  product_name: "Arroz grado 1",
  lang: "fr",
  images: {
    "1": { uploader: "otra-persona", sizes: { full: { w: 1300, h: 1300 } } },
    front_fr: { imgid: "1", rev: "2", sizes: { full: { w: 600, h: 600 } } }
  }
};

const OFF_CHICO: ProductoOff = {
  code: "4000000000001",
  product_name: "Azúcar",
  images: { "1": { sizes: { full: { w: 800, h: 800 } } }, front_en: { imgid: "1", rev: "1", sizes: { full: { w: 400, h: 400 } } } }
};

describe("Open Food Facts: elegir la foto", () => {
  it("carpeta de imágenes según el código", () => {
    expect(carpetaOff("3017620422003")).toBe("301/762/042/2003");
    expect(carpetaOff("7801234567890")).toBe("780/123/456/7890");
    expect(carpetaOff("12345678")).toBe("12345678");
  });

  it("prefiere el recorte frontal en español si cumple el ancho mínimo, con atribución CC BY-SA", () => {
    const e = elegirImagen(OFF_GRANDE);
    expect("candidato" in e && e.candidato).toMatchObject({
      imagenUrl: "https://images.openfoodfacts.org/images/products/780/123/456/7890/front_es.7.full.jpg",
      ancho: 1500,
      alto: 1800,
      autor: "contribuidor-off",
      licencia: "CC BY-SA 3.0",
      paginaOff: "https://world.openfoodfacts.org/product/7801234567890"
    });
    if ("candidato" in e) expect(e.candidato.atribucion).toContain("contribuidor-off / Open Food Facts");
  });

  it("si el recorte es chico usa la foto original", () => {
    const e = elegirImagen(OFF_ORIGINAL);
    expect("candidato" in e && e.candidato.imagenUrl).toBe("https://images.openfoodfacts.org/images/products/12345678/1.jpg");
  });

  it("sin foto de 1200 px o más no hay candidato", () => {
    expect(elegirImagen(OFF_CHICO)).toEqual({ motivo: "foto frontal de 800 px de ancho, menos que el mínimo de 1200" });
    expect(elegirImagen({ code: "1", images: {} })).toEqual({ motivo: "OFF no tiene foto frontal" });
  });

  it("limitador de tasa: espera entre llamadas", async () => {
    let t = 0;
    const esperas: number[] = [];
    const l = new Limitador(7000, () => t, async (ms) => {
      esperas.push(ms);
      t += ms;
    });
    await l.turno();
    t += 1000;
    await l.turno();
    await l.turno();
    expect(esperas).toEqual([6000, 7000]);
  });

  it("User-Agent genérico y solo descarga de images.openfoodfacts.org", async () => {
    const agentes: string[] = [];
    const off = new ClienteOff({
      fetch: (async (_url: string, init?: RequestInit) => {
        agentes.push(String((init?.headers as Record<string, string>)["User-Agent"]));
        return new Response(JSON.stringify({ status: 0 }), { status: 200 });
      }) as typeof fetch,
      dormir: async () => {}
    });
    expect(await off.porCodigo("1")).toBeNull();
    expect(agentes).toEqual(["Cotizapp-FotosProductos/1.0 (proyecto academico)"]);
    await expect(off.descargar("https://evil.example/x.jpg")).rejects.toThrow(/fuera de images.openfoodfacts.org/);
  });
});

describe("atribución de cada fila de revision.csv", () => {
  const CC = "https://creativecommons.org/licenses/by-sa/3.0/deed.es";

  it("fila de Open Food Facts: fuente y CC BY-SA aunque no venga la columna fuente", () => {
    const off = { off_codigo: "7801234567890", licencia: "", autor: "contribuidor-off", pagina_off: "https://world.openfoodfacts.org/product/7801234567890" };
    expect(atribucionDeFila(off)).toEqual({
      fuente: "Open Food Facts", autor: "contribuidor-off", licencia: "CC BY-SA 3.0", licenciaUrl: CC,
      urlFuente: "https://world.openfoodfacts.org/product/7801234567890"
    });
    // Sin off_codigo también se reconoce por la página.
    expect(atribucionDeFila({ pagina_off: "https://world.openfoodfacts.org/product/1", licencia: "CC BY-SA 3.0" })).toMatchObject({ fuente: "Open Food Facts", licenciaUrl: CC });
  });

  it("fila de demo (Jumbo.cl, Unsplash): su fuente y su licencia, sin enlace a CC BY-SA", () => {
    expect(atribucionDeFila({ fuente: "Jumbo.cl", licencia: "Imagen referencial, solo demo", autor: "Jumbo.cl", pagina_off: "https://www.jumbo.cl/x/p" })).toEqual({
      fuente: "Jumbo.cl", autor: "Jumbo.cl", licencia: "Imagen referencial, solo demo", licenciaUrl: null, urlFuente: "https://www.jumbo.cl/x/p"
    });
    expect(atribucionDeFila({ fuente: "Unsplash", licencia: "Licencia Unsplash", autor: "John Vid", pagina_off: "https://unsplash.com/photos/a" })).toMatchObject({
      fuente: "Unsplash", licencia: "Licencia Unsplash", licenciaUrl: null
    });
  });

  it("fila que no es de OFF sin fuente o sin licencia: error, nunca se atribuye a OFF", () => {
    expect(atribucionDeFila({ licencia: "Licencia Unsplash", pagina_off: "https://unsplash.com/photos/a" })).toEqual({ error: expect.stringContaining("sin fuente") });
    expect(atribucionDeFila({ fuente: "Jumbo.cl", pagina_off: "https://www.jumbo.cl/x/p" })).toEqual({ error: "sin licencia" });
  });

  it("revision.csv trae la columna opcional fuente", () => {
    expect(COLUMNAS_REVISION).toContain("fuente");
  });
});

describe("CSV", () => {
  it("ida y vuelta con comas, comillas y saltos de línea", () => {
    const filas = [{ a: "hola, mundo", b: 'dice "si"', c: "dos\nlíneas" }, { a: "", b: 3, c: null }];
    const leido = leerCsv(escribirCsv(["a", "b", "c"], filas));
    expect(leido).toEqual([{ a: "hola, mundo", b: 'dice "si"', c: "dos\nlíneas" }, { a: "", b: "3", c: "" }]);
  });
});

// ---------------------------------------------------------------- de punta a punta

interface Llamada {
  metodo: string;
  url: string;
  cuerpo?: unknown;
}

function falsos() {
  const llamadas: Llamada[] = [];
  const productos = [
    { id: 1, sku: "ACE-1", ean: "7801234567890", nombre: "Aceite maravilla 1 L", marca: "Marca A", imagenes: [] as unknown[] },
    { id: 2, sku: "ARR-1", ean: "7809999999999", nombre: "Arroz grado 1", marca: null, imagenes: [] as unknown[] },
    { id: 3, sku: "AZU-1", ean: null, nombre: "Azúcar", marca: null, imagenes: [] as unknown[] },
    { id: 4, sku: "SAL-1", ean: null, nombre: "Sal con foto", marca: null, imagenes: [{ url: "x" }] }
  ];
  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
  const f = (async (entrada: string | URL, init?: RequestInit) => {
    const url = String(entrada);
    const metodo = init?.method ?? "GET";
    const cuerpo = typeof init?.body === "string" ? JSON.parse(init.body) : init?.body;
    llamadas.push({ metodo, url, cuerpo });
    const u = new URL(url);
    if (u.host === "api.test") {
      if (u.pathname === "/auth/admin/login") return json({ mfaRequerido: true, enrolar: false, desafio: "desafio-123" });
      if (u.pathname === "/auth/admin/mfa") return json({ token: "jwt-de-prueba" });
      if (u.pathname === "/productos") {
        return json({ items: productos.map((p) => ({ id: p.id, nImagenes: p.imagenes.length, estado: "publicado" })), totalPaginas: 1 });
      }
      const m = u.pathname.match(/^\/productos\/(\d+)(\/imagenes(\/archivo)?)?$/);
      if (m) {
        const p = productos.find((x) => x.id === Number(m[1]))!;
        if (m[3]) return json({ url: `http://api.test/uploads/productos/${p.id}/uuid.jpg`, ancho: 1500, alto: 1800, clave: "k" }, 201);
        if (m[2]) {
          // Lo que manda --aplicar tiene que pasar la validacion real del dominio.
          reemplazarImagenesSchema.parse(cuerpo);
          p.imagenes = (cuerpo as { imagenes: unknown[] }).imagenes;
          return json({ ok: true });
        }
        return json(p);
      }
    }
    if (u.host === "world.openfoodfacts.org") {
      if (u.pathname === "/api/v2/product/7801234567890.json") return json({ status: 1, product: OFF_GRANDE });
      if (u.pathname.startsWith("/api/v2/product/")) return json({ status: 0 }, 404);
      if (u.pathname === "/cgi/search.pl") {
        const q = u.searchParams.get("search_terms");
        return json({ products: q === "Arroz grado 1" ? [OFF_CHICO, OFF_ORIGINAL] : [] });
      }
    }
    if (u.host === "images.openfoodfacts.org") return new Response(new Uint8Array(JPG), { status: 200 });
    return json({ error: "no esperado" }, 500);
  }) as typeof fetch;
  return { fetch: f, llamadas, productos };
}

describe("script fotos:off de punta a punta (fetch simulado)", () => {
  let dir: string;
  let lineas: string[];
  let reloj: number;
  let esperas: number[];
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "fotos-off-"));
    lineas = [];
    reloj = 0;
    esperas = [];
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const deps = (fetch: typeof globalThis.fetch) => ({
    fetch,
    env: { COTIZAPP_API_URL: "http://api.test", COTIZAPP_EMAIL: "admin@test.cl", COTIZAPP_CLAVE: "clave", COTIZAPP_CODIGO_MFA: "123456" },
    log: (l: string) => lineas.push(l),
    cwd: dir,
    ahora: () => reloj,
    dormir: async (ms: number) => {
      esperas.push(ms);
      reloj += ms;
    }
  });

  it("--prueba (default) consulta OFF pero no descarga, no escribe ni sube nada", async () => {
    const { fetch, llamadas } = falsos();
    await ejecutar([], deps(fetch));
    expect(readdirSync(dir)).toEqual([]);
    expect(llamadas.some((l) => l.url.includes("images.openfoodfacts.org"))).toBe(false);
    expect(llamadas.some((l) => l.metodo !== "GET" && !l.url.includes("/auth/"))).toBe(false);
    expect(llamadas.find((l) => l.url.endsWith("/auth/admin/mfa"))?.cuerpo).toEqual({ desafio: "desafio-123", codigo: "123456" });
    expect(lineas.join("\n")).toMatch(/3 producto\(s\) sin foto/);
    // Búsquedas por nombre espaciadas 7 s (límite de OFF: 10 por minuto).
    expect(esperas.filter((ms) => ms > 1000)).toEqual([7000]);
  });

  it("--descargar baja las fotos y escribe el CSV de revisión; --aplicar sube solo las aprobadas", async () => {
    const { fetch, llamadas, productos } = falsos();
    await ejecutar(["--descargar"], deps(fetch));
    const revision = path.join(dir, "fotos-off-revision", "revision.csv");
    const filas = leerCsv(readFileSync(revision, "utf8"));
    expect(filas.map((f) => [f.producto_id, f.busqueda, f.archivo])).toEqual([
      ["1", "codigo", "1-aceite-maravilla-1-l.jpg"],
      ["2", "nombre", "2-arroz-grado-1.jpg"],
      ["3", "", ""]
    ]);
    expect(filas[0]).toMatchObject({ fuente: "Open Food Facts", licencia: "CC BY-SA 3.0", autor: "contribuidor-off", aprobada: "" });
    expect(filas[2]!.motivo).toContain("sin resultados por nombre");
    expect(readFileSync(path.join(dir, "fotos-off-revision", "1-aceite-maravilla-1-l.jpg"))).toEqual(JPG);
    expect(llamadas.some((l) => l.metodo === "POST" && l.url.includes("/imagenes"))).toBe(false);

    // Una persona aprueba solo la primera.
    filas[0]!.aprobada = "si";
    writeFileSync(revision, escribirCsv(Object.keys(filas[0]!), filas));
    llamadas.length = 0;
    await ejecutar(["--aplicar"], deps(fetch));

    const subidas = llamadas.filter((l) => l.metodo === "POST" && l.url.endsWith("/imagenes/archivo"));
    expect(subidas.map((l) => l.url)).toEqual(["http://api.test/productos/1/imagenes/archivo"]);
    expect(subidas[0]!.cuerpo).toBeInstanceOf(FormData);
    expect(llamadas.find((l) => l.metodo === "PUT")?.cuerpo).toEqual({
      imagenes: [
        {
          url: "http://api.test/uploads/productos/1/uuid.jpg",
          textoAlt: "Aceite maravilla 1 L",
          esPrincipal: true,
          orden: 0,
          ancho: 1500,
          alto: 1800,
          atribucion: {
            fuente: "Open Food Facts",
            autor: "contribuidor-off",
            licencia: "CC BY-SA 3.0",
            licenciaUrl: "https://creativecommons.org/licenses/by-sa/3.0/deed.es",
            urlFuente: "https://world.openfoodfacts.org/product/7801234567890"
          }
        }
      ]
    });
    expect(productos[1]!.imagenes).toEqual([]);
    const aplicadas = leerCsv(readFileSync(path.join(dir, "fotos-off-revision", "aplicadas.csv"), "utf8"));
    expect(aplicadas).toHaveLength(1);
    expect(aplicadas[0]!.atribucion).toContain("CC BY-SA 3.0");

    // Volver a aplicar no pisa la foto que ya tiene.
    llamadas.length = 0;
    await ejecutar(["--aplicar"], deps(fetch));
    expect(llamadas.some((l) => l.url.endsWith("/imagenes/archivo"))).toBe(false);
    expect(lineas.at(-2)).toMatch(/ya tiene foto/);
  });

  it("--aplicar con filas de demo: cada foto con su fuente y su licencia, sin CC BY-SA", async () => {
    const { fetch, llamadas } = falsos();
    const carpeta = path.join(dir, "fotos-off-revision");
    mkdirSync(carpeta);
    writeFileSync(path.join(carpeta, "2-ARR-1.jpg"), JPG);
    writeFileSync(path.join(carpeta, "3-AZU-1.jpg"), JPG);
    writeFileSync(path.join(carpeta, "1-ACE-1.jpg"), JPG);
    const fila = (o: Record<string, string>) => ({ busqueda: "manual", ancho: "1200", alto: "1200", aprobada: "si", ...o });
    const filas = [
      fila({ producto_id: "2", sku: "ARR-1", archivo: "2-ARR-1.jpg", fuente: "Jumbo.cl", licencia: "Imagen referencial, solo demo", autor: "Jumbo.cl", pagina_off: "https://www.jumbo.cl/arroz/p" }),
      fila({ producto_id: "3", sku: "AZU-1", archivo: "3-AZU-1.jpg", fuente: "Unsplash", licencia: "Licencia Unsplash", autor: "John Vid", pagina_off: "https://unsplash.com/photos/azucar" }),
      // Sin fuente y no es de OFF: no se sube.
      fila({ producto_id: "1", sku: "ACE-1", archivo: "1-ACE-1.jpg", fuente: "", licencia: "Licencia Unsplash", autor: "X", pagina_off: "https://unsplash.com/photos/aceite" })
    ];
    writeFileSync(path.join(carpeta, "revision.csv"), escribirCsv(COLUMNAS_REVISION, filas));
    await ejecutar(["--aplicar"], deps(fetch));

    const atribuciones = llamadas
      .filter((l) => l.metodo === "PUT")
      .map((l) => [l.url, (l.cuerpo as { imagenes: { atribucion: unknown }[] }).imagenes[0]!.atribucion]);
    expect(atribuciones).toEqual([
      ["http://api.test/productos/2/imagenes", { fuente: "Jumbo.cl", autor: "Jumbo.cl", licencia: "Imagen referencial, solo demo", licenciaUrl: null, urlFuente: "https://www.jumbo.cl/arroz/p" }],
      ["http://api.test/productos/3/imagenes", { fuente: "Unsplash", autor: "John Vid", licencia: "Licencia Unsplash", licenciaUrl: null, urlFuente: "https://unsplash.com/photos/azucar" }]
    ]);
    expect(lineas.join("\n")).toMatch(/#1: sin fuente/);
    const aplicadas = leerCsv(readFileSync(path.join(carpeta, "aplicadas.csv"), "utf8"));
    expect(aplicadas.map((a) => [a.producto_id, a.fuente, a.licencia])).toEqual([["2", "Jumbo.cl", "Imagen referencial, solo demo"], ["3", "Unsplash", "Licencia Unsplash"]]);
  });

  it("no pisa un revision.csv existente", async () => {
    const { fetch } = falsos();
    await ejecutar(["--descargar", "--limite", "1"], deps(fetch));
    await expect(ejecutar(["--descargar"], deps(fetch))).rejects.toThrow(/ya existe/);
    expect(existsSync(path.join(dir, "fotos-off-revision", "revision.csv"))).toBe(true);
  });

  it("opciones inválidas y credenciales faltantes", async () => {
    const { fetch } = falsos();
    await expect(ejecutar(["--prueba", "--aplicar"], deps(fetch))).rejects.toThrow(/solo uno/);
    await expect(ejecutar(["--limite", "0"], deps(fetch))).rejects.toThrow(/--limite/);
    await expect(new ApiCotizapp("http://api.test", fetch).ingresar({})).rejects.toThrow(/COTIZAPP_TOKEN/);
  });
});
