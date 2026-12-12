import {
  actualizarVigenciaDocumentos,
  generarLiquidacionesConNomina,
  procesarEntregasWebhook,
  type DepsCorridas,
  type EjecutoresTareas
} from "@cotizapp/application";
import type { EmisorWebhook, ServicioCorreo } from "@cotizapp/domain";
import {
  asegurarParticiones,
  DrizzleLiquidacionRepository,
  DrizzleProveedorRepository,
  type createDbClient,
  type DbClient
} from "@cotizapp/infrastructure";
import { depsAvisoVenta } from "./integracion.js";
import { generadorNominaExcel } from "./nomina-pago.js";

// Los jobs del backend como funciones invocables (KAN-235). Los usan el
// planificador y "Ejecutar ahora" (server/app.ts) y los scripts job:*
// (jobs/correr-tarea.ts): una sola implementacion por job, sin duplicar la
// logica, que sigue en sus casos de uso de @cotizapp/application.

type Pool = ReturnType<typeof createDbClient>["pool"];

export interface DepsEjecutores {
  db: DbClient;
  pool: Pool;
  emisorWebhook: EmisorWebhook;
  log?: (mensaje: string, error?: unknown) => void;
  /** 2026-12-12: para enviar el Excel de nomina de cada corrida de liquidaciones. */
  servicioCorreo?: ServicioCorreo;
  /** LIQUIDACIONES_CORREO_BANCO (vacio = no se envia). */
  correoBanco?: readonly string[];
  /** ADMIN_SITE_URL, para el boton del correo de la nomina. */
  urlAdmin?: string;
}

/** Lo que necesitan las liquidaciones con nomina (tarea, "Generar" del admin y deposito anticipado). */
export function depsCorridas(deps: Pick<DepsEjecutores, "db" | "servicioCorreo" | "correoBanco" | "urlAdmin" | "log">): DepsCorridas {
  return {
    liquidacionRepository: new DrizzleLiquidacionRepository(deps.db),
    generadorNomina: generadorNominaExcel,
    servicioCorreo: deps.servicioCorreo,
    correoBanco: deps.correoBanco ?? [],
    urlAdmin: deps.urlAdmin,
    log: deps.log
  };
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
    // 2026-12-12: ademas registra la corrida, arma el Excel de nomina y lo
    // envia a LIQUIDACIONES_CORREO_BANCO (si falla el correo, las
    // liquidaciones igual quedan y el Excel se baja desde el admin).
    liquidaciones: async (args = []) => {
      const [desde, hasta] = args;
      const r = await generarLiquidacionesConNomina(depsCorridas({ ...deps, log }))({ desde, hasta }, null, "tarea");
      const detalle = { ...r, liquidaciones: r.liquidaciones.map((l) => l.id) };
      const nomina = r.corrida
        ? ` · nómina #${r.corrida.id}${r.correo?.enviado ? ` enviada a ${r.correo.para}` : r.correo?.error ? " (correo con error)" : " (sin correo configurado)"}`
        : "";
      const errores = [
        r.errores.length ? `${r.errores.length} proveedores con error: ${lista(r.errores)}` : null,
        r.errorCorrida ? `No se registró la corrida: ${r.errorCorrida}` : null
      ].filter(Boolean);
      return {
        ok: errores.length === 0,
        resumen: `Periodo ${r.periodoDesde} al ${r.periodoHasta}: ${r.creadas} liquidaciones creadas, neto $${r.montoNeto.toLocaleString("es-CL")}${nomina}`,
        error: errores.length ? errores.join(" · ") : null,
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
    webhooks: async () => {
      const r = await procesarEntregasWebhook({ ...depsAvisoVenta(deps.db, deps.emisorWebhook), log })();
      return {
        ok: r.errores === 0,
        resumen: `${r.procesadas} entregas procesadas: ${r.entregadas} entregadas, ${r.reprogramadas} reprogramadas, ${r.fallidas} fallidas`,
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
