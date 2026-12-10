import { describe, expect, it } from "vitest";
import type { ComparacionOfertaBase } from "@cotizapp/domain";
import {
  alertasPrecioCompetencia,
  evaluarAlertaPrecio,
  UMBRAL_ALERTA_PRECIO_CLP,
  UMBRAL_ALERTA_PRECIO_PCT,
  umbralAlertaPrecio
} from "./alerta-precio.js";

// Regla de los $1.000 (KAN-213): umbral = mayor entre $1.000 y 5 % del mas barato, por unidad.
const fila = (ofertaId: number, producto: string, mio: number, masBajo: number, extra: Partial<ComparacionOfertaBase> = {}): ComparacionOfertaBase => ({
  ofertaId, productoId: ofertaId + 100, producto, formato: null, miPrecio: mio, posicion: mio > masBajo ? 2 : 1, total: 2,
  precioMasBajo: masBajo, diferencia: mio - masBajo, unidadesPorCaja: 1, miPrecioPorUnidad: mio, precioMasBajoPorUnidad: masBajo,
  diferenciaPorUnidad: mio - masBajo, ...extra
});

describe("umbralAlertaPrecio", () => {
  it("constantes de la decision: $1.000 y 5 %", () => {
    expect(UMBRAL_ALERTA_PRECIO_CLP).toBe(1000);
    expect(UMBRAL_ALERTA_PRECIO_PCT).toBe(5);
  });

  it("fijo bajo $20.000 por unidad; relativo (5 %, truncado al peso) sobre eso", () => {
    expect(umbralAlertaPrecio(2490)).toBe(1000);
    expect(umbralAlertaPrecio(20000)).toBe(1000);
    expect(umbralAlertaPrecio(20990)).toBe(1049); // 1.049,5
    expect(umbralAlertaPrecio(80000)).toBe(4000);
    expect(umbralAlertaPrecio(80000, { clp: 500, pct: 10 })).toBe(8000);
  });
});

describe("evaluarAlertaPrecio", () => {
  it("umbral fijo: avisa sobre $1.000 de diferencia en un producto barato", () => {
    expect(evaluarAlertaPrecio(fila(1, "Leche", 3500, 2490))).toEqual({ umbral: 1000, diferenciaPct: 40.6 });
    expect(evaluarAlertaPrecio(fila(1, "Leche", 3000, 2490))).toBeNull();
  });

  it("umbral relativo: en una caja cara $1.500 no alcanza si el 5 % es mayor", () => {
    expect(evaluarAlertaPrecio(fila(2, "Harina", 81500, 80000))).toBeNull(); // umbral $4.000
    expect(evaluarAlertaPrecio(fila(2, "Harina", 84001, 80000))).toEqual({ umbral: 4000, diferenciaPct: 5 });
    // El caso del seed: harina de Los Andes $22.490 contra $20.990 (umbral $1.049).
    expect(evaluarAlertaPrecio(fila(3, "Harina", 22490, 20990))).toEqual({ umbral: 1049, diferenciaPct: 7.1 });
  });

  it("en el borde (diferencia igual al umbral) no avisa: el seed tiene la posta negra asi", () => {
    expect(evaluarAlertaPrecio(fila(4, "Posta", 12490, 11490))).toBeNull(); // $1.000 = umbral
    expect(evaluarAlertaPrecio(fila(4, "Posta", 12491, 11490))).toEqual({ umbral: 1000, diferenciaPct: 8.7 });
    expect(evaluarAlertaPrecio(fila(5, "Harina", 22039, 20990))).toBeNull(); // $1.049 = umbral truncado
    expect(evaluarAlertaPrecio(fila(5, "Harina", 22040, 20990))).not.toBeNull(); // $1.050 > $1.049,5
  });

  it("sin competencia o siendo el mas barato no hay alerta", () => {
    expect(evaluarAlertaPrecio(fila(6, "Guantes", 7590, 7590, { total: 1, posicion: 1 }))).toBeNull();
    expect(evaluarAlertaPrecio(fila(7, "Arroz", 6990, 6990))).toBeNull();
  });

  it("compara por unidad, no por caja: una caja mas chica y mas barata igual puede alertar", () => {
    // Mi caja de 3 a $45.000 ($15.000 c/u) contra el mas barato a $12.490 c/u (en caja de 4, $49.960).
    const c = fila(8, "Aceite", 15000, 12490, { miPrecio: 45000, unidadesPorCaja: 3, precioMasBajo: 37470, diferencia: 7530 });
    expect(evaluarAlertaPrecio(c)).toEqual({ umbral: 1000, diferenciaPct: 20.1 });
  });
});

describe("alertasPrecioCompetencia", () => {
  it("solo las que superan el umbral, de mayor a menor diferencia en %, sin decir quien es el mas barato", () => {
    const r = alertasPrecioCompetencia([
      fila(3, "Harina", 22490, 20990),
      fila(4, "Posta", 12490, 11490),
      fila(1, "Leche", 3500, 2490),
      fila(6, "Guantes", 7590, 7590, { total: 1, posicion: 1 })
    ]);
    expect(r.map((a) => [a.producto, a.diferenciaPct, a.umbral])).toEqual([["Leche", 40.6, 1000], ["Harina", 7.1, 1049]]);
    expect(r[1]).toEqual({
      ofertaId: 3, productoId: 103, producto: "Harina", formato: null, unidadesPorCaja: 1, miPrecio: 22490, miPrecioPorUnidad: 22490,
      precioMasBajoPorUnidad: 20990, diferenciaPorUnidad: 1500, diferenciaPct: 7.1, umbral: 1049, posicion: 2, total: 2
    });
    expect(Object.keys(r[0]!)).not.toContain("proveedor");
  });
});
