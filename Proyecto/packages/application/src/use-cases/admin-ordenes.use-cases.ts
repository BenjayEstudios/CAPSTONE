import { HORAS_ATRASO_DESPACHO } from "./pendientes.use-case.js";
import {
  listarOrdenesAdminQuerySchema,
  listarReembolsosAdminQuerySchema,
  type AdminOrdenesRepository
} from "@cotizapp/domain";
import { validar } from "../validacion.js";
import { urlPdf } from "./documentos-tributarios.use-cases.js";

// Listados del panel de administracion (2026-12-12). Solo lectura: el detalle
// de la orden (GET /ordenes/:id) y la emision de reembolsos
// (POST /ordenes/:id/reembolsos) no cambian.

interface Deps {
  adminOrdenesRepository: AdminOrdenesRepository;
}

const DIA_MS = 86_400_000;

/** yyyy-mm-dd -> [desde, hastaExclusivo) en UTC, igual que el filtro de auditoria. */
export function rangoFechasAdmin(desde?: string, hasta?: string): { desde?: Date; hastaExclusivo?: Date } {
  return {
    desde: desde ? new Date(`${desde}T00:00:00.000Z`) : undefined,
    hastaExclusivo: hasta ? new Date(new Date(`${hasta}T00:00:00.000Z`).getTime() + DIA_MS) : undefined
  };
}

const paginas = (total: number, tamano: number) => Math.max(1, Math.ceil(total / tamano));

/** GET /admin/ordenes: ordenes de la plataforma con filtros, mas las comunas disponibles para filtrar. */
export function listarOrdenesAdmin(deps: Deps) {
  return async (input: unknown) => {
    const { desde, hasta, problema, ...f } = validar(listarOrdenesAdminQuerySchema, input);
    const conProblema = problema ? { horasAtraso: HORAS_ATRASO_DESPACHO, ahora: new Date() } : undefined;
    const [{ items, total }, comunas] = await Promise.all([
      deps.adminOrdenesRepository.listarOrdenes({ ...f, conProblema, ...rangoFechasAdmin(desde, hasta) }),
      deps.adminOrdenesRepository.comunasConOrdenes()
    ]);
    return { items, pagina: f.pagina, tamano: f.tamano, total, totalPaginas: paginas(total, f.tamano), comunas };
  };
}

/** GET /reembolsos: notas de credito emitidas (reembolsos) con su devolucion, filtrables. */
export function listarReembolsosAdmin(deps: Deps) {
  return async (input: unknown) => {
    const { desde, hasta, ...f } = validar(listarReembolsosAdminQuerySchema, input);
    const { items, total, resumen } = await deps.adminOrdenesRepository.listarReembolsos({ ...f, ...rangoFechasAdmin(desde, hasta) });
    return {
      items: items.map((i) => ({ ...i, pdfUrl: urlPdf(i.notaCreditoId) })),
      pagina: f.pagina,
      tamano: f.tamano,
      total,
      totalPaginas: paginas(total, f.tamano),
      resumen
    };
  };
}
