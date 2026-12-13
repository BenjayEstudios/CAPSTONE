// Tareas programadas del backend (KAN-235): los jobs que antes corrian solo
// con el cron del droplet, ahora configurables y monitoreables desde el admin.
// La clave es fija (una por job); el horario, la zona y si esta activa se
// editan. El candado (en_ejecucion + bloqueada_desde) evita que una tarea
// corra dos veces a la vez, aunque haya dos instancias o siga el cron.

export const CLAVES_TAREA = ["liquidaciones", "vigencia-documentos", "webhooks", "particiones"] as const;
export type ClaveTarea = (typeof CLAVES_TAREA)[number];

export const RESULTADOS_TAREA = ["ok", "error"] as const;
export type ResultadoTareaEstado = (typeof RESULTADOS_TAREA)[number];

export const ESTADOS_EJECUCION = ["en_curso", "ok", "error"] as const;
export type EstadoEjecucion = (typeof ESTADOS_EJECUCION)[number];

/** Quien lanzo la ejecucion: el planificador del backend, un admin ("Ejecutar ahora") o el cron del sistema (scripts job:*). */
export const ORIGENES_EJECUCION = ["planificador", "manual", "cron"] as const;
export type OrigenEjecucion = (typeof ORIGENES_EJECUCION)[number];

export const ZONA_HORARIA_POR_DEFECTO = "America/Santiago";

export interface TareaProgramada {
  id: number;
  clave: ClaveTarea;
  nombre: string;
  descripcion: string;
  expresionCron: string;
  zonaHoraria: string;
  activa: boolean;
  enEjecucion: boolean;
  bloqueadaDesde: Date | null;
  ultimaEjecucion: Date | null;
  ultimoResultado: ResultadoTareaEstado | null;
  ultimaDuracionMs: number | null;
  ultimoResumen: string | null;
  proximaEjecucion: Date | null;
  actualizadoEn: Date;
}

export interface EjecucionTarea {
  id: number;
  clave: ClaveTarea;
  nombreTarea: string;
  inicio: Date;
  fin: Date | null;
  duracionMs: number | null;
  estado: EstadoEjecucion;
  origen: OrigenEjecucion;
  resumen: string | null;
  error: string | null;
  usuarioId: number | null;
  usuarioNombre: string | null;
}

/** Lo que devuelve un job al terminar. ok=false es un fallo "esperado" (ej. un proveedor no se pudo liquidar). */
export interface ResultadoTarea {
  ok: boolean;
  resumen: string;
  error?: string | null;
  /** Resultado crudo del job (lo imprime el script job:* como JSON); no se guarda. */
  detalle?: unknown;
}

/** Definicion por defecto de cada tarea: la usan la migracion (mismos valores) y el seed. */
export const TAREAS_PREDETERMINADAS: ReadonlyArray<{
  clave: ClaveTarea;
  nombre: string;
  descripcion: string;
  expresionCron: string;
}> = [
  {
    clave: "webhooks",
    nombre: "Webhooks de aviso de venta",
    descripcion: "Envía a los proveedores los avisos de venta pendientes, con reintentos (KAN-228).",
    expresionCron: "* * * * *"
  },
  {
    clave: "liquidaciones",
    nombre: "Liquidaciones semanales",
    descripcion: "Genera las liquidaciones de la semana anterior (lunes a domingo), arma el Excel de nómina de pago para el banco y lo envía a LIQUIDACIONES_CORREO_BANCO. No duplica.",
    expresionCron: "0 6 * * 2"
  },
  {
    clave: "vigencia-documentos",
    nombre: "Vigencia de documentos",
    descripcion: "Recalcula si los documentos de los proveedores están al día, por vencer o vencidos (KAN-150).",
    expresionCron: "0 5 * * *"
  },
  {
    clave: "particiones",
    nombre: "Particiones de eventos",
    descripcion: "Crea las particiones mensuales de evento_analitico que falten (KAN-140). No borra datos.",
    expresionCron: "0 1 1 * *"
  }
];
