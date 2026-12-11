import { Cron } from "croner";
import type { EvaluadorCron } from "@cotizapp/domain";

// Adaptador del puerto EvaluadorCron con croner (KAN-235): libreria
// mantenida, sin dependencias, con zonas horarias IANA (cambios de horario
// de verano incluidos). Solo se usa para validar y calcular fechas: el
// planificador (application/planificador.ts) es propio y lee la base.
// Se aceptan solo expresiones de 5 campos (sin segundos), como el cron del sistema.

const CAMPOS = "minuto hora día-del-mes mes día-de-la-semana";

function crear(expresion: string, zonaHoraria: string): Cron {
  return new Cron(expresion, { timezone: zonaHoraria, paused: true });
}

export class EvaluadorCronCroner implements EvaluadorCron {
  validar(expresion: string, zonaHoraria: string): string | null {
    const e = expresion.trim();
    if (e.split(/\s+/).length !== 5) return `La expresión debe tener 5 campos: ${CAMPOS}`;
    if (!this.zonaValida(zonaHoraria)) return `Zona horaria desconocida: ${zonaHoraria}`;
    try {
      if (crear(e, zonaHoraria).nextRun() === null) return "La expresión nunca se cumple (ej. 31 de febrero)";
      return null;
    } catch (err) {
      const motivo = err instanceof Error ? err.message.replace(/^CronPattern:\s*/, "") : String(err);
      return `Expresión cron inválida (${CAMPOS}): ${motivo}`;
    }
  }

  zonaValida(zonaHoraria: string): boolean {
    try {
      new Intl.DateTimeFormat("es-CL", { timeZone: zonaHoraria });
      return true;
    } catch {
      return false;
    }
  }

  proximas(expresion: string, zonaHoraria: string, desde: Date, n: number): Date[] {
    return crear(expresion.trim(), zonaHoraria).nextRuns(n, desde);
  }
}
