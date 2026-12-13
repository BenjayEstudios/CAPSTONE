import { describe, expect, it } from "vitest";
import type { AnalisisRepository, CategoriaAnalisis, RangoMes, ResumenUsoListaIA } from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import {
  analisisDescriptivo,
  fraseBusquedas,
  fraseCategorias,
  fraseComunas,
  fraseCompradores,
  fraseConversion,
  fraseListaIA,
  fraseProveedores,
  fraseVentas,
  impulsora,
  kpiAnalisis,
  minutosAhorrados,
  periodosDeAnalisis,
  SEGUNDOS_MANUALES_POR_FILA
} from "./analisis-descriptivo.use-cases.js";

// 12-12-2026 15:00 en Chile (UTC-3 en verano).
const AHORA = new Date("2026-12-12T18:00:00Z");
const cat = (categoriaId: number, nombre: string, monto: number, anterior: number): CategoriaAnalisis => ({
  categoriaId,
  nombre,
  monto,
  anterior,
  variacionPct: anterior === 0 ? null : Math.round(((monto - anterior) / anterior) * 1000) / 10,
  participacion: 0
});
const SIN_IA: ResumenUsoListaIA = { lecturas: 0, filasLeidas: 0, filasReconocidas: 0, aplicaciones: 0, ofertasCreadas: 0, ofertasActualizadas: 0, proveedores: 0 };

describe("periodosDeAnalisis", () => {
  it("30d: los ultimos 30 dias hasta hoy (Chile) y los 30 anteriores, contiguos", () => {
    const p = periodosDeAnalisis("30d", undefined, AHORA);
    expect(p.actual).toMatchObject({ desde: "2026-11-13", hasta: "2026-12-12" });
    expect(p.anterior).toMatchObject({ desde: "2026-10-14", hasta: "2026-11-12" });
    expect(p.anterior.rango.hastaExclusivo.getTime()).toBe(p.actual.rango.desde.getTime());
    // Medianoche de Chile en verano = 03:00 UTC.
    expect(p.actual.rango.desde.toISOString()).toBe("2026-11-13T03:00:00.000Z");
    expect(p.etiqueta).toBe("los últimos 30 días");
    expect(p.etiquetaAnterior).toBe("los 30 días anteriores");
  });

  it("7d de madrugada en UTC sigue siendo el dia de Chile (11-12)", () => {
    const p = periodosDeAnalisis("7d", undefined, new Date("2026-12-12T01:00:00Z"));
    expect(p.actual).toMatchObject({ desde: "2026-12-05", hasta: "2026-12-11" });
  });

  it("mes en curso: del 1 a hoy contra el mismo tramo del mes anterior", () => {
    const p = periodosDeAnalisis("mes", undefined, AHORA);
    expect(p.actual).toMatchObject({ desde: "2026-12-01", hasta: "2026-12-12" });
    expect(p.anterior).toMatchObject({ desde: "2026-11-01", hasta: "2026-11-12" });
    expect(p.etiqueta).toBe("diciembre de 2026 (hasta el 12)");
    expect(p.etiquetaAnterior).toBe("el mismo tramo de noviembre de 2026");
  });

  it("mes cerrado: completo contra el anterior completo (marzo vs febrero)", () => {
    const p = periodosDeAnalisis("mes", "2026-03", AHORA);
    expect(p.actual).toMatchObject({ desde: "2026-03-01", hasta: "2026-03-31" });
    expect(p.anterior).toMatchObject({ desde: "2026-02-01", hasta: "2026-02-28" });
    expect(p.etiquetaAnterior).toBe("febrero de 2026");
  });
});

