import { and, count, desc, eq, isNull, lt, or, sql } from "drizzle-orm";
import type {
  CambiosTarea,
  ClaveTarea,
  EjecucionTarea,
  FinEjecucion,
  OrigenEjecucion,
  RegistroAuditoria,
  TareaProgramada,
  TareaProgramadaRepository
} from "@cotizapp/domain";
import type { DbClient } from "../db/client.js";
import { auditoriaLog } from "../db/schema/auditoria-log.schema.js";
import { tareaEjecucion } from "../db/schema/tarea-ejecucion.schema.js";
import { tareaProgramada } from "../db/schema/tarea-programada.schema.js";
import { usuario } from "../db/schema/usuario.schema.js";

type FilaTarea = typeof tareaProgramada.$inferSelect;

const afectadas = (r: unknown) => (r as [{ affectedRows?: number }])[0]?.affectedRows ?? 0;

function toTarea(f: FilaTarea): TareaProgramada {
  return {
    id: f.id,
    clave: f.clave as ClaveTarea,
    nombre: f.nombre,
    descripcion: f.descripcion,
    expresionCron: f.expresionCron,
    zonaHoraria: f.zonaHoraria,
    activa: f.activa === 1,
    enEjecucion: f.enEjecucion === 1,
    bloqueadaDesde: f.bloqueadaDesde,
    ultimaEjecucion: f.ultimaEjecucion,
    ultimoResultado: f.ultimoResultado,
    ultimaDuracionMs: f.ultimaDuracionMs,
    ultimoResumen: f.ultimoResumen,
    proximaEjecucion: f.proximaEjecucion,
    actualizadoEn: f.actualizadoEn
  };
}

const columnasEjecucion = {
  id: tareaEjecucion.id,
  clave: tareaProgramada.clave,
  nombreTarea: tareaProgramada.nombre,
  inicio: tareaEjecucion.inicio,
  fin: tareaEjecucion.fin,
  duracionMs: tareaEjecucion.duracionMs,
  estado: tareaEjecucion.estado,
  origen: tareaEjecucion.origen,
  resumen: tareaEjecucion.resumen,
  error: tareaEjecucion.error,
  usuarioId: tareaEjecucion.usuarioId,
  usuarioNombre: usuario.nombre
};

type FilaEjecucion = {
  [K in keyof typeof columnasEjecucion]: unknown;
};

function toEjecucion(f: FilaEjecucion): EjecucionTarea {
  return {
    id: Number(f.id),
    clave: f.clave as ClaveTarea,
    nombreTarea: f.nombreTarea as string,
    inicio: f.inicio as Date,
    fin: (f.fin as Date | null) ?? null,
    duracionMs: (f.duracionMs as number | null) ?? null,
    estado: f.estado as EjecucionTarea["estado"],
    origen: f.origen as OrigenEjecucion,
    resumen: (f.resumen as string | null) ?? null,
    error: (f.error as string | null) ?? null,
    usuarioId: f.usuarioId === null ? null : Number(f.usuarioId),
    usuarioNombre: (f.usuarioNombre as string | null) ?? null
  };
}

// Implementacion Drizzle/MySQL del puerto TareaProgramadaRepository (KAN-235).
export class DrizzleTareaProgramadaRepository implements TareaProgramadaRepository {
  constructor(private readonly db: DbClient) {}

  async listar(): Promise<TareaProgramada[]> {
    return (await this.db.select().from(tareaProgramada).orderBy(tareaProgramada.id)).map(toTarea);
  }

  async buscarPorClave(clave: ClaveTarea): Promise<TareaProgramada | null> {
    const [f] = await this.db.select().from(tareaProgramada).where(eq(tareaProgramada.clave, clave)).limit(1);
    return f ? toTarea(f) : null;
  }

