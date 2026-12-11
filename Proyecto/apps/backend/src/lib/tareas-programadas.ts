import {
  actualizarVigenciaDocumentos,
  generarLiquidaciones,
  HUERFANA_TRAS_MS,
  procesarEntregasWebhook,
  type EjecutoresTareas
} from "@cotizapp/application";
import type { ColaTrabajos, EmisorWebhook } from "@cotizapp/domain";
import {
  asegurarParticiones,
  DrizzleLiquidacionRepository,
  DrizzleProveedorRepository,
  type createDbClient,
  type DbClient
} from "@cotizapp/infrastructure";
import { depsAvisoVenta } from "./integracion.js";

// Los jobs del backend como funciones invocables (KAN-235). Los usan el
// planificador y "Ejecutar ahora" (server/app.ts) y los scripts job:*
// (jobs/correr-tarea.ts): una sola implementacion por job, sin duplicar la
// logica, que sigue en sus casos de uso de @cotizapp/application.

type Pool = ReturnType<typeof createDbClient>["pool"];

export interface DepsEjecutores {
  db: DbClient;
  pool: Pool;
  emisorWebhook: EmisorWebhook;
  /** KAN-237: con una cola con Redis, job:webhooks solo barre las huerfanas y agenda sus siguientes intentos en la cola. */
  colaTrabajos?: ColaTrabajos;
  log?: (mensaje: string, error?: unknown) => void;
}

/** Meses hacia adelante que deja creados el job de particiones (igual que `pnpm db:particiones`). */
export const MESES_PARTICIONES = 3;

const lista = (errores: Array<{ mensaje: string }>, max = 3) =>
  errores
    .slice(0, max)
    .map((e) => e.mensaje)
    .join("; ") + (errores.length > max ? ` (+${errores.length - max})` : "");

export function crearEjecutoresTareas(deps: DepsEjecutores): EjecutoresTareas {
  const log = deps.log ?? (() => {});
  return {
    // args = [desde, hasta] (YYYY-MM-DD) solo desde el script; sin args, la semana anterior.
    liquidaciones: async (args = []) => {
      const [desde, hasta] = args;
      const r = await generarLiquidaciones({ liquidacionRepository: new DrizzleLiquidacionRepository(deps.db) })({ desde, hasta }, null);
      const detalle = { ...r, liquidaciones: r.liquidaciones.map((l) => l.id) };
      return {
        ok: r.errores.length === 0,
        resumen: `Periodo ${r.periodoDesde} al ${r.periodoHasta}: ${r.creadas} liquidaciones creadas, neto $${r.montoNeto.toLocaleString("es-CL")}`,
        error: r.errores.length ? `${r.errores.length} proveedores con error: ${lista(r.errores)}` : null,
        detalle
      };
    },
    "vigencia-documentos": async () => {
      const r = await actualizarVigenciaDocumentos({ proveedorRepository: new DrizzleProveedorRepository(deps.db), log })();
      return {
        ok: r.errores.length === 0,
        resumen: `${r.revisados} documentos revisados, ${r.actualizados} actualizados (al día ${r.aAlDia}, por vencer ${r.aPorVencer}, vencidos ${r.aVencido})`,
        error: r.errores.length ? `${r.errores.length} documentos con error: ${lista(r.errores)}` : null,
        detalle: r
      };
    },
    // Sin Redis: todas las pendientes vencidas (como siempre). Con Redis las
    // despacha la cola y esto es el barrido de respaldo: solo las huerfanas.
    webhooks: async () => {
      const conCola = deps.colaTrabajos?.modo === "redis";
      const r = await procesarEntregasWebhook({ ...depsAvisoVenta(deps.db, deps.emisorWebhook, deps.colaTrabajos), log })(
        conCola ? { soloHuerfanasMs: HUERFANA_TRAS_MS } : {}
      );
      return {
        ok: r.errores === 0,
        resumen: `${r.procesadas} entregas ${conCola ? "huérfanas " : ""}procesadas: ${r.entregadas} entregadas, ${r.reprogramadas} reprogramadas, ${r.fallidas} fallidas`,
        error: r.errores ? `${r.errores} entregas no se pudieron procesar (error de base)` : null,
        detalle: r
      };
    },
    particiones: async () => {
      const conexion = await deps.pool.getConnection();
      try {
        const r = await asegurarParticiones(conexion, MESES_PARTICIONES);
        return {
          ok: true,
          resumen: r.creadas.length ? `Creadas ${r.creadas.join(", ")} (cubre hasta ${r.hasta})` : `Ya había particiones hasta ${r.hasta}`,
          detalle: r
        };
      } finally {
        conexion.release();
      }
    }
  };
}
