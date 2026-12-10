import ExcelJS from "exceljs";
import {
  COLUMNAS_IMPORTACION_OFERTAS,
  ErrorAplicacion,
  MAX_FILAS_IMPORTACION_OFERTAS,
  claveDeEncabezadoOferta,
  type PlanillaOfertas
} from "@cotizapp/application";
import type { ClaveColumnaOferta } from "@cotizapp/domain";
import { abrirLibro, aEscalar } from "./planilla-productos.js";

// Planilla Excel de ofertas del proveedor (KAN-227). Como en la de productos,
// aqui vive todo lo que sabe de .xlsx; el caso de uso ve filas ya traducidas.

export const HOJA_OFERTAS = "Ofertas";
export { MIME_XLSX } from "./planilla-productos.js";

const CODIGOS: ClaveColumnaOferta[] = ["sku", "ean"];

/** Plantilla: la hoja Ofertas con encabezados y una fila de ejemplo, y la hoja Instrucciones. */
export async function generarPlantillaOfertas(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Cotizapp";

  const hoja = wb.addWorksheet(HOJA_OFERTAS, { views: [{ state: "frozen", ySplit: 1 }] });
  hoja.columns = COLUMNAS_IMPORTACION_OFERTAS.map((c) => ({
    header: c.encabezado,
    key: c.clave,
    width: Math.max(14, c.encabezado.length + 6),
    // SKU y EAN como texto: Excel no debe perder ceros a la izquierda ni pasar el EAN a notacion cientifica.
    style: CODIGOS.includes(c.clave) ? { numFmt: "@" } : {}
  }));
  hoja.getRow(1).font = { bold: true };
  hoja.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EEF7" } };
  hoja.addRow(Object.fromEntries(COLUMNAS_IMPORTACION_OFERTAS.map((c) => [c.clave, c.ejemplo])));

  const colEstado = COLUMNAS_IMPORTACION_OFERTAS.findIndex((c) => c.clave === "estado") + 1;
  for (let r = 2; r <= MAX_FILAS_IMPORTACION_OFERTAS + 1; r++) {
    hoja.getCell(r, colEstado).dataValidation = { type: "list", allowBlank: true, formulae: ['"publicada,pausada"'] };
  }

  const ayuda = wb.addWorksheet("Instrucciones");
  ayuda.columns = [
    { header: "Columna", width: 22 },
    { header: "Obligatoria", width: 16 },
    { header: "Ejemplo", width: 18 },
    { header: "Detalle", width: 100 }
  ];
  ayuda.getRow(1).font = { bold: true };
  for (const c of COLUMNAS_IMPORTACION_OFERTAS) ayuda.addRow([c.encabezado, c.obligatoria, c.ejemplo, c.ayuda]);
  ayuda.addRow([]);
  for (const linea of [
    "Cada fila es un producto del catalogo de Cotizapp, identificado por su sku o su ean. Borra la fila de ejemplo antes de subir.",
    "Si ya tienes una oferta para ese producto, se ACTUALIZA; si no, se CREA (con despacho o retiro y plazo de 24 horas, que puedes cambiar despues).",
    "precio_caja es el precio de UNA caja; minimo_cajas y cajas_disponibles van en cajas.",
    "Antes de guardar, la pantalla muestra una simulacion fila a fila con lo que se creara, actualizara o rechazara.",
    `Maximo ${MAX_FILAS_IMPORTACION_OFERTAS} filas por carga. Los encabezados se reconocen aunque cambien tildes o mayusculas.`
  ]) {
    ayuda.addRow([linea]);
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function leerPlanillaOfertas(contenido: Buffer): Promise<PlanillaOfertas> {
  const wb = await abrirLibro(contenido);
  const hoja = wb.getWorksheet(HOJA_OFERTAS) ?? wb.worksheets[0];
  if (!hoja) throw new ErrorAplicacion(400, "ARCHIVO_INVALIDO", "La planilla no tiene hojas");

  const columnas = new Map<number, ClaveColumnaOferta>();
  hoja.getRow(1).eachCell((celda, n) => {
    const e = aEscalar(celda.value);
    const clave = typeof e === "string" ? claveDeEncabezadoOferta(e.replace(/\*/g, "")) : null;
    if (clave && ![...columnas.values()].includes(clave)) columnas.set(n, clave);
  });
  const claves = [...columnas.values()];
  if (!claves.some((c) => CODIGOS.includes(c))) {
    throw new ErrorAplicacion(
      400,
      "PLANTILLA_INVALIDA",
      `No se encontro la columna sku ni la columna ean en la primera fila de la hoja "${hoja.name}". Descarga la plantilla y usa sus encabezados`
    );
  }

  const filas: PlanillaOfertas["filas"] = [];
  hoja.eachRow({ includeEmpty: false }, (row, numero) => {
    if (numero === 1) return;
    const valores: PlanillaOfertas["filas"][number]["valores"] = {};
    for (const [n, clave] of columnas) {
      const v = aEscalar(row.getCell(n).value);
      if (v !== undefined && v !== null && !(typeof v === "string" && v.trim() === "")) valores[clave] = v;
    }
    if (Object.keys(valores).length > 0) filas.push({ fila: numero, valores });
  });
  return { columnas: claves, filas };
}
