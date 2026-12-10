import { mysqlTable, bigint, varchar, mysqlEnum, mediumtext, smallint, datetime, index, unique } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { organizacion } from "./organizacion.schema.js";
import { orden } from "./orden.schema.js";

// Traduccion 1:1 de DataBase/dbDiagram.sql -> Table proveedor_webhook_entrega (KAN-228).
// Cola de envios del webhook: una fila por evento y proveedor. La procesa el
// job job:webhooks (y un primer intento inmediato al encolar) con reintentos
// y backoff exponencial. payload es el cuerpo exacto que se firma y envia
// (texto, no JSON: MySQL reordena las claves de un JSON y la firma cambiaria).
// La URL y el secreto se leen de proveedor_webhook al enviar, asi un
// reintento usa la configuracion vigente. Unique (organizacion, evento,
// orden): una venta no se encola dos veces (orden_id NULL en los de prueba).
export const proveedorWebhookEntrega = mysqlTable(
  "proveedor_webhook_entrega",
  {
    id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
    organizacionId: bigint("organizacion_id", { mode: "number" })
      .notNull()
      .references(() => organizacion.id),
    evento: varchar("evento", { length: 40 }).notNull(),
    ordenId: bigint("orden_id", { mode: "number" }).references(() => orden.id),
    payload: mediumtext("payload").notNull(),
    estado: mysqlEnum("estado", ["pendiente", "enviando", "entregada", "fallida"]).notNull().default("pendiente"),
    intentos: smallint("intentos", { unsigned: true }).notNull().default(0),
    proximoIntentoEn: datetime("proximo_intento_en"),
    ultimoIntentoEn: datetime("ultimo_intento_en"),
    ultimoCodigoHttp: smallint("ultimo_codigo_http", { unsigned: true }),
    ultimoError: varchar("ultimo_error", { length: 300 }),
    entregadaEn: datetime("entregada_en"),
    creadaEn: datetime("creada_en").notNull().default(sql`CURRENT_TIMESTAMP`)
  },
  (t) => [
    unique("ux_proveedor_webhook_entrega_evento").on(t.organizacionId, t.evento, t.ordenId),
    index("ix_proveedor_webhook_entrega_cola").on(t.estado, t.proximoIntentoEn),
    index("ix_proveedor_webhook_entrega_organizacion").on(t.organizacionId, t.creadaEn)
  ]
);