describe("frases interpretativas", () => {
  const cats = [cat(1, "Lácteos", 500000, 300000), cat(2, "Bebidas", 200000, 250000), cat(3, "Abarrotes", 100000, 100000)];

  it("ventas que suben: % y la categoria que mas aporto", () => {
    const f = fraseVentas(kpiAnalisis(800000, 650000), 12, "los últimos 30 días", "los 30 días anteriores", cats);
    expect(f).toBe("Las ventas subieron 23% respecto a los 30 días anteriores: $800.000 en 12 órdenes, impulsadas por Lácteos (+$200.000).");
  });

  it("ventas que bajan: la categoria que mas cayo", () => {
    const f = fraseVentas(kpiAnalisis(600000, 700000), 1, "x", "los 7 días anteriores", cats);
    expect(f).toBe("Las ventas bajaron 14% respecto a los 7 días anteriores: $600.000 en 1 orden, sobre todo por menos ventas en Bebidas (−$50.000).");
  });

  it("ventas estables, sin base de comparacion y sin ventas", () => {
    expect(fraseVentas(kpiAnalisis(1010, 1000), 2, "a", "b", [])).toBe("Las ventas se mantuvieron estables respecto a b: $1.010 en 2 órdenes.");
    expect(fraseVentas(kpiAnalisis(5000, 0), 1, "a", "los 30 días anteriores", [])).toContain("no hay base de comparación");
    expect(fraseVentas(kpiAnalisis(0, 0), 0, "los últimos 7 días", "los 7 días anteriores", [])).toBe(
      "No hubo ventas pagadas en los últimos 7 días ni en los 7 días anteriores."
    );
    expect(fraseVentas(kpiAnalisis(0, 9000), 0, "a", "b", [])).toBe("No hubo ventas pagadas en a; en b se vendieron $9.000.");
  });

  it("impulsora: null si ninguna categoria se movio en esa direccion", () => {
    expect(impulsora([cat(1, "A", 10, 10)], true)).toBeNull();
    expect(impulsora(cats, false)?.nombre).toBe("Bebidas");
  });

  it("categorias: lider con su participacion y la que mas crecio", () => {
    const items = [{ ...cats[0]!, participacion: 0.625 }, { ...cat(4, "Carnes", 300000, 100000), participacion: 0.375 }];
    expect(fraseCategorias(items)).toBe("Lácteos fue la categoría con más ventas: $500.000, el 63% del total. La que más creció fue Carnes (+200%).");
    expect(fraseCategorias([])).toBe("No hubo ventas por categoría en el período.");
  });

  it("proveedores, compradores y comunas", () => {
    expect(fraseProveedores([{ nombre: "Huerta", participacion: 0.4 }, { nombre: "B", participacion: 0.3 }, { nombre: "C", participacion: 0.1 }])).toBe(
      "Huerta lideró con el 40% de las ventas; los 3 primeros proveedores concentran el 80%."
    );
    expect(fraseCompradores(10, 4, 8, "los 30 días anteriores")).toBe(
      "Compraron 10 empresas: 4 por primera vez (40%) y 6 que ya habían comprado antes. En los 30 días anteriores fueron 8."
    );
    expect(fraseCompradores(0, 0, 3, "x")).toBe("No hubo empresas con órdenes pagadas en el período.");
    expect(fraseComunas([{ nombre: "Ñuñoa", ordenes: 6, monto: 120000 }], 24)).toBe("Ñuñoa concentró la mayor demanda: 6 órdenes por $120.000, el 25% de las órdenes.");
    expect(fraseComunas([], 3)).toContain("no tienen comuna");
  });

  it("busquedas sin resultado y conversion", () => {
    expect(fraseBusquedas(50, 9, 0.1, [{ termino: "levadura", veces: 3 }])).toBe(
      "El 18% de las búsquedas (9 de 50) no encontró productos; lo más buscado sin resultado fue «levadura» (3 veces). Antes era el 10%. Es demanda que el catálogo todavía no cubre."
    );
    expect(fraseBusquedas(0, 0, null, [])).toBe("No se registraron búsquedas en la tienda en el período.");
    expect(fraseConversion(1000, 120, 40, 0.035, "los 30 días anteriores")).toBe(
      "De cada 100 vistas de producto, 4 terminaron en compra (40 compras tras 120 clics en ofertas); en los 30 días anteriores eran 3,5."
    );
    expect(fraseConversion(0, 0, 0, null, "x")).toContain("no se puede medir");
  });

  it("lista con IA: sin uso, con lecturas y con ofertas aplicadas (ahorro con el supuesto de 60 s por fila)", () => {
    expect(fraseListaIA(SIN_IA, "los últimos 30 días")).toContain("Todavía no hay lecturas de listas con IA en los últimos 30 días");
    const uso = { ...SIN_IA, lecturas: 3, filasLeidas: 40, filasReconocidas: 36, aplicaciones: 2, ofertasCreadas: 10, ofertasActualizadas: 20, proveedores: 2 };
    expect(SEGUNDOS_MANUALES_POR_FILA).toBe(60);
    expect(minutosAhorrados(uso)).toBe(30);
    expect(fraseListaIA(uso, "x")).toBe(
      "Se leyeron 3 listas de precios con IA (40 filas); el 90% se reconoció en el catálogo. Se aplicaron 30 ofertas (10 nuevas y 20 actualizadas) sin tipearlas: cerca de 30 minutos de digitación ahorrados."
    );
    expect(fraseListaIA({ ...SIN_IA, lecturas: 1, filasLeidas: 5, filasReconocidas: 5 }, "x")).toBe(
      "Se leyó 1 lista de precios con IA (5 filas); el 100% se reconoció en el catálogo. Aún no se aplicaron ofertas desde esas lecturas."
    );
    expect(fraseListaIA({ ...SIN_IA, aplicaciones: 1, ofertasActualizadas: 1 }, "x")).toBe(
      "Se aplicó 1 oferta (0 nuevas y 1 actualizada) sin tipearlas: cerca de 1 minuto de digitación ahorrado."
    );
  });
});

