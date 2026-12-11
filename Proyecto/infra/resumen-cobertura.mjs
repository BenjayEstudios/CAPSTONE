// Resumen de la cobertura de pruebas (KAN-240), en Markdown.
//
// Lee el coverage/coverage-summary.json que deja `pnpm test:coverage` en cada
// app y paquete (vitest con el reporter json-summary; Karma con
// karma-coverage) y arma una tabla con lineas, sentencias, funciones y ramas.
// En el CI se agrega al resumen del job ($GITHUB_STEP_SUMMARY); en local:
//
//   pnpm test:coverage && pnpm cobertura:resumen
//
// Solo mide: no falla por una cobertura baja. Sale con error unicamente si
// no encuentra ningun reporte.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");

const ESPACIOS = [
  { ruta: "packages/domain", nota: "" },
  { ruta: "packages/application", nota: "" },
  { ruta: "packages/infrastructure", nota: "las pruebas de integración necesitan MySQL: en el CI se saltan" },
  { ruta: "apps/backend", nota: "" },
  { ruta: "apps/ecommerce", nota: "" },
  { ruta: "apps/admin-site", nota: "" }
];
const METRICAS = [
  ["lines", "Líneas"],
  ["statements", "Sentencias"],
  ["functions", "Funciones"],
  ["branches", "Ramas"]
];

const entero = (n) => n.toLocaleString("es-CL");
const pct = (cubiertas, total) => (total ? `${(Math.floor((cubiertas / total) * 1000) / 10).toLocaleString("es-CL", { minimumFractionDigits: 1 })} %` : "—");
const celda = (m) => `${pct(m.covered, m.total)} (${entero(m.covered)}/${entero(m.total)})`;

const filas = [];
const totales = Object.fromEntries(METRICAS.map(([k]) => [k, { covered: 0, total: 0 }]));
let encontrados = 0;

for (const { ruta, nota } of ESPACIOS) {
  const archivo = join(RAIZ, ruta, "coverage", "coverage-summary.json");
  if (!existsSync(archivo)) {
    filas.push(`| \`${ruta}\` | ${METRICAS.map(() => "sin reporte").join(" | ")} |`);
    continue;
  }
  encontrados++;
  const total = JSON.parse(readFileSync(archivo, "utf8")).total;
  for (const [k] of METRICAS) {
    totales[k].covered += total[k].covered;
    totales[k].total += total[k].total;
  }
  filas.push(`| \`${ruta}\`${nota ? ` (${nota})` : ""} | ${METRICAS.map(([k]) => celda(total[k])).join(" | ")} |`);
}

const salida = [
  "## Cobertura de pruebas",
  "",
  `| App o paquete | ${METRICAS.map(([, t]) => t).join(" | ")} |`,
  `|---|${METRICAS.map(() => "---:").join("|")}|`,
  ...filas,
  `| **Total** | ${METRICAS.map(([k]) => `**${celda(totales[k])}**`).join(" | ")} |`,
  "",
  "Solo se mide: una cobertura baja no hace fallar el CI. El detalle por archivo está en el artifact `cobertura` (abrir `index.html` de cada carpeta)."
];
console.log(salida.join("\n"));

if (!encontrados) {
  console.error("No se encontró ningún coverage/coverage-summary.json: ¿corrió `pnpm test:coverage`?");
  process.exit(1);
}
