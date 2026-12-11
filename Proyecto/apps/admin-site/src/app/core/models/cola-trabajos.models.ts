// Contrato de /cola-trabajos (KAN-237). Fechas en ISO (UTC).

export type EstadoTrabajoFallido = "pendiente" | "reencolado" | "resuelto" | "descartado";

export interface ConteoCola {
  cola: string;
  esperando: number;
  enProceso: number;
  /** Esperando su proximo reintento (backoff). */
  reintentando: number;
  completados: number;
  fallidos: number;
}

export interface EstadoColaTrabajos {
  /** "redis" con REDIS_URL; "memoria" sin ella (los correos salen directo). */
  modo: "redis" | "memoria";
  conectada: boolean;
  colas: ConteoCola[];
  /** politica: maxmemory-policy de Redis; BullMQ necesita "noeviction". */
  memoria?: { usadaBytes: number; maximaBytes: number | null; politica?: string | null } | null;
  error?: string | null;
  fallidos: Partial<Record<EstadoTrabajoFallido, number>>;
  /** KAN-237: entregas de webhooks en su tabla (la fuente de verdad), por estado. */
  entregasWebhook?: Partial<Record<"pendiente" | "enviando" | "entregada" | "fallida", number>>;
}

export interface TrabajoFallido {
  id: number;
  cola: string;
  nombre: string;
  datos: { correo?: { para?: string; asunto?: string } } & Record<string, unknown>;
  error: string;
  intentos: number;
  reintentosManuales: number;
  estado: EstadoTrabajoFallido;
  creadoEn: string;
  ultimoFalloEn: string;
  actualizadoEn: string;
  usuarioId: number | null;
  usuarioNombre: string | null;
}

export interface TrabajosFallidosRespuesta {
  items: TrabajoFallido[];
  total: number;
  pagina: number;
  tamano: number;
  totalPaginas: number;
}
