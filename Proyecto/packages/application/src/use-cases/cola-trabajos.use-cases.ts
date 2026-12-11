import {
  listarTrabajosFallidosQuerySchema,
  TRABAJOS_POR_COLA,
  type ColaTrabajos,
  type CorreoSaliente,
  type EstadoCola,
  type EstadoTrabajoFallido,
  type NombreCola,
  type ProcesadorTrabajos,
  type ServicioCorreo,
  type TrabajoEnCola,
  type TrabajoFallido,
  type TrabajoFallidoRepository,
  type WebhookProveedorRepository
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import { validar } from "../validacion.js";

// Cola de trabajos con reintentos (KAN-237).
//
// - crearProcesadorTrabajos: lo que hace la cola con cada trabajo. Ejecuta el
//   manejador de su cola y nombre; si agota los intentos, lo deja en
//   trabajo_fallido (o, si era un reintento manual, devuelve esa fila a
//   "pendiente" con el error nuevo en vez de duplicarla).
// - correoEnCola: ServicioCorreo que encola el correo en vez de enviarlo. Si
//   la cola no lo acepta (Redis caido), lo envia directo, como antes.
// - Casos de uso del admin: estado, listado, reintentar y descartar.
//
// Las reglas viven aca; la cola concreta (BullMQ o en memoria) la elige el
// backend segun REDIS_URL.

export type ManejadorTrabajo = (datos: Record<string, unknown>) => Promise<void>;
/** Clave `cola:nombre` -> manejador. */
export type ManejadoresTrabajos = Record<string, ManejadorTrabajo>;

export const claveTrabajo = (cola: NombreCola, nombre: string) => `${cola}:${nombre}`;

export const MAX_ERROR_TRABAJO = 1000;
/** Un trabajo "reencolado" hace mas de esto se da por perdido (ej. se vacio Redis) y se puede reintentar de nuevo. */
export const REENCOLADO_ABANDONADO_MS = 60 * 60_000;

const truncar = (s: string) => (s.length <= MAX_ERROR_TRABAJO ? s : `${s.slice(0, MAX_ERROR_TRABAJO - 1)}…`);
const mensajeError = (e: unknown) => (e instanceof Error ? e.message : String(e));

export interface DepsProcesador {
  manejadores: ManejadoresTrabajos;
  trabajoFallidoRepository: TrabajoFallidoRepository;
  ahora?: () => Date;
  log?: (mensaje: string, error?: unknown) => void;
}

export function crearProcesadorTrabajos(deps: DepsProcesador): ProcesadorTrabajos {
  const ahora = () => deps.ahora?.() ?? new Date();
  return {
    async ejecutar(t: TrabajoEnCola) {
      const manejador = deps.manejadores[claveTrabajo(t.cola, t.nombre)];
      if (!manejador) throw new Error(`Trabajo desconocido: ${claveTrabajo(t.cola, t.nombre)}`);
      await manejador(t.datos);
    },
    async alAgotar(t, error, intentos) {
      deps.log?.(`El trabajo ${claveTrabajo(t.cola, t.nombre)} agoto sus ${intentos} intentos`, error);
      try {
        if (t.trabajoFallidoId) {
          await deps.trabajoFallidoRepository.fallarOtraVez(t.trabajoFallidoId, truncar(error), intentos, ahora());
        } else {
          await deps.trabajoFallidoRepository.registrar({ cola: t.cola, nombre: t.nombre, datos: t.datos, error: truncar(error), intentos }, ahora());
        }
      } catch (err) {
        // Sin base no hay donde dejarlo: queda al menos en el log (y en Redis, entre los fallidos que se conservan).
        deps.log?.(`No se pudo registrar el trabajo fallido ${claveTrabajo(t.cola, t.nombre)}`, err);
      }
    },
    async alCompletar(t) {
      if (!t.trabajoFallidoId) return;
      try {
        await deps.trabajoFallidoRepository.cambiarEstado(t.trabajoFallidoId, ["reencolado"], { estado: "resuelto", ahora: ahora() });
      } catch (err) {
        deps.log?.(`No se pudo marcar como resuelto el trabajo fallido ${t.trabajoFallidoId}`, err);
      }
    }
  };
}

// ---------------------------------------------------------------------------
// Correo por la cola

export const COLA_CORREOS: NombreCola = "correos";
export const TRABAJO_ENVIAR_CORREO = "enviar";

/**
 * ServicioCorreo que encola cada correo (cola "correos", trabajo "enviar") y
 * vuelve sin esperar el envio. Va el correo con su `plantilla`: el texto final
 * se arma al enviarlo, con la plantilla vigente. Si encolar falla, se envia
 * directo con `respaldo` (el comportamiento sin cola).
 */
export function correoEnCola(deps: { colaTrabajos: ColaTrabajos; respaldo: ServicioCorreo; log?: (mensaje: string, error?: unknown) => void }): ServicioCorreo {
  return {
    async enviar(correo: CorreoSaliente): Promise<void> {
      try {
        await deps.colaTrabajos.encolar({ cola: COLA_CORREOS, nombre: TRABAJO_ENVIAR_CORREO, datos: { correo } });
      } catch (err) {
        deps.log?.("No se pudo encolar el correo; se envia directo", err);
        await deps.respaldo.enviar(correo);
      }
    }
  };
}

function esCorreo(v: unknown): v is CorreoSaliente {
  const c = v as Partial<CorreoSaliente> | null;
  return !!c && typeof c.para === "string" && typeof c.asunto === "string" && typeof c.texto === "string";
}

/** Manejador del trabajo correos:enviar: envia por el ServicioCorreo real (plantillas, MAIL_REDIRIGIR_A, SMTP). Lanza si falla. */
export function manejadorEnviarCorreo(servicioCorreo: ServicioCorreo): ManejadorTrabajo {
  return async (datos) => {
    if (!esCorreo(datos.correo)) throw new Error("Datos del correo invalidos: faltan para, asunto o texto");
    await servicioCorreo.enviar(datos.correo);
  };
}

// ---------------------------------------------------------------------------
// Casos de uso del admin (permiso gestionar_tareas)

export interface DepsColaAdmin {
  colaTrabajos: ColaTrabajos;
  trabajoFallidoRepository: TrabajoFallidoRepository;
  ahora?: () => Date;
}

export interface EstadoColaVista extends EstadoCola {
  fallidos: Partial<Record<EstadoTrabajoFallido, number>>;
  /** Entregas de webhooks en proveedor_webhook_entrega (la fuente de verdad de los webhooks), por estado. */
  entregasWebhook?: Partial<Record<"pendiente" | "enviando" | "entregada" | "fallida", number>>;
}

export function estadoColaTrabajos(deps: DepsColaAdmin & { webhookRepository?: Pick<WebhookProveedorRepository, "contarPorEstado"> }) {
  return async (): Promise<EstadoColaVista> => {
    const [estado, fallidos, entregasWebhook] = await Promise.all([
      deps.colaTrabajos.estado(),
      deps.trabajoFallidoRepository.contarPorEstado(),
      deps.webhookRepository?.contarPorEstado()
    ]);
    return { ...estado, fallidos, ...(entregasWebhook ? { entregasWebhook } : {}) };
  };
}

export function listarTrabajosFallidos(deps: Pick<DepsColaAdmin, "trabajoFallidoRepository">) {
  return async (query: unknown) => {
    const q = validar(listarTrabajosFallidosQuerySchema, query ?? {});
    const r = await deps.trabajoFallidoRepository.listar(q);
    return { ...r, pagina: q.pagina, tamano: q.tamano, totalPaginas: Math.max(1, Math.ceil(r.total / q.tamano)) };
  };
}

async function exigir(deps: Pick<DepsColaAdmin, "trabajoFallidoRepository">, id: number): Promise<TrabajoFallido> {
  const t = Number.isInteger(id) && id > 0 ? await deps.trabajoFallidoRepository.buscarPorId(id) : null;
  if (!t) throw new ErrorAplicacion(404, "TRABAJO_FALLIDO_NO_ENCONTRADO", `No existe el trabajo fallido ${id}`);
  return t;
}

/**
 * Vuelve a encolar un trabajo fallido con sus datos exactos. Se puede desde
 * "pendiente" o "descartado", y desde "reencolado" solo si quedo abandonado
 * (mas de una hora sin resultado). Con Redis responde enseguida en
 * "reencolado" y el worker lo deja en "resuelto" o de vuelta en "pendiente";
 * sin Redis se envia en el momento (un intento) y ya vuelve con el resultado.
 */
export function reintentarTrabajoFallido(deps: DepsColaAdmin) {
  return async (id: number, usuarioId: number): Promise<TrabajoFallido> => {
    const t = await exigir(deps, id);
    if (!TRABAJOS_POR_COLA[t.cola]?.includes(t.nombre)) {
      throw new ErrorAplicacion(409, "TRABAJO_DESCONOCIDO", `El backend ya no sabe procesar ${claveTrabajo(t.cola, t.nombre)}`);
    }
    const ahora = deps.ahora?.() ?? new Date();
    const abandonado = t.estado === "reencolado" && ahora.getTime() - t.actualizadoEn.getTime() > REENCOLADO_ABANDONADO_MS;
    const desde: EstadoTrabajoFallido[] = abandonado ? ["reencolado"] : ["pendiente", "descartado"];
    const tomado = await deps.trabajoFallidoRepository.cambiarEstado(
      id,
      desde,
      { estado: "reencolado", usuarioId, sumarReintento: true, ahora },
      { usuarioId, entidad: "trabajo_fallido", entidadId: id, accion: "editar", datosAntes: { estado: t.estado }, datosDespues: { estado: "reencolado", accion: "reintentar" } }
    );
    if (!tomado) {
      throw new ErrorAplicacion(409, "TRABAJO_NO_REINTENTABLE", t.estado === "resuelto" ? "El trabajo ya se resolvió" : "El trabajo ya está en la cola");
    }
    try {
      await deps.colaTrabajos.encolar({ cola: t.cola, nombre: t.nombre, datos: t.datos, trabajoFallidoId: id });
    } catch (err) {
      await deps.trabajoFallidoRepository.cambiarEstado(id, ["reencolado"], { estado: t.estado, ahora });
      throw new ErrorAplicacion(503, "COLA_NO_DISPONIBLE", `No se pudo encolar el trabajo: ${mensajeError(err)}`);
    }
    return exigir(deps, id);
  };
}

export function descartarTrabajoFallido(deps: Pick<DepsColaAdmin, "trabajoFallidoRepository" | "ahora">) {
  return async (id: number, usuarioId: number): Promise<TrabajoFallido> => {
    const t = await exigir(deps, id);
    const ok = await deps.trabajoFallidoRepository.cambiarEstado(
      id,
      ["pendiente"],
      { estado: "descartado", usuarioId, ahora: deps.ahora?.() ?? new Date() },
      { usuarioId, entidad: "trabajo_fallido", entidadId: id, accion: "editar", datosAntes: { estado: t.estado }, datosDespues: { estado: "descartado" } }
    );
    if (!ok) throw new ErrorAplicacion(409, "TRABAJO_NO_DESCARTABLE", "Solo se descarta un trabajo pendiente");
    return exigir(deps, id);
  };
}
