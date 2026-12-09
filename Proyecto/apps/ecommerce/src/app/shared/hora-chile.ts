// Hora de Chile (America/Santiago, con horario de verano): el criterio del
// proyecto para fechas de negocio (KAN-218). El backend, la app y el panel
// web cortan los dias y los meses igual, asi las cifras coinciden.

const DIA = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" });

/** Dia calendario de Chile de un instante, como "AAAA-MM-DD". */
export function fechaChile(instante: Date): string {
  return DIA.format(instante);
}

/**
 * Medianoche UTC del dia de Chile de un instante: sirve para calcular con
 * getUTC* y mostrar con timeZone "UTC" sin que el dia cambie segun el huso
 * del navegador (a las 23:33 del 8 en Chile ya es el 9 en UTC).
 */
export function diaChile(instante: Date): Date {
  return new Date(`${fechaChile(instante)}T00:00:00Z`);
}
