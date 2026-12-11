import { mysqlTable, smallint, varchar, tinyint, mysqlEnum, int, datetime } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

// Traduccion 1:1 de DataBase/dbDiagram.sql -> Table tarea_programada (KAN-235).
// Una fila por job del backend (clave fija). El admin edita expresion_cron,
// zona_horaria y activa; el planificador lee de aca la configuracion.
// Candado: en_ejecucion + bloqueada_desde, tomado con un UPDATE condicional
// (ver DrizzleTareaProgramadaRepository.tomarCandado). bloqueada_desde con
// milisegundos: identifica el candado propio al liberarlo. Las 4 filas las
// inserta la migracion 0007 (y el seed).
export const tareaProgramada = mysqlTable("tarea_programada", {
  id: smallint("id").autoincrement().primaryKey(),
  clave: varchar("clave", { length: 40 }).notNull().unique(),
  nombre: varchar("nombre", { length: 80 }).notNull(),
  descripcion: varchar("descripcion", { length: 240 }).notNull(),
  expresionCron: varchar("expresion_cron", { length: 120 }).notNull(),
  zonaHoraria: varchar("zona_horaria", { length: 60 }).notNull().default("America/Santiago"),
  activa: tinyint("activa").notNull().default(1),
  enEjecucion: tinyint("en_ejecucion").notNull().default(0),
  bloqueadaDesde: datetime("bloqueada_desde", { fsp: 3 }),
  ultimaEjecucion: datetime("ultima_ejecucion"),
  ultimoResultado: mysqlEnum("ultimo_resultado", ["ok", "error"]),
  ultimaDuracionMs: int("ultima_duracion_ms", { unsigned: true }),
  ultimoResumen: varchar("ultimo_resumen", { length: 500 }),
  proximaEjecucion: datetime("proxima_ejecucion"),
  actualizadoEn: datetime("actualizado_en").notNull().default(sql`CURRENT_TIMESTAMP`)
});
