import {
  codigoBanco,
  ETIQUETA_TIPO_CUENTA,
  type CorridaLiquidacion,
  type FilaNominaBanco,
  type FilaNominaPago,
  type NominaPago
} from "@cotizapp/domain";

// Nomina de pago de una corrida de liquidaciones (2026-12-12): las filas que
// se cargan en el banco ("pagos masivos a terceros"), con el formato generico
// de docs/desarrollo/NOMINA-DE-PAGO.md. Funciones puras; el archivo lo
// escribe el GeneradorNominaPago (Excel, en apps/backend/src/lib/nomina-pago.ts).

export const LARGO_GLOSA = 40;
export const LARGO_NOMBRE = 60;

const sinTildes = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\x20-\x7E]/g, "");

/** "76.123.456-k" -> "76123456-K". */
export function rutParaBanco(rut: string): string {
  const limpio = rut.replace(/[^0-9kK]/g, "").toUpperCase();
  if (limpio.length < 2) return limpio;
  return `${limpio.slice(0, -1)}-${limpio.slice(-1)}`;
}

/** "2026-11-09" -> "09-11". */
const diaMes = (ymd: string) => `${ymd.slice(8, 10)}-${ymd.slice(5, 7)}`;

/** "COTIZAPP LIQ 1049 09-11 AL 15-11" (anticipada: "COTIZAPP ANTICIPO 1050 ..."), max 40. */
export function glosaLiquidacion(f: Pick<FilaNominaPago, "liquidacionId" | "periodoDesde" | "periodoHasta" | "tipo">): string {
  const prefijo = f.tipo === "anticipada" ? "COTIZAPP ANTICIPO" : "COTIZAPP LIQ";
  return `${prefijo} ${f.liquidacionId} ${diaMes(f.periodoDesde)} AL ${diaMes(f.periodoHasta)}`.slice(0, LARGO_GLOSA);
}

/** Que dato bancario falta para poder depositar (vacio = completo). */
export function datosBancariosFaltantes(f: FilaNominaPago): string[] {
  const faltan: string[] = [];
  if (!f.banco?.trim()) faltan.push("banco");
  else if (!codigoBanco(f.banco)) faltan.push("banco reconocido");
  if (!f.tipoCuenta) faltan.push("tipo de cuenta");
  if (!f.numeroCuenta?.replace(/\D/g, "")) faltan.push("número de cuenta");
  return faltan;
}

export function armarNominaPago(corrida: CorridaLiquidacion, filas: FilaNominaPago[], generadaEn: Date = new Date()): NominaPago {
  const pagables: FilaNominaBanco[] = [];
  const sinDatos: NominaPago["sinDatos"] = [];
  const montoCero: FilaNominaPago[] = [];
  for (const f of filas) {
    if (f.montoNeto <= 0) {
      montoCero.push(f);
      continue;
    }
    const faltan = datosBancariosFaltantes(f);
    if (faltan.length) {
      sinDatos.push({ fila: f, faltan });
      continue;
    }
    pagables.push({
      numero: pagables.length + 1,
      rutBeneficiario: rutParaBanco(f.rut),
      nombreBeneficiario: sinTildes(f.razonSocial).toUpperCase().slice(0, LARGO_NOMBRE),
      codigoBanco: codigoBanco(f.banco) as string,
      banco: f.banco as string,
      tipoCuenta: ETIQUETA_TIPO_CUENTA[f.tipoCuenta!],
      numeroCuenta: (f.numeroCuenta ?? "").replace(/\D/g, ""),
      monto: f.montoNeto,
      glosa: glosaLiquidacion(f),
      emailAviso: f.emailContacto ?? "",
      liquidacionId: f.liquidacionId
    });
  }
  return { corrida, pagables, sinDatos, montoCero, totalPagable: pagables.reduce((a, p) => a + p.monto, 0), generadaEn };
}

/** "nomina-pago-12-semanal-2026-11-09.xlsx" */
export function nombreArchivoNomina(corrida: Pick<CorridaLiquidacion, "id" | "tipo" | "periodoDesde">, extension: string): string {
  return `nomina-pago-${corrida.id}-${corrida.tipo}-${corrida.periodoDesde}.${extension}`;
}
