import "dotenv/config";
import { procesarEntregasWebhook } from "@cotizapp/application";
import { createDbClient } from "@cotizapp/infrastructure";
import { loadEnv } from "../config/env.js";
import { crearEmisorWebhook, depsAvisoVenta } from "../lib/integracion.js";

// Job de webhooks de aviso de venta (KAN-228). Envia las entregas pendientes
// cuyo proximo intento ya vencio (y retoma las abandonadas a mitad de envio),
// con backoff exponencial (1, 2, 4... minutos, tope 6 h) hasta 10 intentos.
// Sin scheduler: correrlo cada minuto por cron, ej.
//   * * * * * cd /app && pnpm --filter=@cotizapp/backend job:webhooks
// Seguro de correr en paralelo con el backend: cada entrega se toma con un
// UPDATE condicional, asi nunca se envia dos veces a la vez. Exit 1 si hubo errores de base.
const env = loadEnv();
const { db, pool } = createDbClient(env.DATABASE_URL);
let codigo = 0;
try {
  const r = await procesarEntregasWebhook({
    ...depsAvisoVenta(db, crearEmisorWebhook(env)),
    log: (m, e) => console.error(m, e instanceof Error ? e.message : (e ?? ""))
  })();
  console.log(JSON.stringify(r));
  if (r.errores) codigo = 1;
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  codigo = 1;
} finally {
  await pool.end();
}
process.exit(codigo);
