import { describe, expect, it } from "vitest";
import { EvaluadorCronCroner } from "./evaluador-croner.js";

const ev = new EvaluadorCronCroner();

describe("EvaluadorCronCroner (KAN-235)", () => {
  it("valida expresiones de 5 campos y explica el error en espanol", () => {
    expect(ev.validar("* * * * *", "America/Santiago")).toBeNull();
    expect(ev.validar("0 6 * * 2", "America/Santiago")).toBeNull();
    expect(ev.validar("*/5 8-18 * * 1-5", "UTC")).toBeNull();
    expect(ev.validar("0 3 *", "UTC")).toMatch(/5 campos/);
    expect(ev.validar("0 0 * * * *", "UTC")).toMatch(/5 campos/); // con segundos: no
    expect(ev.validar("61 * * * *", "UTC")).toMatch(/^Expresión cron inválida.*minute/);
    expect(ev.validar("a b c d e", "UTC")).toMatch(/^Expresión cron inválida/);
    expect(ev.validar("0 0 31 2 *", "UTC")).toMatch(/nunca se cumple/);
    expect(ev.validar("* * * * *", "Marte/Base")).toMatch(/Zona horaria desconocida/);
  });

  it("zonas IANA", () => {
    expect(ev.zonaValida("America/Santiago")).toBe(true);
    expect(ev.zonaValida("UTC")).toBe(true);
    expect(ev.zonaValida("Marte/Base")).toBe(false);
  });

  it("proximas ejecuciones en la zona de la tarea, estrictamente despues de `desde`", () => {
    // Lunes 14-12-2026 03:00 en Chile (verano, UTC-3) = 06:00 UTC: no se incluye.
    const desde = new Date("2026-12-14T06:00:00Z");
    expect(ev.proximas("0 3 * * 1", "America/Santiago", desde, 3)).toEqual([
      new Date("2026-12-21T06:00:00Z"),
      new Date("2026-12-28T06:00:00Z"),
      new Date("2027-01-04T06:00:00Z")
    ]);
    expect(ev.proximas("* * * * *", "UTC", new Date("2026-12-14T06:00:30Z"), 2)).toEqual([
      new Date("2026-12-14T06:01:00Z"),
      new Date("2026-12-14T06:02:00Z")
    ]);
  });

  it("respeta el cambio de horario de Chile (invierno UTC-4)", () => {
    const [julio] = ev.proximas("0 5 * * *", "America/Santiago", new Date("2026-07-01T00:00:00Z"), 1);
    expect(julio).toEqual(new Date("2026-07-01T09:00:00Z"));
  });
});
