// Cobertura de pruebas (KAN-240): solo para `pnpm test:coverage`. El `pnpm test`
// normal sigue con la config por defecto de Angular (este proyecto no tiene
// karma.conf.js). Mismo navegador y orden aleatorio, mas el reporter de
// karma-coverage: resumen en consola, json-summary (lo lee el resumen del CI)
// y html, en coverage/.
const { join } = require("node:path");

module.exports = function (config) {
  config.set({
    basePath: "",
    frameworks: ["jasmine", "@angular-devkit/build-angular"],
    plugins: [
      require("karma-jasmine"),
      require("karma-chrome-launcher"),
      require("karma-coverage"),
      require("@angular-devkit/build-angular/plugins/karma")
    ],
    client: { jasmine: { random: true } },
    reporters: ["progress", "coverage"],
    coverageReporter: {
      dir: join(__dirname, "coverage"),
      subdir: ".",
      reporters: [{ type: "text-summary" }, { type: "json-summary" }, { type: "html" }]
    },
    browsers: ["ChromeHeadless"],
    singleRun: true,
    restartOnFileChange: false
  });
};