// Repositorio en memoria: responde segun el rango (actual o anterior) por su fecha de inicio.
function repo(actualDesde: Date): AnalisisRepository & { rangos: RangoMes[] } {
  const rangos: RangoMes[] = [];
  const esActual = (r: RangoMes) => (rangos.push(r), r.desde.getTime() === actualDesde.getTime());
  return {
    rangos,
    async totales(r) { return esActual(r) ? { ordenes: 4, gmv: 400000, comision: 32000 } : { ordenes: 2, gmv: 250000, comision: 20000 }; },
    async montoPorDia(r) { return esActual(r) ? [{ fecha: "2026-12-10", monto: 400000 }] : [{ fecha: "2026-12-03", monto: 250000 }]; },
    async ventasPorCategoria(r) {
      return esActual(r)
        ? [{ categoriaId: 1, nombre: "Lácteos", monto: 300000 }, { categoriaId: 2, nombre: "Bebidas", monto: 100000 }]
        : [{ categoriaId: 2, nombre: "Bebidas", monto: 150000 }, { categoriaId: 9, nombre: "Frutas", monto: 100000 }];
    },
    async topProductos() { return [{ productoId: 7, nombre: "Leche entera", cajas: 20, monto: 200000 }]; },
    async topProveedores() { return [{ proveedorId: 3, nombre: "Andina", skus: 4, ordenes: 3, monto: 300000 }]; },
    async compradores(r) { return esActual(r) ? { total: 3, nuevos: 1 } : { total: 2, nuevos: 2 }; },
    async comunas() { return [{ comunaId: 5, nombre: "Ñuñoa", ordenes: 2, monto: 200000 }]; },
    async eventos(r) {
      return esActual(r)
        ? { vistas: 200, clicks: 40, conversiones: 8, busquedas: 30, sinResultados: 6 }
        : { vistas: 100, clicks: 10, conversiones: 2, busquedas: 0, sinResultados: 0 };
    },
    async terminosSinResultados() { return [{ termino: "levadura", veces: 4 }]; }
  };
}

