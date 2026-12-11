import "dotenv/config";
import { correrTareaDesdeScript } from "./correr-tarea.js";

// Job de webhooks de aviso de venta (KAN-228). Envia las entregas pendientes
// cuyo proximo intento ya vencio (y retoma las abandonadas a mitad de envio),
// con backoff exponencial (1, 2, 4... minutos, tope 6 h) hasta 10 intentos.
// Cada minuto: lo corre el planificador del backend (SCHEDULER_ENABLED=true,
// KAN-235) o, si esta apagado, el cron del sistema:
//   * * * * * cd /app && pnpm --filter=@cotizapp/backend job:webhooks
// Seguro de correr en paralelo con el backend: la tarea tiene candado en la
// base y ademas cada entrega se toma con un UPDATE condicional, asi nunca se
// envia dos veces a la vez. Exit 1 si hubo errores de base.
await correrTareaDesdeScript("webhooks");
