// Cobertura de pruebas (KAN-240): solo para `pnpm test:coverage`. Parte de
// karma.conf.js (mismo navegador sin sandbox y orden aleatorio) y le suma
// karma-coverage: resumen en consola, json-summary (lo lee el resumen del CI)
// y html, en coverage/.
const { join } = require("node:path");
const base = require("./karma.conf.js");

module.exports = function (config) {
  base(config);
  config.set({
    plugins: [...config.plugins, require("karma-coverage")],
    reporters: ["progress", "coverage"],
    coverageReporter: {
      dir: join(__dirname, "coverage"),
      subdir: ".",
      reporters: [{ type: "text-summary" }, { type: "json-summary" }, { type: "html" }]
    },
    singleRun: true,
    restartOnFileChange: false
  });
};
