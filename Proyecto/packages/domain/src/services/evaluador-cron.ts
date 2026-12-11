// Puerto del evaluador de expresiones cron (KAN-235). Adaptador en
// @cotizapp/infrastructure (EvaluadorCronCroner, con la libreria croner).
// Expresiones de 5 campos: minuto hora dia-del-mes mes dia-de-la-semana.

export interface EvaluadorCron {
  /** null si la expresion es valida en esa zona; si no, el motivo en espanol. */
  validar(expresion: string, zonaHoraria: string): string | null;
  /** true si la zona horaria IANA existe (ej. America/Santiago, UTC). */
  zonaValida(zonaHoraria: string): boolean;
  /** Las proximas `n` ejecuciones estrictamente despues de `desde`. Lanza si la expresion es invalida. */
  proximas(expresion: string, zonaHoraria: string, desde: Date, n: number): Date[];
}
