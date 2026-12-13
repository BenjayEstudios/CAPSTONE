import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { SessionState } from "../../core/state/session.state";
import { ShellComponent } from "./shell.component";

// Aviso de seccion sin permiso: permisoGuard devuelve al inicio con
// ?sinPermiso=<seccion> y el shell lo dice en vez de redirigir en silencio.
describe("ShellComponent", () => {
  async function montar(url: string) {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [provideRouter([{ path: "dashboard", children: [] }]), provideHttpClient(), provideHttpClientTesting()]
    });
    TestBed.inject(SessionState).iniciar("t", {
      id: "2", nombre: "Editor de Catálogo", email: "e@x.cl", organizacionId: "1", rol: "editor_catalogo",
      permisos: { crear_producto: "total", ver_auditoria: "parcial" }
    });
    await TestBed.inject(Router).navigateByUrl(url);
    const f = TestBed.createComponent(ShellComponent);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  afterEach(() => localStorage.clear());

  it("nombra la seccion sin permiso y el aviso se puede cerrar", async () => {
    const f = await montar("/dashboard?sinPermiso=ordenes");
    const aviso = f.nativeElement.querySelector(".aviso-sin-permiso") as HTMLElement;
    expect(aviso).not.toBeNull();
    expect(aviso.getAttribute("role")).toBe("alert");
    expect(aviso.textContent).toContain("No tienes permiso para entrar a «Órdenes»");

    (f.nativeElement.querySelector(".cerrar-aviso") as HTMLButtonElement).click();
    await f.whenStable();
    f.detectChanges();
    expect(TestBed.inject(Router).url).toBe("/dashboard");
    expect(f.nativeElement.querySelector(".aviso-sin-permiso")).toBeNull();
  });

  it("sin el parametro no hay aviso; una seccion desconocida se nombra en generico", async () => {
    let f = await montar("/dashboard");
    expect(f.nativeElement.querySelector(".aviso-sin-permiso")).toBeNull();
    TestBed.resetTestingModule();
    f = await montar("/dashboard?sinPermiso=otra");
    expect(f.nativeElement.querySelector(".aviso-sin-permiso").textContent).toContain("«esa sección»");
  });
});

// Contadores de pendientes en el menu (2026-12-12).
describe("ShellComponent: pendientes en el menu", () => {
  afterEach(() => localStorage.clear());

  it("muestra el badge solo donde hay pendientes, con nombre accesible", async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [provideRouter([{ path: "dashboard", children: [] }]), provideHttpClient(), provideHttpClientTesting()]
    });
    TestBed.inject(SessionState).iniciar("t", {
      id: "1", nombre: "Admin", email: "a@x.cl", organizacionId: "1", rol: "admin_general",
      permisos: { aprobar_proveedor: "total", ver_todas_ordenes: "total", emitir_reembolso: "total", liquidar_proveedor: "total" }
    });
    await TestBed.inject(Router).navigateByUrl("/dashboard");
    const f = TestBed.createComponent(ShellComponent);
    f.detectChanges();
    await new Promise((r) => setTimeout(r, 20)); // el primer pedido sale con timer(0), fuera de la zona
    const http = TestBed.inject(HttpTestingController);
    const reqs = http.match((r) => r.url.endsWith("/admin/pendientes"));
    expect(reqs.length).toBeGreaterThan(0);
    reqs[0]!.flush({ moderacion: 3, proveedores: 0, ordenes: 1, reembolsos: 120 });
    f.detectChanges();
    const badges = Array.from(f.nativeElement.querySelectorAll(".badge-pendientes") as NodeListOf<HTMLElement>).map((b) => (b as HTMLElement).textContent?.trim());
    expect(badges).toEqual(["3", "1", "99+"]);
    const moderacion = Array.from(f.nativeElement.querySelectorAll(".menu a") as NodeListOf<HTMLElement>).find((a) => (a as HTMLElement).textContent?.includes("Moderación")) as HTMLElement;
    expect(moderacion.getAttribute("aria-label")).toBe("Moderación, 3 casos abiertos");
    const proveedores = Array.from(f.nativeElement.querySelectorAll(".menu a") as NodeListOf<HTMLElement>).find((a) => (a as HTMLElement).textContent?.includes("Proveedores")) as HTMLElement;
    expect(proveedores.getAttribute("aria-label")).toBeNull();
    f.destroy();
  });

  it("Liquidaciones suma las liquidaciones por pagar y las solicitudes de anticipo, y las nombra por separado", async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [provideRouter([{ path: "dashboard", children: [] }]), provideHttpClient(), provideHttpClientTesting()]
    });
    TestBed.inject(SessionState).iniciar("t", {
      id: "1", nombre: "Admin", email: "a@x.cl", organizacionId: "1", rol: "admin_general", permisos: { liquidar_proveedor: "total" }
    });
    await TestBed.inject(Router).navigateByUrl("/dashboard");
    const f = TestBed.createComponent(ShellComponent);
    f.detectChanges();
    await new Promise((r) => setTimeout(r, 20));
    const http = TestBed.inject(HttpTestingController);
    const reqs = http.match((r) => r.url.endsWith("/admin/pendientes"));
    reqs[0]!.flush({ liquidaciones: 3, anticipos: 2 });
    f.detectChanges();
    const enlace = () => Array.from(f.nativeElement.querySelectorAll(".menu a") as NodeListOf<HTMLElement>).find((a) => a.textContent?.includes("Liquidaciones"))!;
    expect(enlace().querySelector(".badge-pendientes")!.textContent!.trim()).toBe("5");
    expect(enlace().getAttribute("aria-label")).toBe("Liquidaciones, 3 liquidaciones por pagar y 2 solicitudes de anticipo");

    f.componentInstance["pendientes"].conteos.set({ liquidaciones: 0, anticipos: 1 });
    f.detectChanges();
    expect(enlace().querySelector(".badge-pendientes")!.textContent!.trim()).toBe("1");
    expect(enlace().getAttribute("aria-label")).toBe("Liquidaciones, 1 solicitud de anticipo");
    f.destroy();
  });
});
