import { mysqlTable, bigint, int, mysqlEnum, datetime, varchar, json, index } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import type { EnvioElegibleAnticipo } from "@cotizapp/domain";
import { organizacion } from "./organizacion.schema.js";
import { usuario } from "./usuario.schema.js";
import { liquidacion } from "./liquidacion.schema.js";

// Traduccion 1:1 de DataBase/dbDiagram.sql -> Table liquidacion_solicitud
// (2026-12-12). Solicitud de deposito anticipado de un proveedor: la crea el
// proveedor con las entregas elegidas (quedan reservadas en
// orden_envio.solicitud_anticipo_id) y la aprueba o rechaza el admin. Al
// aprobarla se crea la liquidacion anticipada (liquidacion_id). Los montos y
// `envios` son la foto del momento de la solicitud.
export const liquidacionSolicitud = mysqlTable(
  "liquidacion_solicitud",
  {
    id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
    proveedorId: bigint("proveedor_id", { mode: "number" })
      .notNull()
      .references(() => organizacion.id),
    estado: mysqlEnum("estado", ["pendiente", "aprobada", "rechazada", "cancelada"]).notNull().default("pendiente"),
    cantidadEnvios: int("cantidad_envios", { unsigned: true }).notNull(),
    montoBruto: int("monto_bruto", { unsigned: true }).notNull(),
    comision: int("comision", { unsigned: true }).notNull(),
    comisionAnticipo: int("comision_anticipo", { unsigned: true }).notNull(),
    montoNeto: int("monto_neto", { unsigned: true }).notNull(),
    envios: json("envios").$type<Array<Omit<EnvioElegibleAnticipo, "entregadoEn"> & { entregadoEn: string }>>().notNull(),
    solicitadaPor: bigint("solicitada_por", { mode: "number" }).references(() => usuario.id),
    solicitadaEn: datetime("solicitada_en").notNull().default(sql`CURRENT_TIMESTAMP`),
    resueltaPor: bigint("resuelta_por", { mode: "number" }).references(() => usuario.id),
    resueltaEn: datetime("resuelta_en"),
    motivoRechazo: varchar("motivo_rechazo", { length: 300 }),
    liquidacionId: bigint("liquidacion_id", { mode: "number" }).references(() => liquidacion.id)
  },
  (t) => [
    // "Una solicitud pendiente a la vez" y la lista del proveedor.
    index("liquidacion_solicitud_proveedor_estado_idx").on(t.proveedorId, t.estado),
    // Lista del admin por estado y fecha.
    index("liquidacion_solicitud_estado_fecha_idx").on(t.estado, t.solicitadaEn)
  ]
);
