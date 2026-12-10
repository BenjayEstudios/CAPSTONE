import { mysqlTable, bigint, int, varchar, mysqlEnum, datetime, index, uniqueIndex } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { organizacion } from "./organizacion.schema.js";
import { producto } from "./producto.schema.js";
import { orden } from "./orden.schema.js";
import { usuario } from "./usuario.schema.js";

// Traduccion 1:1 de DataBase/dbDiagram.sql -> Table inventario_movimiento (KAN-230).
// SOLO INSERCION. cantidad lleva el signo (+ entra, - sale; un ajuste lleva
// la diferencia contra el conteo) y cajas_resultantes el stock que dejo.
// usuario_id NULL = lo registro el sistema (venta_cotizapp al pagarse una
// orden). El UNIQUE (orden_id, tipo, proveedor_id, producto_id) impide
// descontar dos veces la misma venta; con orden_id NULL no restringe.
export const inventarioMovimiento = mysqlTable(
  "inventario_movimiento",
  {
    id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
    proveedorId: bigint("proveedor_id", { mode: "number" })
      .notNull()
      .references(() => organizacion.id),
    productoId: bigint("producto_id", { mode: "number" })
      .notNull()
      .references(() => producto.id),
    tipo: mysqlEnum("tipo", ["entrada", "venta_local", "venta_cotizapp", "ajuste"]).notNull(),
    cantidad: int("cantidad").notNull(),
    cajasResultantes: int("cajas_resultantes", { unsigned: true }).notNull(),
    nota: varchar("nota", { length: 160 }),
    ordenId: bigint("orden_id", { mode: "number" }).references(() => orden.id),
    usuarioId: bigint("usuario_id", { mode: "number" }).references(() => usuario.id),
    creadoEn: datetime("creado_en").notNull().default(sql`CURRENT_TIMESTAMP`)
  },
  (t) => [
    index("ix_inventario_movimiento_proveedor").on(t.proveedorId, t.creadoEn),
    uniqueIndex("inventario_movimiento_orden_uq").on(t.ordenId, t.tipo, t.proveedorId, t.productoId)
  ]
);
