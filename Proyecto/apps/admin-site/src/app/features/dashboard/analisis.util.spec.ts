import { AnalisisDescriptivo } from "../../core/models/dashboard.models";
import { anchoRelativo, clpCompacto, formatoParte, geometriaSerie, rangoCorto, segmentosCompradores, variacionPuntos } from "./analisis.util";

const dia = (fecha: string, monto: number, fechaAnterior: string | null, montoAnterior: number): AnalisisDescriptivo["serie"][number] => ({ fecha, monto, fechaAnterior, montoAnterior });

describe("analisis.util (BI descriptivo)", () => {
  it("clpCompacto: pesos, miles y millones en es-CL", () => {
    expect(clpCompacto(0)).toBe("$0");
    expect(clpCompacto(950)).toBe("$950");
    expect(clpCompacto(12500)).toBe("$13 mil");
    expect(clpCompacto(1250000)).toBe("$1,3 M");
  });

  it("formatoParte y variacionPuntos", () => {
    expect(formatoParte(0.284)).toBe("28 %");
    expect(formatoParte(0.054)).toBe("5,4 %");
    expect(variacionPuntos(0.2, 0.15)).toBe("+5 pp");
    expect(variacionPuntos(0.1, 0.125)).toBe("-2,5 pp");
    expect(variacionPuntos(0.1, null)).toBeNull();
  });

  it("rangoCorto", () => {
    expect(rangoCorto("2026-11-13", "2026-12-12")).toBe("13 nov – 12 dic");
    expect(rangoCorto("2026-12-12", "2026-12-12")).toBe("12 dic");
  });

  it("geometriaSerie: escala comun a las dos lineas, el dia sin par no entra a la linea anterior, 3 rotulos en X", () => {
    const g = geometriaSerie([dia("2026-10-29", 100, "2026-09-29", 300), dia("2026-10-30", 0, "2026-09-30", 0), dia("2026-10-31", 200, null, 0)]);
    expect(g.maximo).toBe(500);
    expect(g.puntos).toHaveSize(3);
    expect(g.puntos[2]!.yAnterior).toBeNull();
    expect(g.lineaActual.startsWith("M")).toBeTrue();
    expect(g.lineaActual.split("L")).toHaveSize(3);
    expect(g.lineaAnterior.split("L")).toHaveSize(2);
    expect(g.puntos[1]!.yActual).toBe(g.base);
    expect(g.etiquetasX.map((e) => e.fecha)).toEqual(["2026-10-29", "2026-10-30", "2026-10-31"]);
    expect(g.areaActual.endsWith("Z")).toBeTrue();
  });

  it("geometriaSerie vacia no falla", () => {
    const g = geometriaSerie([]);
    expect(g.puntos).toEqual([]);
    expect(g.lineaActual).toBe("");
    expect(g.areaActual).toBe("");
  });

  it("anchoRelativo y segmentos de compradores (un segmento en 0 no se dibuja)", () => {
    expect(anchoRelativo(50, 200)).toBe(25);
    expect(anchoRelativo(5, 0)).toBe(0);
    expect(segmentosCompradores(0, 0)).toEqual([]);
    expect(segmentosCompradores(0, 4).map((s) => s.clave)).toEqual(["recurrentes"]);
    expect(segmentosCompradores(1, 3).map((s) => s.parte)).toEqual([0.25, 0.75]);
  });
});
