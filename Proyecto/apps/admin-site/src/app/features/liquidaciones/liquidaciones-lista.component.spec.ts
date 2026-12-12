import { DOCUMENT } from "@angular/common";
import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { environment } from "../../../environments/environment";
import { CorridaLiquidacion, Liquidacion } from "../../core/models/liquidaciones.models";
import { SessionState } from "../../core/state/session.state";
import { LiquidacionesListaComponent } from "./liquidaciones-lista.component";

const base = environment.apiUrl;
const esLista = (r: { url: string; urlWithParams: string }) => r.urlWithParams.startsWith(`${base}/liquidaciones?`);
const esProveedores = (r: { urlWithParams: string }) => r.urlWithParams.startsWith(`${base}/proveedores?`);
const CORRIDAS = `${base}/liquidaciones/corridas?pagina=1&tamano=10`;

const liq = (p: Partial<Liquidacion> = {}): Liquidacion => ({
  id: 1, proveedorId: 2, proveedorNombre: "Prueba Foods", periodoDesde: "2026-11-09", periodoHasta: "2026-12-12",
  montoBruto: 513020, comision: 33346, montoNeto: 472479, estado: "pendiente", pagadaEn: null,
  tipo: "anticipada", comisionAnticipo: 7195, corridaId: 7, ...p
});
const corrida = (p: Partial<CorridaLiquidacion> = {}): CorridaLiquidacion => ({
  id: 7, tipo: "anticipada", origen: "proveedor", periodoDesde: "2026-11-09", periodoHasta: "2026-12-12", cantidad: 1,
  montoNeto: 472479, creadaPor: null, creadaEn: "2026-12-12T15:00:00Z", correoEnviadoA: "pagos@cotizapp.test",
  correoEnviadoEn: "2026-12-12T15:00:05Z", correoError: null, ...p
});

// 2026-12-12: tipo de liquidacion, comision de anticipo y nominas de pago.
describe("LiquidacionesListaComponent (KAN-123, 2026-12-12)", () => {
  let http: HttpTestingController;
  let f: ComponentFixture<LiquidacionesListaComponent>;

  async function montar() {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionState).iniciar("t", {
      id: "1", nombre: "Admin", email: "admin@cotizapp.test", organizacionId: "1", rol: "admin_general",
      permisos: { liquidar_proveedor: "total" }
    });
    f = TestBed.createComponent(LiquidacionesListaComponent);
    f.detectChanges();
    await f.whenStable();
    http.expectOne(esLista).flush({ items: [liq(), liq({ id: 2, tipo: "semanal", comisionAnticipo: 0, montoNeto: 90000 })], pagina: 1, tamano: 20, total: 2, totalPaginas: 1 });
    http.expectOne(CORRIDAS).flush({ items: [corrida(), corrida({ id: 6, tipo: "semanal", origen: "tarea", cantidad: 3, correoEnviadoA: null, correoError: "SMTP caído" })], pagina: 1, tamano: 10, total: 2, totalPaginas: 1 });
    http.expectOne(esProveedores).flush({ items: [], pagina: 1, tamano: 100, total: 0, totalPaginas: 0 });
    f.detectChanges();
    return f.nativeElement as HTMLElement;
  }
  const texto = (el: Element | null) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

  afterEach(() => http.verify());

  it("la tabla muestra el tipo y la comision de anticipo", async () => {
    const el = await montar();
    const cab = Array.from(el.querySelectorAll(".layout .tabla thead th")).map(texto);
    expect(cab).toContain("Tipo");
    expect(cab).toContain("Comisión anticipo");
    const filas = Array.from(el.querySelectorAll(".layout .tabla tbody tr"));
    expect(texto(filas[0]!.querySelector(".badge.tipo-anticipada"))).toBe("Anticipada");
    expect(texto(filas[0]!)).toContain("7.195");
    expect(texto(filas[1]!.querySelector(".badge.tipo-semanal"))).toBe("Semanal");
  });

  it("Nóminas de pago: origen, estado del correo y Descargar Excel", async () => {
    const el = await montar();
    const filas = Array.from(el.querySelectorAll("[data-testid='tabla-nominas'] tbody tr"));
    expect(filas.length).toBe(2);
    expect(texto(filas[0]!)).toContain("Proveedor");
    expect(texto(filas[0]!)).toContain("Enviado a pagos@cotizapp.test");
    expect(texto(filas[1]!)).toContain("Tarea programada");
    expect(texto(filas[1]!)).toContain("Error al enviar: SMTP caído");

    const doc = TestBed.inject(DOCUMENT);
    const ancla = doc.createElement("a");
    const click = spyOn(ancla, "click");
    spyOn(doc, "createElement").and.returnValue(ancla);
    spyOn(URL, "createObjectURL").and.returnValue("blob:nomina");
    (filas[0]!.querySelector("button") as HTMLButtonElement).click();
    const req = http.expectOne(`${base}/liquidaciones/corridas/7/nomina`);
    expect(req.request.responseType).toBe("blob");
    req.flush(new Blob(["xlsx"]), { headers: { "Content-Disposition": 'attachment; filename="nomina-7.xlsx"' } });
    expect(click).toHaveBeenCalled();
    expect(ancla.download).toBe("nomina-7.xlsx");
  });

  it("filtrar por tipo pone ?tipo= en la URL y en la consulta", async () => {
    await montar();
    f.componentInstance.onTipo("anticipada");
    await f.whenStable();
    const req = http.expectOne(esLista);
    expect(new URL(req.request.urlWithParams, "http://x").searchParams.get("tipo")).toBe("anticipada");
    req.flush({ items: [], pagina: 1, tamano: 20, total: 0, totalPaginas: 0 });
  });

  it("tras Generar liquidaciones con corrida ofrece descargar su Excel", async () => {
    const el = await montar();
    const c = f.componentInstance;
    c.abrirGenerar();
    c.genDesde.set("2026-11-30");
    c.genHasta.set("2026-12-06");
    c.ejecutarGenerar();
    http.expectOne(`${base}/liquidaciones/generar`).flush({
      periodoDesde: "2026-11-30", periodoHasta: "2026-12-06", zonaHoraria: "America/Santiago", creadas: 2,
      montoBruto: 200000, comision: 20000, montoNeto: 180000, liquidaciones: [], errores: [],
      corrida: corrida({ id: 9, tipo: "semanal", origen: "manual", cantidad: 2, montoNeto: 180000 })
    });
    http.expectOne(esLista).flush({ items: [], pagina: 1, tamano: 20, total: 0, totalPaginas: 0 });
    http.expectOne(CORRIDAS).flush({ items: [], pagina: 1, tamano: 10, total: 0, totalPaginas: 0 });
    f.detectChanges();
    const boton = el.querySelector<HTMLButtonElement>("[data-testid='descargar-generada']")!;
    expect(texto(boton)).toBe("Descargar Excel");
    expect(texto(el.querySelector(".descarga-gen"))).toContain("Nómina de pago N° 9");
    const click = spyOn(HTMLAnchorElement.prototype, "click");
    spyOn(URL, "createObjectURL").and.returnValue("blob:nomina-9");
    boton.click();
    http.expectOne(`${base}/liquidaciones/corridas/9/nomina`).flush(new Blob(["xlsx"]));
    expect(click).toHaveBeenCalled();
  });
});
