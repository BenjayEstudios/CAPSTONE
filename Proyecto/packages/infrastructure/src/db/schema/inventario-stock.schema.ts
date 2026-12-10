import { mysqlTable, bigint, int, datetime, uniqueIndex } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { organizacion } from "./organizacion.schema.js";
import { producto } from "./producto.schema.js";

// Traduccion 1:1 de DataBase/dbDiagram.sql -> Table inventario_stock (KAN-230).
// Stock en CAJAS de un producto en la bodega de un proveedor (organizacion
// tipo = proveedor, validado en aplicacion). Solo existe para quien usa el
// modulo de inventario. unsigned: el stock nunca queda negativo. Se cambia
// solo junto con su fila de inventario_movimiento, en la misma transaccion.
export const inventarioStock = mysqlTable(
  "inventario_stock",
  {
    id: bigint("id", { mode: "number" }).autoincrement().primaryKey(),
    proveedorId: bigint("proveedor_id", { mode: "number" })
      .notNull()
      .references(() => organizacion.id),
    productoId: bigint("producto_id", { mode: "number" })
      .notNull()
      .references(() => producto.id),
    cajas: int("cajas", { unsigned: true }).notNull().default(0),
    actualizadoEn: datetime("actualizado_en").notNull().default(sql`CURRENT_TIMESTAMP`)
  },
  (t) => [uniqueIndex("inventario_stock_proveedor_producto_uq").on(t.proveedorId, t.productoId)]
);
