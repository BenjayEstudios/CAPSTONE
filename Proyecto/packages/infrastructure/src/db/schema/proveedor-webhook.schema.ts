import { mysqlTable, bigint, varchar, tinyint, datetime } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { organizacion } from "./organizacion.schema.js";
import { usuario } from "./usuario.schema.js";

// Traduccion 1:1 de DataBase/dbDiagram.sql -> Table proveedor_webhook (KAN-228).
// Un webhook por proveedor (unique organizacion_id): la URL https a la que
// Cotizapp avisa cada venta y el secreto con que firma cada envio (HMAC-SHA256).
// El secreto se guarda legible porque hay que firmar con el; el proveedor lo
// ve en su panel y puede regenerarlo.
export const proveedorWebhook = mysqlTable("proveedor_webhook", {
  id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
  organizacionId: bigint("organizacion_id", { mode: "number" })
    .notNull()
    .unique("ux_proveedor_webhook_organizacion")
    .references(() => organizacion.id),
  url: varchar("url", { length: 500 }).notNull(),
  secreto: varchar("secreto", { length: 80 }).notNull(),
  activo: tinyint("activo").notNull().default(1),
  creadoEn: datetime("creado_en").notNull().default(sql`CURRENT_TIMESTAMP`),
  actualizadoEn: datetime("actualizado_en").notNull().default(sql`CURRENT_TIMESTAMP`),
  actualizadoPor: bigint("actualizado_por", { mode: "number" }).references(() => usuario.id)
});
