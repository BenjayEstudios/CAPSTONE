import { provideHttpClient, withInterceptors } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { environment } from "../../../environments/environment";
import { authInterceptor } from "../../core/auth/auth.interceptor";
import { RestablecerClaveComponent } from "./restablecer-clave.component";

@Component({ standalone: true, template: "login" })
class LoginFalsoComponent {}

describe("RestablecerClaveComponent", () => {
  let ctrl: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: "restablecer-clave", component: RestablecerClaveComponent },
          { path: "recuperar-clave", component: LoginFalsoComponent },
          { path: "login", component: LoginFalsoComponent }
        ]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting()
      ]
    });
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    ctrl.verify();
    localStorage.clear();
  });

  async function abrir(url = "/restablecer-clave?token=tok-123") {
    const harness = await RouterTestingHarness.create();
    const c = await harness.navigateByUrl(url, RestablecerClaveComponent);
    harness.detectChanges();
    return { harness, c, el: harness.routeNativeElement as HTMLElement };
  }

  it("muestra el indicador de requisitos y el ojito en ambos campos", async () => {
    const { el } = await abrir();
    expect(el.querySelectorAll("app-requisitos-clave li").length).toBe(5);
    expect(el.querySelectorAll("button.campo-clave-ojito").length).toBe(2);
  });

  it("no envía si las contraseñas no coinciden o no cumplen la política", async () => {
    const { c } = await abrir();
    c.form.setValue({ clave: "Cotizapp#2026", confirmar: "Cotizapp#2027" });
    await c.enviar();
    c.form.setValue({ clave: "corta", confirmar: "corta" });
    await c.enviar();
    ctrl.expectNone(`${environment.apiUrl}/auth/restablecer`);
  });

  it("éxito: POST /auth/restablecer y vuelve al login con aviso", async () => {
    const { c } = await abrir();
    c.form.setValue({ clave: "Cotizapp#2026", confirmar: "Cotizapp#2026" });
    const p = c.enviar();
    const req = ctrl.expectOne(`${environment.apiUrl}/auth/restablecer`);
    expect(req.request.body).toEqual({ token: "tok-123", clave: "Cotizapp#2026" });
    req.flush({ ok: true });
    await p;
    expect(TestBed.inject(Router).url).toBe("/login?motivo=clave-actualizada");
  });

  it("ENLACE_INVALIDO muestra el mensaje y el enlace para pedir uno nuevo", async () => {
    const { harness, c, el } = await abrir();
    c.form.setValue({ clave: "Cotizapp#2026", confirmar: "Cotizapp#2026" });
    const p = c.enviar();
    ctrl
      .expectOne(`${environment.apiUrl}/auth/restablecer`)
      .flush(
        { error: { code: "ENLACE_INVALIDO", message: "El enlace no es válido o ya expiró. Solicita uno nuevo." } },
        { status: 400, statusText: "Bad Request" }
      );
    await p;
    harness.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain("no es válido o ya expiró");
    const enlace = el.querySelector<HTMLAnchorElement>("a.enlace-nuevo");
    expect(enlace?.textContent?.trim()).toBe("Pedir un enlace nuevo");
    expect(enlace?.getAttribute("href")).toBe("/recuperar-clave");
    expect(el.querySelector("form")).toBeNull();
    expect(TestBed.inject(Router).url).toContain("/restablecer-clave");
  });

  it("sin token avisa que el enlace está incompleto", async () => {
    const { el } = await abrir("/restablecer-clave");
    expect(el.textContent).toContain("El enlace está incompleto");
    expect(el.querySelector("form")).toBeNull();
  });
});
