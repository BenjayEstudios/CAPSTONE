import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { environment } from "../../../environments/environment";
import { SessionState } from "../../core/state/session.state";
import { proveedorDePrueba } from "../../core/testing/usuario-de-prueba";
import { PanelProveedorComponent, PESTANAS_PROVEEDOR } from "./panel-proveedor.component";

const API = environment.apiUrl;

// KAN-259: el marco del panel con la empresa activa y en revision.
describe("Marco del panel del proveedor (KAN-101, KAN-259)", () => {
  let ctrl: HttpTestingController;

  function montar(estado: "activa" | "en_revision") {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [PanelProveedorComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    ctrl = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionState).iniciar("jwt", proveedorDePrueba(estado));
    const f = TestBed.createComponent(PanelProveedorComponent);
    f.detectChanges();
    return f;
  }
  const texto = (el: Element | null) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
  const pestanas = (el: HTMLElement) => Array.from(el.querySelectorAll(".pestanas a")).map((a) => texto(a));

  afterEach(() => {
    // 2026-12-12: con la empresa activa, el badge de Ordenes consulta el resumen de ventas.
    ctrl.match(`${API}/proveedor/ventas/resumen`);
    ctrl.verify();
    localStorage.clear();
  });

  it("en revision: banner, solo Documentos y Perfil de empresa, y sin llamar a /alertas/proveedor", () => {
    const f = montar("en_revision");
    const el = f.nativeElement as HTMLElement;
    ctrl.expectNone(`${API}/alertas/proveedor`);
    const banner = el.querySelector("[data-testid='banner-revision']");
    expect(banner).not.toBeNull();
    expect(texto(banner)).toContain("Cuenta en revisión");
    expect(texto(banner)).toContain("tres documentos");
    expect(pestanas(el)).toEqual(["Documentos", "Perfil de empresa"]);
    expect(texto(el)).not.toContain("Asignarme un producto");
    expect(texto(el.querySelector(".franja"))).toContain("Cuenta en revisión");
  });

  it("activa: todas las pestañas, sin banner, y la insignia sale de las alertas", async () => {
    const f = montar("activa");
    const el = f.nativeElement as HTMLElement;
    ctrl.expectOne(`${API}/alertas/proveedor`).flush({ documentos: [], stockBajo: [], porCobrar: {}, enviosPorDespachar: 0, ofertas: {} });
    ctrl.expectOne(`${API}/proveedor/ventas/resumen`).flush({ porDespachar: 3, enPreparacion: 1, pendientes: 4, ultima: null });
    await f.whenStable();
    f.detectChanges();
    expect(el.querySelector("[data-testid='banner-revision']")).toBeNull();
    expect(pestanas(el).length).toBe(PESTANAS_PROVEEDOR.length);
    // Badge de Ordenes con las ordenes por preparar (2026-12-12).
    expect(el.querySelector(".pestanas .badge-numero")!.getAttribute("aria-label")).toBe("3 órdenes por preparar");
    expect(texto(el)).toContain("Asignarme un producto");
  });

  it("Revisar si ya esta aprobada: refresca /auth/me y, si la aprobaron, abre el panel completo", async () => {
    const f = montar("en_revision");
    const nav = spyOn(TestBed.inject(Router), "navigateByUrl").and.resolveTo(true);
    const c = f.componentInstance;

    // Sigue en revision: lo dice y no navega.
    let p = c.revisarEstado();
    ctrl.expectOne(`${API}/auth/me`).flush(proveedorDePrueba("en_revision"));
    await p;
    f.detectChanges();
    expect(texto(f.nativeElement.querySelector(".aviso-revision"))).toContain("sigue en revisión");
    expect(nav).not.toHaveBeenCalled();

    // Aprobada: pestañas completas y vuelve al inicio del panel.
    p = c.revisarEstado();
    ctrl.expectOne(`${API}/auth/me`).flush(proveedorDePrueba("activa"));
    await p;
    ctrl.expectOne(`${API}/alertas/proveedor`).flush({ documentos: [], stockBajo: [], porCobrar: {}, enviosPorDespachar: 0, ofertas: {} });
    f.detectChanges();
    expect(nav).toHaveBeenCalledWith("/proveedor");
    expect(pestanas(f.nativeElement).length).toBe(PESTANAS_PROVEEDOR.length);
    expect(f.nativeElement.querySelector("[data-testid='banner-revision']")).toBeNull();
  });
});