  async actualizar(clave: ClaveTarea, cambios: CambiosTarea, auditoria: RegistroAuditoria): Promise<TareaProgramada> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(tareaProgramada)
        .set({
          ...(cambios.expresionCron !== undefined ? { expresionCron: cambios.expresionCron } : {}),
          ...(cambios.zonaHoraria !== undefined ? { zonaHoraria: cambios.zonaHoraria } : {}),
          ...(cambios.activa !== undefined ? { activa: cambios.activa ? 1 : 0 } : {}),
          proximaEjecucion: cambios.proximaEjecucion,
          actualizadoEn: new Date()
        })
        .where(eq(tareaProgramada.clave, clave));
      await tx.insert(auditoriaLog).values(auditoria);
    });
    return (await this.buscarPorClave(clave)) as TareaProgramada;
  }

  async fijarProxima(clave: ClaveTarea, proxima: Date | null): Promise<void> {
    await this.db.update(tareaProgramada).set({ proximaEjecucion: proxima }).where(eq(tareaProgramada.clave, clave));
  }

  async tomarCandado(
    clave: ClaveTarea,
    ahora: Date,
    venceAntesDe: Date,
    origen: OrigenEjecucion,
    usuarioId: number | null,
    auditoria?: (ejecucionId: number) => RegistroAuditoria
  ): Promise<number | null> {
    return this.db.transaction(async (tx) => {
      // UPDATE condicional: InnoDB bloquea la fila, asi que de dos intentos
      // simultaneos el segundo espera y re-evalua el WHERE con en_ejecucion = 1
      // (affectedRows = 0). Un candado vencido (proceso caido) se puede retomar.
      const r = await tx
        .update(tareaProgramada)
        .set({ enEjecucion: 1, bloqueadaDesde: ahora })
        .where(
          and(
            eq(tareaProgramada.clave, clave),
            or(eq(tareaProgramada.enEjecucion, 0), isNull(tareaProgramada.bloqueadaDesde), lt(tareaProgramada.bloqueadaDesde, venceAntesDe))
          )
        );
      if (afectadas(r) !== 1) return null;
      const [t] = await tx.select({ id: tareaProgramada.id }).from(tareaProgramada).where(eq(tareaProgramada.clave, clave)).limit(1);
      const ins = await tx.insert(tareaEjecucion).values({ tareaId: t!.id, inicio: ahora, estado: "en_curso", origen, usuarioId });
      const id = Number((ins as unknown as [{ insertId: number }])[0].insertId);
      if (auditoria) await tx.insert(auditoriaLog).values(auditoria(id));
      return id;
    });
  }

  async terminar(clave: ClaveTarea, fin: FinEjecucion): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [e] = await tx.select({ inicio: tareaEjecucion.inicio }).from(tareaEjecucion).where(eq(tareaEjecucion.id, fin.ejecucionId)).limit(1);
      const inicio = e?.inicio ?? fin.bloqueadaDesde;
      const duracionMs = Math.max(0, fin.fin.getTime() - inicio.getTime());
      await tx
        .update(tareaEjecucion)
        .set({ fin: fin.fin, estado: fin.estado, duracionMs, resumen: fin.resumen, error: fin.error })
        .where(eq(tareaEjecucion.id, fin.ejecucionId));
      // Solo se libera el candado propio: si vencio y lo tomo otro proceso, no se le quita.
      await tx
        .update(tareaProgramada)
        .set({
          enEjecucion: 0,
          bloqueadaDesde: null,
          ultimaEjecucion: inicio,
          ultimoResultado: fin.estado,
          ultimaDuracionMs: duracionMs,
          ultimoResumen: fin.estado === "ok" ? fin.resumen : fin.error,
          proximaEjecucion: fin.proximaEjecucion
        })
        .where(and(eq(tareaProgramada.clave, clave), eq(tareaProgramada.bloqueadaDesde, fin.bloqueadaDesde)));
    });
  }

  async ejecuciones(f: { clave?: ClaveTarea; estado?: "en_curso" | "ok" | "error"; pagina: number; tamano: number }): Promise<{ items: EjecucionTarea[]; total: number }> {
    const conds = [
      ...(f.clave ? [eq(tareaProgramada.clave, f.clave)] : []),
      ...(f.estado ? [eq(tareaEjecucion.estado, f.estado)] : [])
    ];
    const filtro = conds.length ? and(...conds) : undefined;
    const filas = await this.db
      .select(columnasEjecucion)
      .from(tareaEjecucion)
      .innerJoin(tareaProgramada, eq(tareaEjecucion.tareaId, tareaProgramada.id))
      .leftJoin(usuario, eq(tareaEjecucion.usuarioId, usuario.id))
      .where(filtro)
      .orderBy(desc(tareaEjecucion.id))
      .limit(f.tamano)
      .offset((f.pagina - 1) * f.tamano);
    const [t] = await this.db
      .select({ n: count() })
      .from(tareaEjecucion)
      .innerJoin(tareaProgramada, eq(tareaEjecucion.tareaId, tareaProgramada.id))
      .where(filtro);
    return { items: filas.map(toEjecucion), total: Number(t?.n ?? 0) };
  }

  async buscarEjecucion(id: number): Promise<EjecucionTarea | null> {
    const [f] = await this.db
      .select(columnasEjecucion)
      .from(tareaEjecucion)
      .innerJoin(tareaProgramada, eq(tareaEjecucion.tareaId, tareaProgramada.id))
      .leftJoin(usuario, eq(tareaEjecucion.usuarioId, usuario.id))
      .where(eq(tareaEjecucion.id, id))
      .limit(1);
    return f ? toEjecucion(f) : null;
  }

  async podarHistorial(clave: ClaveTarea, conservar: number): Promise<number> {
    // El id de la ejecucion numero `conservar` (de la mas nueva hacia atras): se borra lo anterior.
    const [corte] = await this.db
      .select({ id: tareaEjecucion.id })
      .from(tareaEjecucion)
      .innerJoin(tareaProgramada, eq(tareaEjecucion.tareaId, tareaProgramada.id))
      .where(eq(tareaProgramada.clave, clave))
      .orderBy(desc(tareaEjecucion.id))
      .limit(1)
      .offset(conservar - 1);
    if (!corte) return 0;
    const r = await this.db.execute(
      sql`DELETE FROM tarea_ejecucion WHERE tarea_id = (SELECT id FROM tarea_programada WHERE clave = ${clave}) AND id < ${corte.id} AND estado <> 'en_curso'`
    );
    return afectadas(r);
  }
}
