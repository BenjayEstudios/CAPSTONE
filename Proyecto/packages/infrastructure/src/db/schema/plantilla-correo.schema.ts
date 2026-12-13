import { mysqlTable, int, bigint, varchar, text, tinyint, json, datetime } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { usuario } from "./usuario.schema.js";

// Traduccion 1:1 de DataBase/dbDiagram.sql -> Table plantilla_correo (KAN-234).
// Una fila por correo que envia el sistema (clave = evento, unica). Asunto y
// cuerpos con variables {{variable}}; variables = [{ nombre, descripcion,
// ejemplo, bloque? }] que el evento entrega (copia del catalogo de domain).
// Si la fila no existe o activa = 0, el backend envia el contenido por
// defecto del catalogo. El diseno (marco, logo, pie) se agrega al enviar: el
// cuerpo guardado es HTML parcial.
export const plantillaCorreo = mysqlTable("plantilla_correo", {
  id: int("id").autoincrement().primaryKey(),
  clave: varchar("clave", { length: 60 }).notNull().unique("ux_plantilla_correo_clave"),
  nombre: varchar("nombre", { length: 120 }).notNull(),
  descripcion: varchar("descripcion", { length: 255 }),
  asunto: varchar("asunto", { length: 200 }).notNull(),
  cuerpoHtml: text("cuerpo_html").notNull(),
  cuerpoTexto: text("cuerpo_texto"),
  activa: tinyint("activa").notNull().default(1),
  variables: json("variables").notNull(),
  actualizadoPor: bigint("actualizado_por", { mode: "number" }).references(() => usuario.id),
  actualizadoEn: datetime("actualizado_en").notNull().default(sql`CURRENT_TIMESTAMP`)
});
