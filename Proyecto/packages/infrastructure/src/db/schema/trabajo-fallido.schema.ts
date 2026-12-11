import { mysqlTable, bigint, varchar, json, smallint, mysqlEnum, datetime, index } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { usuario } from "./usuario.schema.js";

// Traduccion 1:1 de DataBase/dbDiagram.sql -> Table trabajo_fallido (KAN-237).
// Trabajos de la cola (Redis + BullMQ) que agotaron sus reintentos: cola,
// nombre y los datos exactos, para reintentarlos desde el admin. Un reintento
// que vuelve a fallar actualiza la misma fila (vuelve a "pendiente") en vez de
// crear otra. usuario_id: el ultimo admin que la reintento o descarto.
export const trabajoFallido = mysqlTable(
  "trabajo_fallido",
  {
    id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
    cola: varchar("cola", { length: 40 }).notNull(),
    nombre: varchar("nombre", { length: 80 }).notNull(),
    datos: json("datos").notNull(),
    error: varchar("error", { length: 1000 }).notNull(),
    intentos: smallint("intentos", { unsigned: true }).notNull(),
    reintentosManuales: smallint("reintentos_manuales", { unsigned: true }).notNull().default(0),
    estado: mysqlEnum("estado", ["pendiente", "reencolado", "resuelto", "descartado"]).notNull().default("pendiente"),
    usuarioId: bigint("usuario_id", { mode: "number" }).references(() => usuario.id),
    creadoEn: datetime("creado_en").notNull().default(sql`CURRENT_TIMESTAMP`),
    ultimoFalloEn: datetime("ultimo_fallo_en").notNull(),
    actualizadoEn: datetime("actualizado_en").notNull().default(sql`CURRENT_TIMESTAMP`)
  },
  (t) => [index("ix_trabajo_fallido_estado").on(t.estado, t.id), index("ix_trabajo_fallido_cola").on(t.cola, t.estado)]
);
