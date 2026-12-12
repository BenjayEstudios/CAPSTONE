import ExcelJS from "exceljs";
import { ETIQUETA_TIPO_CUENTA, type GeneradorNominaPago, type NominaPago } from "@cotizapp/domain";
import { textoPeriodo } from "@cotizapp/application";

// Adaptador de GeneradorNominaPago (2026-12-12): el Excel de la nomina de
// pago de una corrida de liquidaciones. Formato generico de "pagos masivos a
// terceros" de los bancos chilenos, documentado en
// docs/desarrollo/NOMINA-DE-PAGO.md:
// - hoja "Nomina": encabezado en la fila 1 y una fila por proveedor, sin
//   celdas combinadas ni totales (lo que el banco importa);
// - hoja "Resumen": corrida, periodo, totales y avisos;
// - hoja "Sin datos bancarios" (solo si hay): liquidaciones que no se pueden
//   depositar hasta que el proveedor complete su banco y cuenta.
// Las filas las arma application (armarNominaPago); aca solo se escriben.

export const COLUMNAS_NOMINA = [
  { header: "N°", key: "numero", width: 6 },
  { header: "RUT beneficiario", key: "rutBeneficiario", width: 16 },
  { header: "Nombre beneficiario", key: "nombreBeneficiario", width: 42 },
  { header: "Código banco", key: "codigoBanco", width: 13 },
  { header: "Banco", key: "banco", width: 22 },
  { header: "Tipo de cuenta", key: "tipoCuenta", width: 18 },
  { header: "N° de cuenta", key: "numeroCuenta", width: 18 },
  { header: "Monto", key: "monto", width: 14 },
  { header: "Glosa", key: "glosa", width: 42 },
  { header: "Email aviso", key: "emailAviso", width: 30 },
  { header: "ID liquidación", key: "liquidacionId", width: 15 }
] as const;

const FORMATO_CLP = '"$"#,##0';

function encabezado(hoja: ExcelJS.Worksheet) {
  const fila = hoja.getRow(1);
  fila.font = { bold: true, color: { argb: "FFFFFFFF" } };
  fila.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B3C5D" } };
  hoja.views = [{ state: "frozen", ySplit: 1 }];
}

export async function generarExcelNomina(n: NominaPago): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Cotizapp";
  wb.created = n.generadaEn;

  const nomina = wb.addWorksheet("Nomina");
  nomina.columns = COLUMNAS_NOMINA.map((c) => ({ ...c }));
  // Texto, no numero: los RUT, codigos y cuentas conservan sus ceros a la izquierda.
  for (const k of ["rutBeneficiario", "codigoBanco", "numeroCuenta"] as const) nomina.getColumn(k).numFmt = "@";
  nomina.getColumn("monto").numFmt = FORMATO_CLP;
  for (const f of n.pagables) nomina.addRow({ ...f });
  encabezado(nomina);

  const resumen = wb.addWorksheet("Resumen");
  resumen.columns = [
    { header: "Dato", key: "dato", width: 34 },
    { header: "Valor", key: "valor", width: 60 }
  ];
  const c = n.corrida;
  const filas: Array<[string, string | number]> = [
    ["Corrida", c.id],
    ["Tipo", c.tipo === "anticipada" ? "Depósito anticipado" : "Liquidación semanal"],
    ["Periodo", textoPeriodo(c.periodoDesde, c.periodoHasta)],
    ["Generada el", n.generadaEn.toISOString()],
    ["Liquidaciones de la corrida", c.cantidad],
    ["Filas en la nómina", n.pagables.length],
    ["Total a depositar (nómina)", n.totalPagable],
    ["Liquidaciones sin datos bancarios", n.sinDatos.length],
    ["Monto sin datos bancarios", n.sinDatos.reduce((a, x) => a + x.fila.montoNeto, 0)],
    ["Liquidaciones en $0 (no se depositan)", n.montoCero.length]
  ];
  for (const [dato, valor] of filas) resumen.addRow({ dato, valor });
  for (const r of [8, 10]) resumen.getRow(r).getCell(2).numFmt = FORMATO_CLP;
  encabezado(resumen);

  if (n.sinDatos.length) {
    const sin = wb.addWorksheet("Sin datos bancarios");
    sin.columns = [
      { header: "ID liquidación", key: "liquidacionId", width: 15 },
      { header: "RUT", key: "rut", width: 16 },
      { header: "Razón social", key: "razonSocial", width: 42 },
      { header: "Monto", key: "montoNeto", width: 14 },
      { header: "Banco", key: "banco", width: 22 },
      { header: "Tipo de cuenta", key: "tipoCuenta", width: 18 },
      { header: "N° de cuenta", key: "numeroCuenta", width: 18 },
      { header: "Falta", key: "faltan", width: 40 }
    ];
    sin.getColumn("montoNeto").numFmt = FORMATO_CLP;
    for (const { fila, faltan } of n.sinDatos) {
      sin.addRow({
        liquidacionId: fila.liquidacionId,
        rut: fila.rut,
        razonSocial: fila.razonSocial,
        montoNeto: fila.montoNeto,
        banco: fila.banco ?? "",
        tipoCuenta: fila.tipoCuenta ? ETIQUETA_TIPO_CUENTA[fila.tipoCuenta] : "",
        numeroCuenta: fila.numeroCuenta ?? "",
        faltan: faltan.join(", ")
      });
    }
    encabezado(sin);
  }

  return new Uint8Array(await wb.xlsx.writeBuffer());
}

export const generadorNominaExcel: GeneradorNominaPago = {
  generar: generarExcelNomina,
  extension: "xlsx",
  mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
};
