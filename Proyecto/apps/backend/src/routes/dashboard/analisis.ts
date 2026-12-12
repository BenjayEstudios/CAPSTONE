import type { RouteOptions } from "fastify";
import { analisisDescriptivo } from "@cotizapp/application";
import { DrizzleAnalisisRepository, DrizzleUsoListaIARepository } from "@cotizapp/infrastructure";
import { requireAuth, requirePermiso } from "../../plugins/auth.js";

// Solo lectura (BI descriptivo, 2026-12-12). GET /dashboard/analisis?periodo=7d|30d|90d|mes[&mes=AAAA-MM]:
// que paso en el periodo vs el anterior equivalente (ventas, categorias,
// productos, proveedores, compradores nuevos/recurrentes, busquedas sin
// resultado, conversion, comunas y uso de la lectura de listas con IA), cada
// bloque con su frase interpretativa. Trae montos: pide ver_todas_ordenes.
export const analisisDashboardRoute: RouteOptions = {
  method: "GET",
  url: "/dashboard/analisis",
  preHandler: [requireAuth, requirePermiso("ver_todas_ordenes")],
  handler: async (request) => {
    const db = request.server.db;
    return analisisDescriptivo({
      analisisRepository: new DrizzleAnalisisRepository(db),
      usoListaIARepository: new DrizzleUsoListaIARepository(db)
    })(request.query);
  }
};
