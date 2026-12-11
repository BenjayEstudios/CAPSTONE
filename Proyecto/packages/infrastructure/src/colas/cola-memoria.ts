import { COLAS_TRABAJO, type ColaTrabajos, type ConteoCola, type EstadoCola, type ProcesadorTrabajos, type TrabajoEnCola } from "@cotizapp/domain";

export interface OpcionesColaMemoria {
  /** Intentos por trabajo antes de darlo por agotado. Por defecto 1 (sin reintentos). */
  intentos?: number;
  /**
   * true (por defecto): encolar procesa el trabajo en el momento y espera el
   * resultado (sincrona). false: queda pendiente hasta drenar() (tests).
   */
  procesarAlEncolar?: boolean;
}

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Cola de trabajos en el mismo proceso (KAN-237). Sin REDIS_URL el backend la
 * usa con un intento y procesando al encolar: solo la ocupa el reintento
 * manual desde el admin, que asi envia en el momento. En los tests, con
 * `intentos` y `procesarAlEncolar: false`, simula los reintentos de BullMQ
 * sin esperar el backoff. No sobrevive a un reinicio: no reemplaza a Redis.
 */
export class ColaTrabajosEnMemoria implements ColaTrabajos {
  readonly modo = "memoria" as const;
  private procesador: ProcesadorTrabajos | null = null;
  private readonly pendientes: TrabajoEnCola[] = [];
  private readonly intentos: number;
  private readonly procesarAlEncolar: boolean;
  private completados = 0;
  private fallidos = 0;
  /** Para los tests: cada intento hecho, en orden. */
  readonly historial: Array<{ trabajo: TrabajoEnCola; intento: number; error: string | null }> = [];

  constructor(opciones: OpcionesColaMemoria = {}) {
    this.intentos = Math.max(1, opciones.intentos ?? 1);
    this.procesarAlEncolar = opciones.procesarAlEncolar ?? true;
  }

  iniciar(procesador: ProcesadorTrabajos): void {
    this.procesador = procesador;
  }

  async encolar(trabajo: TrabajoEnCola): Promise<void> {
    this.pendientes.push(trabajo);
    if (this.procesarAlEncolar) await this.drenar();
  }

  /** Procesa todo lo pendiente, con todos sus intentos seguidos. Devuelve cuantos trabajos proceso. */
  async drenar(): Promise<number> {
    if (!this.procesador) return 0;
    let n = 0;
    while (this.pendientes.length) {
      const t = this.pendientes.shift() as TrabajoEnCola;
      n++;
      for (let intento = 1; intento <= this.intentos; intento++) {
        try {
          await this.procesador.ejecutar(t);
          this.historial.push({ trabajo: t, intento, error: null });
          this.completados++;
          await this.procesador.alCompletar(t);
          break;
        } catch (err) {
          this.historial.push({ trabajo: t, intento, error: mensaje(err) });
          if (intento === this.intentos) {
            this.fallidos++;
            await this.procesador.alAgotar(t, mensaje(err), intento);
          }
        }
      }
    }
    return n;
  }

  async estado(): Promise<EstadoCola> {
    const colas: ConteoCola[] = COLAS_TRABAJO.map((cola) => ({
      cola,
      esperando: this.pendientes.filter((t) => t.cola === cola).length,
      enProceso: 0,
      reintentando: 0,
      completados: this.completados,
      fallidos: this.fallidos
    }));
    return { modo: this.modo, conectada: true, colas };
  }

  async disponible(): Promise<boolean> {
    return true;
  }

  async cerrar(): Promise<void> {
    this.procesador = null;
  }
}
