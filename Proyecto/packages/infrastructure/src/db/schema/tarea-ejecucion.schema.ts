import { mysqlTable, bigint, smallint, mysqlEnum, varchar, int, datetime, index } from "drizzle-orm/mysql-core";
import { tareaProgramada } from "./tarea-programada.schema.js";
import { usuario } from "./usuario.schema.js";

// Traduccion 1:1 de DataBase/dbDiagram.sql -> Table tarea_ejecucion (KAN-235).
// Historial de cada ejecucion de una tarea programada: nace "en_curso" al
// tomar el candado y se cierra en ok/error. origen: planificador del backend,
// "Ejecutar ahora" del admin (manual, con usuario) o el cron del sistema
// (scripts job:*). Se conservan las ultimas 500 por tarea (podarHistorial).
export const tareaEjecucion = mysqlTable(
  "tarea_ejecucion",
  {
    id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
    tareaId: smallint("tarea_id")
      .notNull()
      .references(() => tareaProgramada.id),
    inicio: datetime("inicio", { fsp: 3 }).notNull(),
    fin: datetime("fin", { fsp: 3 }),
    estado: mysqlEnum("estado", ["en_curso", "ok", "error"]).notNull().default("en_curso"),
    origen: mysqlEnum("origen", ["planificador", "manual", "cron"]).notNull(),
    usuarioId: bigint("usuario_id", { mode: "number" }).references(() => usuario.id),
    duracionMs: int("duracion_ms", { unsigned: true }),
    resumen: varchar("resumen", { length: 500 }),
    error: varchar("error", { length: 1000 })
  },
  (t) => [index("ix_tarea_ejecucion_tarea").on(t.tareaId, t.id), index("ix_tarea_ejecucion_inicio").on(t.inicio)]
);
