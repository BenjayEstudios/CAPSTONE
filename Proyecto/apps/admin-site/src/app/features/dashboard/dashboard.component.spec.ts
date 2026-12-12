import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { environment } from "../../../environments/environment";
import { KpisDashboard, ResumenDashboard } from "../../core/models/dashboard.models";
import { SessionState } from "../../core/state/session.state";
import { DashboardComponent } from "./dashboard.component";

const base = environment.apiUrl;
const kpi = { valor: 0, anterior: 0, variacionPct: null };
const resumen: ResumenDashboard = {
  mes: "2026-10",
  mesAnterior: "2026-09",
  kpis: { ordenes: kpi, montoTransado: kpi, comision: kpi, proveedoresActivos: kpi },
  semanas: [],
  proveedoresPorVolumen: [],
  saludCatalogo: { sinImagen: 0, sinOfertas: 0, duplicadas: 0, detalle: [] }
};
const kpis: KpisDashboard = {
  mes: "2026-10",
  ventas: { ordenesPagadas: 4, gmv: 400000, ticketPromedio: 100000, comisiones: 32000, proveedoresConVentas: 2, clientesConCompras: 3 },
  embudo: { vistas: 200, clicks: 40, conversiones: 5, tasaClick: 0.2, tasaConversion: 0.125, tasaVistaConversion: 0.025, tasaVistaOrden: 0.02 },
  busquedas: { total: 50, sinResultados: 10, tasaSinResultados: 0.2, terminos: [{ termino: "levadura", veces: 6 }] }
};

describe("DashboardComponent: conversion real y busquedas sin resultado (KAN-220)", () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionState).iniciar("t", {
      id: "1", nombre: "Admin", email: "admin@cotizapp.test", organizacionId: "1", rol: "admin_general",
      permisos: { ver_todas_ordenes: "total", crear_producto: "total" }
    });
  });
  afterEach(() => {
    // El analisis descriptivo (2026-12-12) se pide aparte; aqui no se prueba (ver analisis-descriptivo.component.spec.ts).
    http.match((r) => r.url.startsWith(`${base}/dashboard/analisis`));
    http.verify();
  });

  it("pide los KPIs del mes del resumen y muestra el embudo y los terminos sin resultado", () => {
    const fixture = TestBed.createComponent(DashboardComponent);
    http.expectOne(`${base}/dashboard/resumen`).flush(resumen);
    http.expectOne((r) => r.url.startsWith(`${base}/estadisticas/plataforma`)).flush({}, { status: 500, statusText: "x" });
    http.expectOne(`${base}/dashboard/kpis?mes=2026-10`).flush(kpis);
    fixture.detectChanges();
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? "";
    expect(texto).toContain("Embudo de conversión");
    expect(texto).toContain("Compras tras un clic");
    expect(texto).toContain("2,5 %");
    expect(texto).toContain("12,5 % de los clics");
    expect(texto).toContain("Búsquedas sin resultado");
    expect(texto).toContain("levadura");
  });

  it("un error en los KPIs no tumba el resto del dashboard y se puede reintentar", () => {
    const fixture = TestBed.createComponent(DashboardComponent);
    http.expectOne(`${base}/dashboard/resumen`).flush(resumen);
    http.expectOne((r) => r.url.startsWith(`${base}/estadisticas/plataforma`)).flush({}, { status: 500, statusText: "x" });
    http.expectOne(`${base}/dashboard/kpis?mes=2026-10`).flush({}, { status: 403, statusText: "Forbidden" });
    expect(fixture.componentInstance.errorKpis()).toContain("permiso");
    expect(fixture.componentInstance.resumen()).not.toBeNull();
    fixture.componentInstance.cargarKpis();
    http.expectOne(`${base}/dashboard/kpis?mes=2026-10`).flush(kpis);
    expect(fixture.componentInstance.errorKpis()).toBeNull();
  });
});
