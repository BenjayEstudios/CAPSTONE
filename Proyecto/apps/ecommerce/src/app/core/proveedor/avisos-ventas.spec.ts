import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { environment } from "../../../environments/environment";
import { AvisoNuevaVentaComponent } from "../../features/proveedor/aviso-nueva-venta.component";
import { SessionState } from "../state/session.state";
import { proveedorDePrueba, usuarioDePrueba } from "../testing/usuario-de-prueba";
import { AvisosVentasService, claveUltimaVista, INTERVALO_AVISOS_VENTAS_MS, textoBadgeVentas } from "./avisos-ventas.service";
import { ResumenVentas } from "./ventas-proveedor.service";

const API = environment.apiUrl;
const URL_RESUMEN = `${API}/proveedor/ventas/resumen`;

const resumen = (envioId: number | null, porDespachar = 2): ResumenVentas => ({
  porDespachar,
  enPreparacion: 1,
  pendientes: porDespachar + 1,
  ultima: envioId === null ? null : { envioId, ordenId: 100 + envioId, folio: `CM-${90000 + envioId}`, cliente: "El Fogón", fecha: "2026-12-12T12:00:00Z" }
});

// Badge de Ordenes y aviso de nueva orden (2026-12-12): polling liviano a GET /proveedor/ventas/resumen.
describe("Avisos de ventas del proveedor (badge y nueva orden)", () => {
  let ctrl: HttpTestingController;
  const esperar = () => new Promise((r) => setTimeout(r));

  function preparar(intervalo = 60_000) {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [AvisoNuevaVentaComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: INTERVALO_AVISOS_VENTAS_MS, useValue: intervalo }]
    });
    ctrl = TestBed.inject(HttpTestingController);
    return { session: TestBed.inject(SessionState), servicio: TestBed.inject(AvisosVentasService) };
  }

  afterEach(() => {
    ctrl.verify();
    localStorage.clear();
  });

  it("un comprador o un proveedor en revisión no consultan nada", () => {
    const { session } = preparar();
    session.iniciar("jwt", usuarioDePrueba());
    TestBed.flushEffects();
    ctrl.expectNone(URL_RESUMEN);
    session.iniciar("jwt", proveedorDePrueba("en_revision"));
    TestBed.flushEffects();
    ctrl.expectNone(URL_RESUMEN);
  });

  it("la primera consulta fija el badge y la referencia, sin avisar; una venta nueva después sí avisa", async () => {
    const { session, servicio } = preparar();
    session.iniciar("jwt", proveedorDePrueba("activa"));
    TestBed.flushEffects();
    ctrl.expectOne(URL_RESUMEN).flush(resumen(40));
    await esperar();
    expect(servicio.porPreparar()).toBe(2);
    expect(servicio.aviso()).toBeNull();
    const org = proveedorDePrueba("activa").organizacion.id;
    expect(localStorage.getItem(claveUltimaVista(org))).toBe("40");

    void servicio.refrescar();
    ctrl.expectOne(URL_RESUMEN).flush(resumen(41, 3));
    await esperar();
    expect(servicio.porPreparar()).toBe(3);
    expect(servicio.aviso()).toEqual({ envioId: 41, folio: "CM-90041", cliente: "El Fogón", nuevas: 1 });
    expect(localStorage.getItem(claveUltimaVista(org))).toBe("41");

    // La misma venta no vuelve a avisar.
    servicio.cerrarAviso();
    void servicio.refrescar();
    ctrl.expectOne(URL_RESUMEN).flush(resumen(41, 3));
    await esperar();
    expect(servicio.aviso()).toBeNull();
  });

  it("al recargar no repite el aviso de una venta ya vista; al salir limpia el badge", async () => {
    const { session, servicio } = preparar();
    localStorage.setItem(claveUltimaVista(proveedorDePrueba("activa").organizacion.id), "41");
    session.iniciar("jwt", proveedorDePrueba("activa"));
    TestBed.flushEffects();
    ctrl.expectOne(URL_RESUMEN).flush(resumen(41));
    await esperar();
    expect(servicio.aviso()).toBeNull();
    session.limpiar();
    TestBed.flushEffects();
    expect(servicio.porPreparar()).toBe(0);
  });

  it("consulta otra vez en cada intervalo", async () => {
    const { session } = preparar(30);
    session.iniciar("jwt", proveedorDePrueba("activa"));
    TestBed.flushEffects();
    ctrl.expectOne(URL_RESUMEN).flush(resumen(1));
    await new Promise((r) => setTimeout(r, 60));
    expect(ctrl.match(URL_RESUMEN).length).toBeGreaterThan(0);
    session.limpiar();
    TestBed.flushEffects();
  });

  it("el aviso se anuncia, abre la orden y se cierra", async () => {
    const { servicio } = preparar();
    const f = TestBed.createComponent(AvisoNuevaVentaComponent);
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(el.querySelector("[data-testid='aviso-nueva-venta']")).toBeNull();
    expect(el.querySelector("[role='status']")).not.toBeNull();
    servicio.aviso.set({ envioId: 41, folio: "CM-90041", cliente: "El Fogón", nuevas: 1 });
    f.detectChanges();
    expect(el.textContent).toContain("Nueva orden");
    expect(el.textContent).toContain("CM-90041");
    const nav = spyOn(TestBed.inject(Router), "navigate").and.resolveTo(true);
    el.querySelector<HTMLButtonElement>(".btn-primary")!.click();
    expect(nav).toHaveBeenCalledWith(["/proveedor/ventas", 41]);
    expect(servicio.aviso()).toBeNull();
  });

  it("texto del badge", () => {
    preparar();
    expect(textoBadgeVentas(1)).toBe("1 orden por preparar");
    expect(textoBadgeVentas(3)).toBe("3 órdenes por preparar");
  });
});
