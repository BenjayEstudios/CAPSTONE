import { Queue, Worker, type Job, type JobsOptions } from "bullmq";
import { Redis } from "ioredis";
import { COLAS_TRABAJO, type ColaTrabajos, type ConteoCola, type EstadoCola, type NombreCola, type ProcesadorTrabajos, type TrabajoEnCola } from "@cotizapp/domain";

// Cola de trabajos con Redis + BullMQ (KAN-237). Mismo patron que el motor de
// cmv-reguard (apps/exam-engine/src/redis/client.ts y packages/integrations/
// src/bullmq): reintentos con backoff exponencial, retencion acotada en Redis
// (removeOnComplete/removeOnFail con count) porque los agotados quedan en
// MySQL (trabajo_fallido), concurrencia configurable y un error de conexion
// que nunca tumba el proceso: se registra y se refleja en el estado.
//
// Conexiones: una para las Queue y el PING (enableOfflineQueue: false, asi
// encolar falla al instante si Redis no esta y el correo se envia directo) y
// otra para los Worker (maxRetriesPerRequest: null, como exige BullMQ para
// sus comandos bloqueantes; se reconecta sola).

export interface OpcionesColaBullMQ {
  url: string;
  /** Prefijo de las claves en Redis. */
  prefijo?: string;
  /** Intentos por trabajo (el primero incluido). */
  intentos?: number;
  /** Espera base del backoff exponencial: base, 2x, 4x... */
  backoffMs?: number;
  /** Trabajos en paralelo por cola. */
  concurrencia?: number;
  /** Tope de espera al encolar; si Redis no contesta en este tiempo, encolar lanza. */
  timeoutEncolarMs?: number;
  log?: (mensaje: string, error?: unknown) => void;
}

/** Retencion en Redis: los agotados ya quedan en trabajo_fallido, aca solo lo reciente. */
export const RETENCION_COMPLETADOS = { count: 100, age: 24 * 3600 } as const;
export const RETENCION_FALLIDOS = { count: 200, age: 7 * 24 * 3600 } as const;

interface DatosJob {
  datos: Record<string, unknown>;
  trabajoFallidoId?: number;
}

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e));

function conTimeout<T>(promesa: Promise<T>, ms: number, que: string): Promise<T> {
  let id: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<never>((_, rechazar) => {
    id = setTimeout(() => rechazar(new Error(`${que}: Redis no respondió en ${ms} ms`)), ms);
  });
  return Promise.race([promesa, limite]).finally(() => clearTimeout(id));
}

/** Parsea `INFO memory` (used_memory y maxmemory). */
export function memoriaDeInfo(info: string): { usadaBytes: number; maximaBytes: number | null } | null {
  const valor = (k: string) => {
    const m = new RegExp(`^${k}:(\\d+)`, "m").exec(info);
    return m ? Number(m[1]) : null;
  };
  const usada = valor("used_memory");
  if (usada === null) return null;
  const maxima = valor("maxmemory");
  return { usadaBytes: usada, maximaBytes: maxima ? maxima : null };
}

export class ColaTrabajosBullMQ implements ColaTrabajos {
  readonly modo = "redis" as const;
  private readonly conexion: Redis;
  private conexionWorkers: Redis | null = null;
  private readonly colas = new Map<NombreCola, Queue>();
  private workers: Worker[] = [];
  private readonly opcionesJob: JobsOptions;
  private readonly prefijo: string;
  private readonly concurrencia: number;
  private readonly timeoutEncolarMs: number;
  private readonly log: (mensaje: string, error?: unknown) => void;
  private ultimoErrorLog = 0;
  private caida = false;

  constructor(private readonly opciones: OpcionesColaBullMQ) {
    this.log = opciones.log ?? (() => {});
    this.prefijo = opciones.prefijo ?? "cotizapp";
    this.concurrencia = Math.max(1, opciones.concurrencia ?? 2);
    this.timeoutEncolarMs = opciones.timeoutEncolarMs ?? 3000;
    this.opcionesJob = {
      attempts: Math.max(1, opciones.intentos ?? 5),
      backoff: { type: "exponential", delay: opciones.backoffMs ?? 10_000 },
      removeOnComplete: RETENCION_COMPLETADOS,
      removeOnFail: RETENCION_FALLIDOS
    };
    this.conexion = this.nuevaConexion("colas", { enableOfflineQueue: false });
    for (const cola of COLAS_TRABAJO) {
      const q = new Queue(cola, { connection: this.conexion, prefix: this.prefijo });
      q.on("error", (e) => this.errorConexion("cola", e));
      this.colas.set(cola, q);
    }
  }

  private nuevaConexion(nombre: string, extra: { enableOfflineQueue: boolean }): Redis {
    const r = new Redis(this.opciones.url, {
      maxRetriesPerRequest: null,
      enableOfflineQueue: extra.enableOfflineQueue,
      connectionName: `cotizapp-${nombre}`,
      keepAlive: 30_000,
      // Reintenta para siempre, cada vez mas espaciado (tope 10 s): si Redis vuelve, la cola vuelve sola.
      retryStrategy: (veces: number) => Math.min(veces * 500, 10_000)
    });
    // Sin este listener un error de conexion tumbaria el proceso (evento "error" sin oyente).
    r.on("error", (e) => this.errorConexion(nombre, e));
    r.on("ready", () => {
      if (this.caida) this.log(`Redis disponible de nuevo (${nombre})`);
      this.caida = false;
    });
    return r;
  }

