import type { NombreCola } from "../entities/trabajo-fallido.entity.js";

// Puerto de la cola de trabajos con reintentos (KAN-237). Adaptadores en
// @cotizapp/infrastructure:
// - ColaTrabajosBullMQ: Redis + BullMQ, con reintentos y backoff exponencial;
//   se usa solo si REDIS_URL esta definido;
// - ColaTrabajosEnMemoria: en el mismo proceso. Sin REDIS_URL el backend la
//   usa con un solo intento y procesando al encolar (sincrona), solo para el
//   reintento manual desde el admin; en los tests simula los reintentos.
// Ni domain ni application conocen BullMQ ni Redis.

export interface TrabajoEnCola {
  cola: NombreCola;
  nombre: string;
  datos: Record<string, unknown>;
  /** Si es el reintento manual de una fila de trabajo_fallido, su id: al terminar se actualiza esa fila en vez de crear otra. */
  trabajoFallidoId?: number;
  /** Esperar esto antes de procesarlo (ms). */
  retrasoMs?: number;
  /** Id del trabajo en la cola: si ya existe uno con este id, no se agrega otro (idempotencia). */
  idUnico?: string;
}

/** Lo que la cola llama al procesar. Lo arma application (crearProcesadorTrabajos). */
export interface ProcesadorTrabajos {
  /** Hace el trabajo. Si lanza, la cola lo reintenta hasta agotar los intentos. */
  ejecutar(trabajo: TrabajoEnCola): Promise<void>;
  /** El trabajo agoto sus intentos. Nunca debe lanzar. */
  alAgotar(trabajo: TrabajoEnCola, error: string, intentos: number): Promise<void>;
  /** El trabajo termino bien. Nunca debe lanzar. */
  alCompletar(trabajo: TrabajoEnCola): Promise<void>;
}

export interface ConteoCola {
  cola: NombreCola;
  /** Esperando turno (incluye los que esperan su proximo reintento). */
  esperando: number;
  enProceso: number;
  /** Esperando el proximo reintento (backoff). */
  reintentando: number;
  completados: number;
  fallidos: number;
}

export type ModoCola = "redis" | "memoria";

export interface EstadoCola {
  modo: ModoCola;
  /** Con Redis: si responde. En memoria: siempre true. */
  conectada: boolean;
  /** Conteos por cola; vacio si Redis no responde. */
  colas: ConteoCola[];
  /** Solo con Redis: memoria usada y tope (maxmemory; null = sin tope). */
  memoria?: { usadaBytes: number; maximaBytes: number | null; politica?: string | null } | null;
  error?: string | null;
}

export interface ColaTrabajos {
  readonly modo: ModoCola;
  /** Agrega el trabajo a la cola. Lanza si la cola no lo acepta (ej. Redis caido): quien llama decide el respaldo. */
  encolar(trabajo: TrabajoEnCola): Promise<void>;
  /** Empieza a procesar con este procesador (los workers). Se llama una vez. */
  iniciar(procesador: ProcesadorTrabajos): void;
  estado(): Promise<EstadoCola>;
  /** Chequeo liviano para el health-check: con Redis, un PING con timeout; nunca lanza. */
  disponible(): Promise<boolean>;
  /** Detiene los workers y cierra las conexiones. */
  cerrar(): Promise<void>;
}
