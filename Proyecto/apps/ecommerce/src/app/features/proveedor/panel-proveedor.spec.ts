import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { Component } from "@angular/core";
import { provideRouter, Router } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { proveedorEnRevisionGuard } from "../../core/auth/guards";
import { UsuarioSesion } from "../../core/models/auth.models";
import { DocumentoExigido } from "../../core/proveedor/panel-proveedor.service";
import { environment } from "../../../environments/environment";
import { SessionState } from "../../core/state/session.state";
import { proveedorDePrueba } from "../../core/testing/usuario-de-prueba";
import { DashboardProveedorComponent } from "./dashboard.component";
import { PanelProveedorComponent, PESTANAS_PROVEEDOR } from "./panel-proveedor.component";

const API = environment.apiUrl;

/** 2026-12-12 (hd-10): proveedor con la empresa suspendida (el admin rechazo la solicitud). */
function proveedorSuspendido(): UsuarioSesion {
  const u = proveedorDePrueba("activa");
  return { ...u, organizacion: { ...u.organizacion, estado: "suspendida" } };
}

const doc = (tipo: DocumentoExigido["tipo"], nombre: string, revision: DocumentoExigido["revision"]): DocumentoExigido => ({
  tipo, nombre, requiereVencimiento: false, estado: "al_dia", revision, anteriores: 0,
  actual: revision === "sin_subir" ? null : { id: 1, url: "", venceEn: null, vigencia: "al_dia", diasParaVencer: null, revisionEstado: revision as "aprobado", motivoRechazo: null, revisadoEn: null }
});
const DOCS_REVISION = [
  doc("inicio_actividades", "Inicio de actividades", "rechazado"),
  doc("resolucion_sanitaria", "Resolución sanitaria", "aprobado"),
  doc("vigencia", "Certificado de vigencia", "pendiente")
];

@Component({ standalone: true, template: "<p>Órdenes</p>" })
class OrdenesFalsasComponent {}

// KAN-259: el marco del panel con la empresa activa y en revision.
describe("Marco del panel del proveedor (KAN-101, KAN-259)", () => {
  let ctrl: HttpTestingController;

  function montar(estado: "activa" | "en_revision" | "suspendida") {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [PanelProveedorComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    ctrl = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionState).iniciar("jwt", estado === "suspendida" ? proveedorSuspendido() : proveedorDePrueba(estado));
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

  it("en revision: banner, solo Documentos y Perfil de empresa, y sin llamar a /alertas/proveedor", async () => {
    const f = montar("en_revision");
    const el = f.nativeElement as HTMLElement;
    ctrl.expectNone(`${API}/alertas/proveedor`);
    ctrl.expectOne(`${API}/proveedor/documentos`).flush({ items: DOCS_REVISION, resumen: { aprobados: 1, pendientes: 1, rechazados: 1, sinSubir: 0, completo: false } });
    await f.whenStable();
    f.detectChanges();
    const banner = el.querySelector("[data-testid='banner-revision']");
    expect(banner).not.toBeNull();
    expect(texto(banner)).toContain("Cuenta en revisión");
    expect(texto(banner)).toContain("tres documentos");
    expect(pestanas(el)).toEqual(["Documentos", "Perfil de empresa"]);
    expect(texto(el)).not.toContain("Asignarme un producto");
    expect(texto(el.querySelector(".franja"))).toContain("Cuenta en revisión");
    // 2026-12-12: el banner muestra el progreso de los tres documentos.
    const progreso = el.querySelector("[data-testid='progreso-documentos']");
    expect(texto(progreso)).toContain("1 de 3 documentos aprobados");
    expect(Array.from(progreso!.querySelectorAll(".lista-docs li")).map((li) => texto(li))).toEqual([
      "Inicio de actividades Rechazado",
      "Resolución sanitaria Aprobado",
      "Certificado de vigencia En revisión"
    ]);
    expect(texto(banner)).toContain("inicio de actividades, resolución sanitaria y certificado de vigencia");
    expect(texto(banner)).not.toContain("carpeta tributaria");
  });

  it("hd-10: con la empresa suspendida muestra el aviso, sin pestañas ni outlet y sin pedir nada a la API", async () => {
    const f = montar("suspendida");
    const el = f.nativeElement as HTMLElement;
    ctrl.expectNone(`${API}/alertas/proveedor`);
    ctrl.expectNone(`${API}/proveedor/documentos`);
    const aviso = el.querySelector("[data-testid='aviso-suspendida']");
    expect(aviso).not.toBeNull();
    expect(texto(aviso)).toContain("Cuenta suspendida");
    expect(texto(aviso)).toContain("escríbenos para revisarla");
    expect(el.querySelector(".pestanas")).toBeNull();
    expect(el.querySelector("router-outlet")).toBeNull();
    expect(el.querySelector("[data-testid='banner-revision']")).toBeNull();
    expect(texto(el)).not.toContain("Asignarme un producto");
    expect(texto(el.querySelector(".franja"))).toContain("Cuenta suspendida");

    // Revisar el estado: sigue suspendida.
    const p = f.componentInstance.revisarEstado();
    ctrl.expectOne(`${API}/auth/me`).flush(proveedorSuspendido());
    await p;
    f.detectChanges();
    expect(texto(el.querySelector(".aviso-revision"))).toContain("sigue suspendida");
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

    ctrl.expectOne(`${API}/proveedor/documentos`).flush({ items: DOCS_REVISION });

    // Sigue en revision: lo dice, actualiza el progreso y no navega.
    let p = c.revisarEstado();
    ctrl.expectOne(`${API}/auth/me`).flush(proveedorDePrueba("en_revision"));
    await p;
    ctrl.expectOne(`${API}/proveedor/documentos`).flush({ items: DOCS_REVISION });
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

// hd-10: con el router real, el panel de un proveedor suspendido no crea el
// dashboard ni deja entrar a otras pestañas (el guard las devuelve al inicio).
describe("Panel del proveedor suspendido con el router (hd-10)", () => {
  let ctrl: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          {
            path: "proveedor",
            component: PanelProveedorComponent,
            canActivateChild: [proveedorEnRevisionGuard],
            children: [
              { path: "", pathMatch: "full", component: DashboardProveedorComponent },
              { path: "ventas", component: OrdenesFalsasComponent }
            ]
          }
        ])
      ]
    });
    ctrl = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionState).iniciar("jwt", proveedorSuspendido());
  });

  afterEach(() => {
    ctrl.verify();
    localStorage.clear();
  });

  it("muestra el aviso, no renderiza el dashboard ni llama a /alertas/proveedor, y /proveedor/ventas vuelve a /proveedor", async () => {
    const h = await RouterTestingHarness.create();
    await h.navigateByUrl("/proveedor");
    const el = h.routeNativeElement!;
    expect(el.querySelector("[data-testid='aviso-suspendida']")).not.toBeNull();
    expect(el.querySelector("app-dashboard-proveedor")).toBeNull();
    ctrl.expectNone(`${API}/alertas/proveedor`);
    ctrl.expectNone((r) => r.url.includes("/estadisticas/proveedor/ventas"));

    await h.navigateByUrl("/proveedor/ventas");
    expect(TestBed.inject(Router).url).toBe("/proveedor");
    expect(h.routeNativeElement!.textContent).not.toContain("Órdenes");
    expect(h.routeNativeElement!.querySelector("[data-testid='aviso-suspendida']")).not.toBeNull();
  });
});
