import "dotenv/config";
import { correrTareaDesdeScript } from "./correr-tarea.js";

// Job de particiones mensuales de evento_analitico (KAN-140, KAN-235). Igual
// que `pnpm --filter @cotizapp/infrastructure db:particiones` (3 meses hacia
// adelante), pero con el candado y el historial de las tareas programadas.
await correrTareaDesdeScript("particiones");