  /** Registra los errores de conexion a lo mas una vez por minuto (ioredis reintenta seguido). */
  private errorConexion(origen: string, e: unknown) {
    this.caida = true;
    const ahora = Date.now();
    if (ahora - this.ultimoErrorLog < 60_000) return;
    this.ultimoErrorLog = ahora;
    this.log(`Redis no disponible (${origen}); los correos se envian directo mientras tanto`, e);
  }

  async encolar(trabajo: TrabajoEnCola): Promise<void> {
    const q = this.colas.get(trabajo.cola);
    if (!q) throw new Error(`Cola desconocida: ${trabajo.cola}`);
    // Sin conexion lista se falla al instante (quien llama tiene respaldo), sin esperar la reconexion.
    if (this.conexion.status !== "ready") throw new Error(`Redis no disponible (estado ${this.conexion.status})`);
    const datos: DatosJob = { datos: trabajo.datos, ...(trabajo.trabajoFallidoId ? { trabajoFallidoId: trabajo.trabajoFallidoId } : {}) };
    await conTimeout(q.add(trabajo.nombre, datos, this.opcionesJob), this.timeoutEncolarMs, "Encolar");
  }

  iniciar(procesador: ProcesadorTrabajos): void {
    if (this.workers.length) return;
    this.conexionWorkers = this.nuevaConexion("workers", { enableOfflineQueue: true });
    for (const cola of COLAS_TRABAJO) {
      const w = new Worker<DatosJob>(cola, (job) => this.procesar(cola, job, procesador), {
        connection: this.conexionWorkers,
        prefix: this.prefijo,
        concurrency: this.concurrencia
      });
      w.on("error", (e) => this.errorConexion("worker", e));
      this.workers.push(w);
    }
  }

  /**
   * Un intento. Si falla y era el ultimo, avisa al procesador (trabajo_fallido)
   * antes de devolver el error a BullMQ: asi queda registrado aunque Redis
   * descarte el job por la retencion.
   */
  private async procesar(cola: NombreCola, job: Job<DatosJob>, procesador: ProcesadorTrabajos): Promise<void> {
    const trabajo: TrabajoEnCola = {
      cola,
      nombre: job.name,
      datos: job.data?.datos ?? {},
      ...(job.data?.trabajoFallidoId ? { trabajoFallidoId: job.data.trabajoFallidoId } : {})
    };
    const intento = job.attemptsMade + 1;
    const maximo = job.opts.attempts ?? 1;
    try {
      await procesador.ejecutar(trabajo);
    } catch (err) {
      if (intento >= maximo) await procesador.alAgotar(trabajo, mensaje(err), intento);
      else this.log(`Trabajo ${cola}:${job.name} (${job.id}) fallo el intento ${intento} de ${maximo}; se reintenta`, err);
      throw err;
    }
    await procesador.alCompletar(trabajo);
  }

  async disponible(): Promise<boolean> {
    if (this.conexion.status !== "ready") return false;
    try {
      return (await conTimeout(this.conexion.ping(), 1000, "PING")) === "PONG";
    } catch {
      return false;
    }
  }

  async estado(): Promise<EstadoCola> {
    if (!(await this.disponible())) {
      return { modo: this.modo, conectada: false, colas: [], memoria: null, error: `Redis no responde (estado ${this.conexion.status})` };
    }
    try {
      const colas: ConteoCola[] = [];
      for (const [cola, q] of this.colas) {
        const c = await conTimeout(q.getJobCounts("waiting", "prioritized", "active", "delayed", "completed", "failed"), 2000, "Conteos");
        colas.push({
          cola,
          esperando: (c.waiting ?? 0) + (c.prioritized ?? 0),
          enProceso: c.active ?? 0,
          reintentando: c.delayed ?? 0,
          completados: c.completed ?? 0,
          fallidos: c.failed ?? 0
        });
      }
      const memoria = memoriaDeInfo(await conTimeout(this.conexion.info("memory"), 2000, "INFO"));
      return { modo: this.modo, conectada: true, colas, memoria, error: null };
    } catch (err) {
      return { modo: this.modo, conectada: false, colas: [], memoria: null, error: mensaje(err) };
    }
  }

  async cerrar(): Promise<void> {
    // Primero los workers (terminan lo que estan procesando), despues las colas y las conexiones.
    await Promise.allSettled(this.workers.map((w) => w.close()));
    await Promise.allSettled([...this.colas.values()].map((q) => q.close()));
    for (const r of [this.conexionWorkers, this.conexion]) {
      if (!r) continue;
      try {
        await r.quit();
      } catch {
        r.disconnect();
      }
    }
    this.workers = [];
  }
}
