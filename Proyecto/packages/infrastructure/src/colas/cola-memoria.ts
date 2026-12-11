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
  private readonly completados = new Map<string, number>();
  private readonly fallidos = new Map<string, number>();
  /** Para los tests: cada intento hecho, en orden. */
  readonly historial: Array<{ trabajo: TrabajoEnCola; intento: number; error: string | null }> = [];

  constructor(opciones: OpcionesColaMemoria = {}) {
    this.intentos = Math.max(1, opciones.intentos ?? 1);
    this.procesarAlEncolar = opciones.procesarAlEncolar ?? true;
  }

  iniciar(procesador: ProcesadorTrabajos): void {
    this.procesador = procesador;
  }

  /** Ids unicos ya vistos (como el jobId de BullMQ): el mismo id no se agrega dos veces. */
  private readonly idsVistos = new Set<string>();

  async encolar(trabajo: TrabajoEnCola): Promise<void> {
    if (trabajo.idUnico) {
      if (this.idsVistos.has(trabajo.idUnico)) return;
      this.idsVistos.add(trabajo.idUnico);
    }
    this.pendientes.push(trabajo);
    if (this.procesarAlEncolar) await this.drenar();
  }

  /** Lo que espera en la cola (tests: ver retrasos e ids). */
  enEspera(): readonly TrabajoEnCola[] {
    return this.pendientes;
  }

  /** Procesa todo lo pendiente, con todos sus intentos seguidos, sin esperar su retraso. Devuelve cuantos trabajos proceso. */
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
          this.completados.set(t.cola, (this.completados.get(t.cola) ?? 0) + 1);
          await this.procesador.alCompletar(t);
          break;
        } catch (err) {
          this.historial.push({ trabajo: t, intento, error: mensaje(err) });
          if (intento === this.intentos) {
            this.fallidos.set(t.cola, (this.fallidos.get(t.cola) ?? 0) + 1);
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
      completados: this.completados.get(cola) ?? 0,
      fallidos: this.fallidos.get(cola) ?? 0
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
