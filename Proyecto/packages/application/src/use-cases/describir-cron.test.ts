import { describe, expect, it } from "vitest";
import { describirCron } from "./describir-cron.js";

describe("describirCron (KAN-235)", () => {
  it.each([
    ["* * * * *", "Cada minuto"],
    ["*/5 * * * *", "Cada 5 minutos"],
    ["0 * * * *", "Cada hora, en punto"],
    ["15 * * * *", "Cada hora, al minuto 15"],
    ["0 */2 * * *", "Cada 2 horas, en punto"],
    ["0 5 * * *", "Cada día a las 05:00"],
    ["0 3 * * 1", "Cada lunes a las 03:00"],
    ["0 6 * * 2", "Cada martes a las 06:00"],
    ["0 3 * * 0", "Cada domingo a las 03:00"],
    ["0 3 * * 7", "Cada domingo a las 03:00"],
    ["30 8 * * 1-5", "De lunes a viernes a las 08:30"],
    ["0 9 * * 1,3", "Los lunes y miércoles a las 09:00"],
    ["0 10 * * 6,0", "Los fines de semana a las 10:00"],
    ["0 1 1 * *", "El día 1 de cada mes a la 01:00"],
    ["0 4 1,15 * *", "Los días 1 y 15 de cada mes a las 04:00"],
    ["0 0 25 12 *", "El 25 de diciembre a las 00:00"],
    ["0 6,18 * * *", "Cada día a las 06:00 y 18:00"],
    ["*/10 * * * 1-5", "Cada 10 minutos, de lunes a viernes"]
  ])("%s -> %s", (expresion, esperado) => {
    expect(describirCron(expresion)).toBe(esperado);
  });

  it("lo que no reconoce queda como expresion personalizada", () => {
    expect(describirCron("0 3 *")).toBe("Expresión personalizada (0 3 *)");
    expect(describirCron("0 3 1 * 1")).toMatch(/^Expresión personalizada/);
    expect(describirCron("5-10 3 * * *")).toMatch(/^Expresión personalizada/);
    expect(describirCron("0 3 * * MON")).toMatch(/^Expresión personalizada/);
  });
});
