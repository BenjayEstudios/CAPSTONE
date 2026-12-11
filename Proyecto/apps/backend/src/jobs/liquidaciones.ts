import "dotenv/config";
import { correrTareaDesdeScript } from "./correr-tarea.js";

// Job de liquidaciones semanales (KAN-152). Uso:
//   pnpm job:liquidaciones                       -> semana anterior (lunes a domingo, America/Santiago)
//   pnpm job:liquidaciones 2026-10-12 [2026-10-18] -> periodo explicito [desde, hasta]
// Idempotente: los envios ya liquidados se omiten, re-ejecutar no duplica. Exit code 1 si algun proveedor falla.
// Desde KAN-235 la logica esta en lib/tareas-programadas.ts (la comparte el
// planificador del backend) y corre con su candado (jobs/correr-tarea.ts).
await correrTareaDesdeScript("liquidaciones", process.argv.slice(2));
