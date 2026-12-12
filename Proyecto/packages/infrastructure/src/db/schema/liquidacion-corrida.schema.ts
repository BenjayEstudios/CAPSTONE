import { mysqlTable, bigint, int, mysqlEnum, date, datetime, varchar, index } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { usuario } from "./usuario.schema.js";

// Traduccion 1:1 de DataBase/dbDiagram.sql -> Table liquidacion_corrida
// (2026-12-12). Una ejecucion que genero liquidaciones: la tarea semanal, el
// "Generar liquidaciones" del admin o un deposito anticipado del proveedor.
// Cada corrida tiene su Excel de nomina de pago (se arma al descargarlo, con
// las liquidaciones de la corrida) y el registro del correo a la casilla
// LIQUIDACIONES_CORREO_BANCO.
export const liquidacionCorrida = mysqlTable(
  "liquidacion_corrida",
  {
    id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
    tipo: mysqlEnum("tipo", ["semanal", "anticipada"]).notNull(),
    origen: mysqlEnum("origen", ["tarea", "manual", "proveedor"]).notNull(),
    periodoDesde: date("periodo_desde", { mode: "string" }).notNull(),
    periodoHasta: date("periodo_hasta", { mode: "string" }).notNull(),
    cantidad: int("cantidad", { unsigned: true }).notNull().default(0),
    montoNeto: int("monto_neto", { unsigned: true }).notNull().default(0),
    creadaPor: bigint("creada_por", { mode: "number" }).references(() => usuario.id),
    creadaEn: datetime("creada_en").notNull().default(sql`CURRENT_TIMESTAMP`),
    correoEnviadoA: varchar("correo_enviado_a", { length: 400 }),
    correoEnviadoEn: datetime("correo_enviado_en"),
    correoError: varchar("correo_error", { length: 300 })
  },
  (t) => [index("liquidacion_corrida_creada_en_idx").on(t.creadaEn)]
);
