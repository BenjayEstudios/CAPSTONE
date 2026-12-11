import "dotenv/config";
import { correrTareaDesdeScript } from "./correr-tarea.js";

// Job de vigencia de documentos de proveedores (KAN-150). Uso:
//   pnpm job:vigencia-documentos
// Recalcula al_dia / por_vencer / vencido segun vence_en (hoy, hora de Chile) y
// deja cada cambio en auditoria_log. Idempotente. Pensado para correr una vez
// al dia. Exit code 1 si algun documento falla.
// Desde KAN-235 la logica esta en lib/tareas-programadas.ts (la comparte el
// planificador del backend) y corre con su candado (jobs/correr-tarea.ts).
await correrTareaDesdeScript("vigencia-documentos");
