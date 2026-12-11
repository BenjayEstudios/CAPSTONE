// Cola de trabajos con reintentos (KAN-237). Un trabajo es una unidad de
// trabajo diferido (hoy: enviar un correo) que se reintenta con backoff. Si
// agota sus intentos queda registrado en trabajo_fallido para reintentarlo a
// mano desde el admin. Las colas y los nombres de trabajo son fijos: solo se
// reintenta lo que el backend sabe procesar.

export const COLAS_TRABAJO = ["correos", "webhooks"] as const;
export type NombreCola = (typeof COLAS_TRABAJO)[number];

/** Trabajos conocidos, por cola. */
export const TRABAJOS_POR_COLA: Readonly<Record<NombreCola, readonly string[]>> = {
  correos: ["enviar"],
  // Despacho de una entrega de proveedor_webhook_entrega (outbox): la fila manda.
  webhooks: ["entregar"]
};

/**
 * - pendiente: agoto sus intentos y espera que alguien lo mire;
 * - reencolado: un admin lo reintento y volvio a la cola;
 * - resuelto: el reintento termino bien;
 * - descartado: un admin decidio no reintentarlo.
 * Si un reintento vuelve a agotar sus intentos, la fila vuelve a "pendiente"
 * (no se crea otra).
 */
export const ESTADOS_TRABAJO_FALLIDO = ["pendiente", "reencolado", "resuelto", "descartado"] as const;
export type EstadoTrabajoFallido = (typeof ESTADOS_TRABAJO_FALLIDO)[number];

export interface TrabajoFallido {
  id: number;
  cola: NombreCola;
  nombre: string;
  /** Los datos exactos del trabajo, para reintentarlo igual. */
  datos: Record<string, unknown>;
  error: string;
  /** Intentos hechos en la ultima pasada por la cola. */
  intentos: number;
  /** Veces que un admin lo reintento. */
  reintentosManuales: number;
  estado: EstadoTrabajoFallido;
  creadoEn: Date;
  ultimoFalloEn: Date;
  actualizadoEn: Date;
  /** Ultimo admin que lo reintento o descarto. */
  usuarioId: number | null;
  usuarioNombre: string | null;
}
