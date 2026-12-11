import {
  LIMITES_LISTA_IA,
  type ArchivoListaPrecios,
  type ExtraccionListaPrecios,
  type ExtractorListaPrecios,
  type FilaListaExtraida
} from "@cotizapp/domain";

// Extractor falso y determinista (KAN-236): para los tests y para mostrar la
// carga con IA sin clave de API (IA_EXTRACTOR=falso, nunca en produccion).
// - Texto o CSV: lo lee de verdad, sin IA. Una fila por linea, columnas
//   separadas por "|", ";", tabulador o coma. Si la primera linea trae
//   encabezados (producto, marca, formato, precio, unidades, stock, sku, ean)
//   se usan; si no, el orden es: producto, marca, formato, precio, unidades,
//   stock, y los codigos se reconocen por su forma.
// - Imagen o PDF: no los puede leer, asi que devuelve siempre la misma lista
//   de ejemplo de Los Andes (FILAS_LISTA_EJEMPLO).

export const MODELO_FALSO = "falso";

type Campo = "nombre" | "marca" | "formato" | "precioCaja" | "unidadesPorCaja" | "cajasDisponibles" | "sku" | "ean";

const ENCABEZADOS: Record<string, Campo> = {
  producto: "nombre",
  nombre: "nombre",
  descripcion: "nombre",
  marca: "marca",
  formato: "formato",
  presentacion: "formato",
  precio: "precioCaja",
  "precio caja": "precioCaja",
  "precio por caja": "precioCaja",
  unidades: "unidadesPorCaja",
  "unidades por caja": "unidadesPorCaja",
  "unid caja": "unidadesPorCaja",
  "un caja": "unidadesPorCaja",
  stock: "cajasDisponibles",
  cajas: "cajasDisponibles",
  "cajas disponibles": "cajasDisponibles",
  sku: "sku",
  codigo: "sku",
  ean: "ean",
  "codigo de barras": "ean"
};
const ORDEN_SIN_ENCABEZADO: Campo[] = ["nombre", "marca", "formato", "precioCaja", "unidadesPorCaja", "cajasDisponibles"];

const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** "$12.990" / "12990" / "12.990,00" -> 12990. null si no es un monto. */
function monto(s: string): number | null {
  const t = s.replace(/[$\s]/g, "").replace(/,00$/, "");
  if (!/^\d{1,3}(\.\d{3})+$|^\d+$/.test(t)) return null;
  return Number(t.replace(/\./g, ""));
}

/** "x12", "12 un", "caja x 12" -> 12. */
function entero(s: string): number | null {
  const m = s.match(/(\d+)/);
  return m ? Number(m[1]) : null;
}

/** El separador que mas lineas usan ("|", ";" o tabulador); si ninguno, la coma. */
function separador(lineas: string[]): string {
  const cuenta = (c: string) => lineas.filter((l) => l.includes(c)).length;
  const [mejor] = ["|", ";", "\t"].sort((a, b) => cuenta(b) - cuenta(a));
  return mejor && cuenta(mejor) > 0 ? mejor : ",";
}

function filaVacia(nombre: string): FilaListaExtraida {
  return { nombre, marca: null, formato: null, precioCaja: 0, unidadesPorCaja: null, cajasDisponibles: null, sku: null, ean: null, confianza: "alta", nota: null };
}

export function leerListaTexto(texto: string): FilaListaExtraida[] {
  const lineas = texto.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== "" && !/^[-=|+\s]+$/.test(l));
  if (lineas.length === 0) return [];
  const sep = separador(lineas);
  const celdas = (l: string) => l.split(sep).map((c) => c.trim());
  // Titulos y notas sin el separador no son filas.
  const tabla = lineas.filter((l) => l.includes(sep));

  const iEncabezado = tabla.findIndex((l) => celdas(l).filter((c) => ENCABEZADOS[normalizar(c)]).length >= 2);
  const columnas: Array<Campo | undefined> = iEncabezado >= 0 ? celdas(tabla[iEncabezado]!).map((c) => ENCABEZADOS[normalizar(c)]) : ORDEN_SIN_ENCABEZADO;
  const datos = iEncabezado >= 0 ? tabla.slice(iEncabezado + 1) : tabla;

  const filas: FilaListaExtraida[] = [];
  for (const l of datos) {
    const valores = celdas(l);
    const f = filaVacia("");
    let precio: number | null = null;
    valores.forEach((v, i) => {
      if (v === "" || v === "-") return;
      // Los codigos se reconocen por su forma en cualquier columna.
      if (/^\d{8,14}$/.test(v)) return void (f.ean = v);
      if (/^[A-Za-z]{2,5}-\d{3,6}$/.test(v)) return void (f.sku = v.toUpperCase());
      const campo = columnas[i];
      if (campo === "precioCaja") precio = monto(v);
      else if (campo === "unidadesPorCaja") f.unidadesPorCaja = entero(v);
      else if (campo === "cajasDisponibles") f.cajasDisponibles = entero(v);
      else if (campo === "nombre" || campo === "marca" || campo === "formato") f[campo] = v;
    });
    if (!f.nombre || precio === null) continue; // como la IA: sin nombre o sin precio no es una fila
    f.precioCaja = precio;
    if (!f.marca && !f.formato) f.confianza = "media";
    filas.push(f);
  }
  return filas.slice(0, LIMITES_LISTA_IA.maxFilas);
}

/**
 * Lo que "lee" el extractor falso de cualquier foto o PDF: la misma lista de
 * docs/desarrollo/IA-LISTA-DE-PRECIOS.md, con productos que existen en QA
 * (seed + datos-qa). Para Los Andes: 3 actualizan, 2 crean y 1 no esta en el catalogo.
 */
export const FILAS_LISTA_EJEMPLO: FilaListaExtraida[] = [
  { ...filaVacia("Aceite vegetal maravilla"), marca: "Belmont", formato: "Bidon 5 L", precioCaja: 48960, unidadesPorCaja: 4, cajasDisponibles: 35 },
  { ...filaVacia("Leche entera"), marca: "Colun", formato: "Caja 1 L", precioCaja: 12960, unidadesPorCaja: 12, cajasDisponibles: 60 },
  { ...filaVacia("Spaghetti N 5"), marca: "Carozzi", formato: "Paquete 5 kg", precioCaja: 33960, unidadesPorCaja: 4, cajasDisponibles: 70, ean: "7800041000082" },
  { ...filaVacia("Crema para batir 35% MG"), marca: "Soprole", formato: "Caja 1 L", precioCaja: 63480, unidadesPorCaja: 12, cajasDisponibles: 20 },
  {
    ...filaVacia("Queso mozzarella en barra"), marca: "Soprole", formato: "Barra 1 kg", precioCaja: 52740, unidadesPorCaja: 6, cajasDisponibles: 15,
    confianza: "media", nota: "Precio por unidad convertido a caja (6 x $8.790)"
  },
  { ...filaVacia("Salsa de soya"), marca: "Kikkoman", formato: "Bidon 1,9 L", precioCaja: 39900, unidadesPorCaja: 6 }
];

export class ExtractorListaPreciosFalso implements ExtractorListaPrecios {
  /** Cuantas veces se llamo (tests). */
  llamadas = 0;

  async extraer(archivo: ArchivoListaPrecios): Promise<ExtraccionListaPrecios> {
    this.llamadas += 1;
    const filas = archivo.tipo === "text/plain" ? leerListaTexto(archivo.texto) : FILAS_LISTA_EJEMPLO.map((f) => ({ ...f }));
    return { filas, modelo: MODELO_FALSO };
  }
}
