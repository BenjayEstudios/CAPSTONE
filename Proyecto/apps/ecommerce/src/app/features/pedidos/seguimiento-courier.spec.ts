import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { environment } from "../../../environments/environment";
import { EnvioOrden } from "../../core/models/checkout.models";
import { aplicaSeguimiento, SeguimientoCourierComponent } from "./seguimiento-courier.component";

const API = environment.apiUrl;
const envio = (estado: string, modalidad: "despacho" | "retiro" = "despacho"): EnvioOrden => ({
  id: 21, proveedorId: 3, proveedorNombre: "Valle Central Mayorista", modalidad, plazoHoras: 48, costoDespacho: 5990,
  subtotal: 28920, estado, lineas: [], puntoRetiro: null
});

describe("Seguimiento del courier (KAN-215)", () => {
  let ctrl: HttpTestingController;

  function montar(e: EnvioOrden) {
    TestBed.configureTestingModule({ imports: [SeguimientoCourierComponent], providers: [provideHttpClient(), provideHttpClientTesting()] });
    ctrl = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(SeguimientoCourierComponent);
    f.componentRef.setInput("envio", e);
    f.detectChanges();
    return f;
  }
  const esperar = () => new Promise((r) => setTimeout(r));
  const texto = (el: HTMLElement) => el.textContent!.replace(/\s+/g, " ").trim();

  it("solo aplica a envios de despacho despachados o entregados", () => {
    expect(aplicaSeguimiento({ modalidad: "despacho", estado: "despachado" })).toBeTrue();
    expect(aplicaSeguimiento({ modalidad: "despacho", estado: "entregado" })).toBeTrue();
    expect(aplicaSeguimiento({ modalidad: "despacho", estado: "en_preparacion" })).toBeFalse();
    expect(aplicaSeguimiento({ modalidad: "retiro", estado: "entregado" })).toBeFalse();
    // El detalle dice que no fue por courier: no se consulta (sin 404 en la consola).
    expect(aplicaSeguimiento({ modalidad: "despacho", estado: "entregado", courier: null })).toBeFalse();
    expect(aplicaSeguimiento({ modalidad: "despacho", estado: "despachado", courier: { courier: "SIMULADO", codigoSeguimiento: "SIM-1" } })).toBeTrue();
  });

  it("muestra el estado y el codigo de seguimiento del courier", async () => {
    const f = montar(envio("despachado"));
    ctrl.expectOne(`${API}/ordenes/envios/21/seguimiento`).flush({
      envioId: 21, ordenId: 11, courier: "SIMULADO", codigoSeguimiento: "SIM-ABC-123456", etiquetaUrl: null,
      creadoEn: "2026-12-08T15:00:00Z", estado: "en_transito", detalle: "En transito (simulado)", actualizadoEn: null
    });
    await esperar();
    f.detectChanges();
    expect(texto(f.nativeElement)).toContain("Courier: En tránsito");
    expect(texto(f.nativeElement)).toContain("Código de seguimiento SIM-ABC-123456");
  });

  it("sin envio de courier (404 SIN_ENVIO_COURIER) o con error, no muestra nada", async () => {
    const f = montar(envio("entregado"));
    ctrl.expectOne(`${API}/ordenes/envios/21/seguimiento`).flush(
      { error: { code: "SIN_ENVIO_COURIER", message: "x" } },
      { status: 404, statusText: "Not Found" }
    );
    await esperar();
    f.detectChanges();
    expect(texto(f.nativeElement)).toBe("");
    TestBed.resetTestingModule();
    const g = montar(envio("despachado"));
    ctrl.expectOne(`${API}/ordenes/envios/21/seguimiento`).flush({}, { status: 500, statusText: "x" });
    await esperar();
    g.detectChanges();
    expect(texto(g.nativeElement)).toBe("");
  });

  it("un envio por despachar o de retiro no consulta al courier", () => {
    montar(envio("en_preparacion"));
    ctrl.expectNone(`${API}/ordenes/envios/21/seguimiento`);
    TestBed.resetTestingModule();
    montar(envio("entregado", "retiro"));
    ctrl.expectNone(`${API}/ordenes/envios/21/seguimiento`);
  });
});
