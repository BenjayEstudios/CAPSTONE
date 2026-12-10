import { mysqlTable, bigint, varchar, char, datetime, index } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { organizacion } from "./organizacion.schema.js";
import { usuario } from "./usuario.schema.js";

// Traduccion 1:1 de DataBase/dbDiagram.sql -> Table proveedor_api_token (KAN-228).
// Token de la API de integracion que Cotizapp emite al proveedor. Solo se
// guarda el SHA-256 del token (token_hash): el token en claro se muestra una
// sola vez al crearlo. "prefijo" son sus primeros caracteres, para
// reconocerlo en el panel. Un token revocado no se borra (queda la traza).
export const proveedorApiToken = mysqlTable(
  "proveedor_api_token",
  {
    id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
    organizacionId: bigint("organizacion_id", { mode: "number" })
      .notNull()
      .references(() => organizacion.id),
    nombre: varchar("nombre", { length: 80 }).notNull(),
    prefijo: varchar("prefijo", { length: 16 }).notNull(),
    tokenHash: char("token_hash", { length: 64 }).notNull().unique("ux_proveedor_api_token_hash"),
    creadoPor: bigint("creado_por", { mode: "number" })
      .notNull()
      .references(() => usuario.id),
    creadoEn: datetime("creado_en").notNull().default(sql`CURRENT_TIMESTAMP`),
    ultimoUsoEn: datetime("ultimo_uso_en"),
    revocadoEn: datetime("revocado_en"),
    revocadoPor: bigint("revocado_por", { mode: "number" }).references(() => usuario.id)
  },
  (t) => [index("ix_proveedor_api_token_organizacion").on(t.organizacionId, t.revocadoEn)]
);
