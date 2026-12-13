import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { environment } from "../../../environments/environment";
import { AnalisisDescriptivo } from "../../core/models/dashboard.models";
import { AnalisisDescriptivoComponent } from "./analisis-descriptivo.component";

const base = environment.apiUrl;
const k = (valor: number, anterior: number, variacionPct: number | null) => ({ valor, anterior, variacionPct });

function analisis(p: Partial<AnalisisDescriptivo> = {}): AnalisisDescriptivo {
  return {
    periodo: "30d",
    desde: "2026-11-13",
    hasta: "2026-12-12",
    anterior: { desde: "2026-10-14", hasta: "2026-11-12" },
    etiqueta: "los últimos 30 días",
    etiquetaAnterior: "los 30 días anteriores",
    resumen: ["Las ventas subieron 12% respecto a los 30 días anteriores, impulsadas por Lácteos.", "Compraron 3 empresas."],
    ventas: { gmv: k(560000, 500000, 12), ordenes: k(4, 4, 0), ticketPromedio: k(140000, 125000, 12), comision: k(44800, 40000, 12), frase: "Las ventas subieron 12%." },
    serie: [
      { fecha: "2026-12-11", monto: 0, fechaAnterior: "2026-11-11", montoAnterior: 50000 },
      { fecha: "2026-12-12", monto: 560000, fechaAnterior: "2026-11-12", montoAnterior: 450000 }
    ],
    categorias: { items: [{ categoriaId: 1, nombre: "Lácteos", monto: 400000, anterior: 300000, variacionPct: 33.3, participacion: 0.71 }], frase: "Lácteos fue la categoría con más ventas." },
    productos: { items: [{ productoId: 7, nombre: "Leche entera", cajas: 20, monto: 200000 }], frase: "El producto más vendido fue Leche entera." },
    proveedores: { items: [{ proveedorId: 3, nombre: "Andina", ordenes: 3, monto: 300000, participacion: 0.54 }], frase: "Andina lideró." },
    compradores: { total: 3, nuevos: 1, recurrentes: 2, totalAnterior: 2, frase: "Compraron 3 empresas." },
    busquedas: { total: 50, sinResultados: 9, tasaSinResultados: 0.18, tasaAnterior: 0.1, terminos: [{ termino: "levadura", veces: 3 }], frase: "El 18% no encontró productos." },
    conversion: { vistas: 1000, clicks: 120, conversiones: 40, tasa: 0.04, tasaAnterior: 0.035, frase: "De cada 100 vistas, 4 terminaron en compra." },
    comunas: { items: [{ comunaId: 5, nombre: "Ñuñoa", ordenes: 2, monto: 200000, participacion: 0.5 }], frase: "Ñuñoa concentró la mayor demanda." },
    listaPreciosIA: {
      lecturas: 3, lecturasAnterior: 0, filasLeidas: 40, filasReconocidas: 36, coincidencia: 0.9, aplicaciones: 2, ofertasCreadas: 10,
      ofertasActualizadas: 20, proveedores: 2, segundosPorFila: 60, minutosAhorrados: 30, frase: "Se leyeron 3 listas de precios con IA."
    },
    ...p
  };
}

