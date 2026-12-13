import { describe, expect, it } from "vitest";
import { comisionAnticipo, TRAMOS_COMISION_ANTICIPO, tramoComisionAnticipo } from "./liquidacion.entity.js";
import { codigoBanco } from "./banco.entity.js";

describe("comision por deposito anticipado (tramos, 2026-12-12)", () => {
  it.each([
    [1, 3_000],
    [299_999, 3_000],
    [300_000, 4_500],
    [500_000, 7_500],
    [666_666, 10_000],
    [666_667, 10_000],
    [1_000_000, 10_000],
    [1_999_999, 10_000],
    [2_000_000, 20_000],
    [3_456_789, 34_568]
  ])("neto %i -> comision %i", (neto, esperada) => {
    expect(comisionAnticipo(neto)).toBe(esperada);
  });

  it("0, negativos o no numericos: sin comision", () => {
    expect(comisionAnticipo(0)).toBe(0);
    expect(comisionAnticipo(-5)).toBe(0);
    expect(comisionAnticipo(Number.NaN)).toBe(0);
  });

  it("el tramo aplicado corta en 300.000 y 2.000.000 (limite superior exclusivo)", () => {
    expect(tramoComisionAnticipo(299_999)).toBe(TRAMOS_COMISION_ANTICIPO[0]);
    expect(tramoComisionAnticipo(300_000)).toBe(TRAMOS_COMISION_ANTICIPO[1]);
    expect(tramoComisionAnticipo(1_999_999)).toBe(TRAMOS_COMISION_ANTICIPO[1]);
    expect(tramoComisionAnticipo(2_000_000)).toBe(TRAMOS_COMISION_ANTICIPO[2]);
  });

  it("siempre entero (CLP)", () => {
    for (const n of [300_001, 333_333, 2_000_001, 2_222_223]) expect(Number.isInteger(comisionAnticipo(n))).toBe(true);
  });
});

describe("codigoBanco", () => {
  it("reconoce el nombre sin importar tildes, mayusculas ni la palabra Banco", () => {
    expect(codigoBanco("Banco de Chile")).toBe("001");
    expect(codigoBanco("BancoEstado")).toBe("012");
    expect(codigoBanco("banco estado")).toBe("012");
    expect(codigoBanco("Banco Santander")).toBe("037");
    expect(codigoBanco("Santander")).toBe("037");
    expect(codigoBanco("Itau")).toBe("039");
    expect(codigoBanco("BCI")).toBe("016");
    expect(codigoBanco("Banco Santander Chile")).toBe("037");
    expect(codigoBanco("Banco de Chile / Edwards")).toBe("001");
    expect(codigoBanco("HSBC Bank Chile")).toBe("031");
  });
  it("null si no lo reconoce o viene vacio", () => {
    expect(codigoBanco("Banco Inventado")).toBeNull();
    expect(codigoBanco("")).toBeNull();
    expect(codigoBanco(null)).toBeNull();
  });
});
