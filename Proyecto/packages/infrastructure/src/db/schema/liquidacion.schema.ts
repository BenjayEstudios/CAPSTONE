import { mysqlTable, bigint, int, mysqlEnum, date, datetime, index } from "drizzle-orm/mysql-core";
import { organizacion } from "./organizacion.schema.js";
import { liquidacionCorrida } from "./liquidacion-corrida.schema.js";

// Traduccion 1:1 de DataBase/dbDiagram.sql -> Table liquidacion. Corte semanal
// por proveedor; el detalle es orden_envio WHERE liquidacion_id = liquidacion.id.
// proveedor_id debe ser una organizacion con tipo = proveedor (aplicacion).
// 2026-12-12: tipo (semanal | anticipada), comision_anticipo (comision por
// deposito anticipado, ya descontada de monto_neto) y corrida_id (la nomina
// de pago en que salio; NULL en las anteriores).
export const liquidacion = mysqlTable(
  "liquidacion",
  {
    id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
    proveedorId: bigint("proveedor_id", { mode: "number" })
      .notNull()
      .references(() => organizacion.id),
    periodoDesde: date("periodo_desde", { mode: "string" }).notNull(),
    periodoHasta: date("periodo_hasta", { mode: "string" }).notNull(),
    montoBruto: int("monto_bruto", { unsigned: true }).notNull(),
    comision: int("comision", { unsigned: true }).notNull(),
    montoNeto: int("monto_neto", { unsigned: true }).notNull(),
    estado: mysqlEnum("estado", ["pendiente", "pagada"]).notNull().default("pendiente"),
    pagadaEn: datetime("pagada_en"),
    tipo: mysqlEnum("tipo", ["semanal", "anticipada"]).notNull().default("semanal"),
    comisionAnticipo: int("comision_anticipo", { unsigned: true }).notNull().default(0),
    corridaId: bigint("corrida_id", { mode: "number" }).references(() => liquidacionCorrida.id)
  },
  (t) => [
    index("liquidacion_estado_idx").on(t.estado),
    // "Una solicitud anticipada abierta a la vez": busca por proveedor, tipo y estado.
    index("liquidacion_proveedor_tipo_estado_idx").on(t.proveedorId, t.tipo, t.estado)
  ]
);
