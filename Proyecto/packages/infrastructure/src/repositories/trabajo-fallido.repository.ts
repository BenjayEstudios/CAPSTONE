import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import type {
  EstadoTrabajoFallido,
  NombreCola,
  NuevoTrabajoFallido,
  RegistroAuditoria,
  TrabajoFallido,
  TrabajoFallidoRepository
} from "@cotizapp/domain";
import type { DbClient } from "../db/client.js";
import { auditoriaLog } from "../db/schema/auditoria-log.schema.js";
import { trabajoFallido } from "../db/schema/trabajo-fallido.schema.js";
import { usuario } from "../db/schema/usuario.schema.js";

const afectadas = (r: unknown) => (r as [{ affectedRows?: number }])[0]?.affectedRows ?? 0;

const columnas = {
  id: trabajoFallido.id,
  cola: trabajoFallido.cola,
  nombre: trabajoFallido.nombre,
  datos: trabajoFallido.datos,
  error: trabajoFallido.error,
  intentos: trabajoFallido.intentos,
  reintentosManuales: trabajoFallido.reintentosManuales,
  estado: trabajoFallido.estado,
  creadoEn: trabajoFallido.creadoEn,
  ultimoFalloEn: trabajoFallido.ultimoFalloEn,
  actualizadoEn: trabajoFallido.actualizadoEn,
  usuarioId: trabajoFallido.usuarioId,
  usuarioNombre: usuario.nombre
};

type Fila = { [K in keyof typeof columnas]: unknown };

function toTrabajo(f: Fila): TrabajoFallido {
  // mysql2 devuelve las columnas JSON ya parseadas; por si llegan como texto, se parsean.
  const datos = typeof f.datos === "string" ? (JSON.parse(f.datos) as Record<string, unknown>) : ((f.datos ?? {}) as Record<string, unknown>);
  return {
    id: Number(f.id),
    cola: f.cola as NombreCola,
    nombre: f.nombre as string,
    datos,
    error: f.error as string,
    intentos: Number(f.intentos),
    reintentosManuales: Number(f.reintentosManuales),
    estado: f.estado as EstadoTrabajoFallido,
    creadoEn: f.creadoEn as Date,
    ultimoFalloEn: f.ultimoFalloEn as Date,
    actualizadoEn: f.actualizadoEn as Date,
    usuarioId: f.usuarioId === null ? null : Number(f.usuarioId),
    usuarioNombre: (f.usuarioNombre as string | null) ?? null
  };
}

// Implementacion Drizzle/MySQL del puerto TrabajoFallidoRepository (KAN-237).
export class DrizzleTrabajoFallidoRepository implements TrabajoFallidoRepository {
  constructor(private readonly db: DbClient) {}

  async registrar(t: NuevoTrabajoFallido, ahora: Date): Promise<number> {
    const r = await this.db.insert(trabajoFallido).values({
      cola: t.cola,
      nombre: t.nombre,
      datos: t.datos,
      error: t.error,
      intentos: t.intentos,
      ultimoFalloEn: ahora,
      creadoEn: ahora,
      actualizadoEn: ahora
    });
    return Number((r as unknown as [{ insertId: number }])[0].insertId);
  }

  async buscarPorId(id: number): Promise<TrabajoFallido | null> {
    const [f] = await this.db.select(columnas).from(trabajoFallido).leftJoin(usuario, eq(trabajoFallido.usuarioId, usuario.id)).where(eq(trabajoFallido.id, id)).limit(1);
    return f ? toTrabajo(f) : null;
  }

  async listar(f: { estado?: EstadoTrabajoFallido; cola?: NombreCola; pagina: number; tamano: number }): Promise<{ items: TrabajoFallido[]; total: number }> {
    const filtro = and(f.estado ? eq(trabajoFallido.estado, f.estado) : undefined, f.cola ? eq(trabajoFallido.cola, f.cola) : undefined);
    const filas = await this.db
      .select(columnas)
      .from(trabajoFallido)
      .leftJoin(usuario, eq(trabajoFallido.usuarioId, usuario.id))
      .where(filtro)
      .orderBy(desc(trabajoFallido.id))
      .limit(f.tamano)
      .offset((f.pagina - 1) * f.tamano);
    const [t] = await this.db.select({ n: count() }).from(trabajoFallido).where(filtro);
    return { items: filas.map(toTrabajo), total: Number(t?.n ?? 0) };
  }

  async contarPorEstado(): Promise<Partial<Record<EstadoTrabajoFallido, number>>> {
    const filas = await this.db.select({ estado: trabajoFallido.estado, n: count() }).from(trabajoFallido).groupBy(trabajoFallido.estado);
    return Object.fromEntries(filas.map((f) => [f.estado, Number(f.n)]));
  }

  async cambiarEstado(
    id: number,
    desde: EstadoTrabajoFallido[],
    cambio: { estado: EstadoTrabajoFallido; usuarioId?: number | null; sumarReintento?: boolean; ahora: Date },
    auditoria?: RegistroAuditoria
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const r = await tx
        .update(trabajoFallido)
        .set({
          estado: cambio.estado,
          actualizadoEn: cambio.ahora,
          ...(cambio.usuarioId !== undefined ? { usuarioId: cambio.usuarioId } : {}),
          ...(cambio.sumarReintento ? { reintentosManuales: sql`${trabajoFallido.reintentosManuales} + 1` } : {})
        })
        .where(and(eq(trabajoFallido.id, id), inArray(trabajoFallido.estado, desde)));
      if (afectadas(r) !== 1) return false;
      if (auditoria) await tx.insert(auditoriaLog).values(auditoria);
      return true;
    });
  }

  async fallarOtraVez(id: number, error: string, intentos: number, ahora: Date): Promise<void> {
    await this.db
      .update(trabajoFallido)
      .set({ estado: "pendiente", error, intentos, ultimoFalloEn: ahora, actualizadoEn: ahora })
      .where(eq(trabajoFallido.id, id));
  }
}