describe("AnalisisDescriptivoComponent (BI descriptivo)", () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it("pide los ultimos 30 dias y muestra lo esencial, los KPIs con variacion, las frases y la tarjeta de IA", () => {
    const fixture = TestBed.createComponent(AnalisisDescriptivoComponent);
    http.expectOne(`${base}/dashboard/analisis?periodo=30d`).flush(analisis());
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const texto = el.textContent ?? "";
    expect(texto).toContain("¿qué ha sucedido?");
    expect(texto).toContain("Lo esencial de los últimos 30 días");
    expect(texto).toContain("impulsadas por Lácteos");
    expect(texto).toContain("Ventas (GMV)");
    expect(texto).toContain("+12 %");
    expect(texto).toContain("Leche entera");
    expect(texto).toContain("«levadura»");
    expect(texto).toContain("Ñuñoa");
    // Sin sello que anuncie la tarjeta (12-12): solo su titulo descriptivo.
    expect(texto).not.toContain("Tecnología emergente");
    expect(texto).toContain("Lectura de listas de precios con IA");
    expect(texto).toContain("≈ 30 min");
    expect(texto).toContain("60 s por oferta");
    expect(el.querySelector('[role="meter"]')?.getAttribute("aria-valuenow")).toBe("90");
    expect(el.querySelector(".segmentada")?.getAttribute("aria-label")).toContain("1 empresas nuevas y 2 recurrentes");
    expect(el.querySelector('button[aria-pressed="true"]')?.textContent?.trim()).toBe("30 días");
  });

  it("cambiar a 7 dias y a mes pide el periodo nuevo (el mes con su parametro)", () => {
    const fixture = TestBed.createComponent(AnalisisDescriptivoComponent);
    http.expectOne(`${base}/dashboard/analisis?periodo=30d`).flush(analisis());
    const c = fixture.componentInstance;
    c.elegirPeriodo("7d");
    http.expectOne(`${base}/dashboard/analisis?periodo=7d`).flush(analisis({ periodo: "7d" }));
    c.elegirPeriodo("mes");
    http.expectOne((r) => r.url.startsWith(`${base}/dashboard/analisis?periodo=mes&mes=`)).flush(analisis({ periodo: "mes" }));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector("#a-mes")).not.toBeNull();
    c.onMes("2026-10");
    http.expectOne(`${base}/dashboard/analisis?periodo=mes&mes=2026-10`).flush(analisis({ periodo: "mes" }));
    c.elegirPeriodo("mes");
    http.expectNone((r) => r.url.startsWith(`${base}/dashboard/analisis`));
  });

  it("el grafico se recorre con el teclado y muestra el detalle del dia; la tabla alternativa se abre con su boton", () => {
    const fixture = TestBed.createComponent(AnalisisDescriptivoComponent);
    http.expectOne(`${base}/dashboard/analisis?periodo=30d`).flush(analisis());
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const svg = el.querySelector("svg.grafico") as SVGElement;
    expect(svg.getAttribute("tabindex")).toBe("0");
    svg.dispatchEvent(new KeyboardEvent("keydown", { key: "End" }));
    fixture.detectChanges();
    const detalle = el.querySelector(".detalle-flotante")?.textContent ?? "";
    expect(detalle).toContain("12 dic");
    expect(detalle).toContain("$560.000");
    expect(detalle).toContain("12 nov: $450.000");
    svg.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    fixture.detectChanges();
    expect(el.querySelector(".detalle-flotante")).toBeNull();

    expect(el.querySelector("#tabla-serie")).toBeNull();
    (el.querySelector(".btn-tabla") as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelectorAll("#tabla-serie tbody tr").length).toBe(2);
  });

  it("sin datos muestra las frases de vacio; un error se puede reintentar", () => {
    const fixture = TestBed.createComponent(AnalisisDescriptivoComponent);
    http.expectOne(`${base}/dashboard/analisis?periodo=30d`).flush({}, { status: 500, statusText: "x" });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')).not.toBeNull();
    fixture.componentInstance.cargar();
    const vacio = analisis({
      categorias: { items: [], frase: "No hubo ventas por categoría en el período." },
      compradores: { total: 0, nuevos: 0, recurrentes: 0, totalAnterior: 0, frase: "No hubo empresas con órdenes pagadas en el período." }
    });
    http.expectOne(`${base}/dashboard/analisis?periodo=30d`).flush(vacio);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.error()).toBeNull();
    expect(el.textContent).toContain("No hubo ventas por categoría en el período.");
    expect(el.querySelector(".segmentada")).toBeNull();
  });
});