describe("analisisDescriptivo", () => {
  it("arma el periodo de 7 dias con comparacion, frases, serie alineada y la tarjeta de IA", async () => {
    const p = periodosDeAnalisis("7d", undefined, AHORA);
    const r = repo(p.actual.rango.desde);
    const ia = { ...SIN_IA, lecturas: 2, filasLeidas: 10, filasReconocidas: 8, aplicaciones: 1, ofertasCreadas: 3, ofertasActualizadas: 3, proveedores: 1 };
    const out = await analisisDescriptivo({
      analisisRepository: r,
      usoListaIARepository: { resumen: async (x) => (x.desde.getTime() === p.actual.rango.desde.getTime() ? ia : SIN_IA) },
      ahora: () => AHORA
    })({ periodo: "7d" });

    expect(out).toMatchObject({ periodo: "7d", desde: "2026-12-06", hasta: "2026-12-12", anterior: { desde: "2026-11-29", hasta: "2026-12-05" } });
    expect(out.ventas.gmv).toEqual({ valor: 400000, anterior: 250000, variacionPct: 60 });
    expect(out.ventas.ticketPromedio).toEqual({ valor: 100000, anterior: 125000, variacionPct: -20 });
    expect(out.ventas.frase).toBe("Las ventas subieron 60% respecto a los 7 días anteriores: $400.000 en 4 órdenes, impulsadas por Lácteos (+$300.000).");
    // Frutas vendio antes y ahora no: no aparece en el top, pero cuenta para la comparacion.
    expect(out.categorias.items.map((c) => [c.nombre, c.participacion, c.variacionPct])).toEqual([["Lácteos", 0.75, null], ["Bebidas", 0.25, -33.3]]);
    expect(out.serie).toHaveLength(7);
    expect(out.serie[4]).toEqual({ fecha: "2026-12-10", monto: 400000, fechaAnterior: "2026-12-03", montoAnterior: 250000 });
    expect(out.compradores).toMatchObject({ total: 3, nuevos: 1, recurrentes: 2, totalAnterior: 2 });
    expect(out.busquedas).toMatchObject({ total: 30, sinResultados: 6, tasaSinResultados: 0.2, tasaAnterior: null });
    expect(out.conversion).toMatchObject({ tasa: 0.04, tasaAnterior: 0.02 });
    expect(out.comunas.items[0]).toMatchObject({ nombre: "Ñuñoa", participacion: 0.5 });
    expect(out.listaPreciosIA).toMatchObject({ lecturas: 2, lecturasAnterior: 0, coincidencia: 0.8, minutosAhorrados: 6, segundosPorFila: 60 });
    expect(out.resumen).toHaveLength(3);
    expect(out.resumen[0]).toBe(out.ventas.frase);
  });

  it("mes con dias de mas que el anterior: el dia 31 no tiene par", async () => {
    const p = periodosDeAnalisis("mes", "2026-10", AHORA);
    const out = await analisisDescriptivo({ analisisRepository: repo(p.actual.rango.desde), usoListaIARepository: { resumen: async () => SIN_IA }, ahora: () => AHORA })({
      periodo: "mes",
      mes: "2026-10"
    });
    expect(out.serie).toHaveLength(31);
    expect(out.serie[29]!.fechaAnterior).toBe("2026-09-30");
    expect(out.serie[30]).toMatchObject({ fecha: "2026-10-31", fechaAnterior: null, montoAnterior: 0 });
  });

  it("periodo invalido: 400", async () => {
    const caso = analisisDescriptivo({ analisisRepository: repo(new Date()), usoListaIARepository: { resumen: async () => SIN_IA } });
    await expect(caso({ periodo: "1y" })).rejects.toBeInstanceOf(ErrorAplicacion);
    await expect(caso({ periodo: "mes", mes: "2026-13" })).rejects.toBeInstanceOf(ErrorAplicacion);
  });
});
