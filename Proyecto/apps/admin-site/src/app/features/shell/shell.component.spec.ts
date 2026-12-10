import { provideHttpClient } from "@angular/common/http";
import { provideHttpClientTesting } from "@angular/common/http/testing";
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
