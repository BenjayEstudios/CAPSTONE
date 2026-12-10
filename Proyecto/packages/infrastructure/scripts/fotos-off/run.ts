// Entry point de `pnpm --filter @cotizapp/infrastructure fotos:off` (KAN-222).
// La lógica vive en cli.ts; ver docs/desarrollo/FOTOS-DE-PRODUCTOS.md.
import { ejecutar } from "./cli.js";

try {
  await ejecutar(process.argv.slice(2), { fetch, env: process.env, log: (l) => console.log(l), cwd: process.env.INIT_CWD ?? process.cwd() });
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}
