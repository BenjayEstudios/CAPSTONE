import { provideHttpClient, withInterceptors } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { environment } from "../../../environments/environment";
import { authInterceptor } from "../../core/auth/auth.interceptor";
import { RecuperarClaveComponent } from "./recuperar-clave.component";
import { MENSAJE_ENLACE_ENVIADO, mensajesValidacion } from "./recuperar-clave.util";

describe("RecuperarClaveComponent", () => {
  let ctrl: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [RecuperarClaveComponent],
      providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()]
    });
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    ctrl.verify();
    localStorage.clear();
  });

  function crear() {
    const f = TestBed.createComponent(RecuperarClaveComponent);
    f.detectChanges();
    return { f, c: f.componentInstance, el: f.nativeElement as HTMLElement };
  }

  it("no llama al backend con un correo mal escrito", async () => {
    const { c } = crear();
    c.form.setValue({ email: "no-es-correo" });
    await c.enviar();
    ctrl.expectNone(`${environment.apiUrl}/auth/recuperar`);
    expect(c.form.controls.email.touched).toBeTrue();
  });

  it("llama a POST /auth/recuperar y muestra siempre el mismo mensaje", async () => {
    const { f, c, el } = crear();
    c.form.setValue({ email: " admin@cotizapp.test " });
    const p = c.enviar();
    const req = ctrl.expectOne(`${environment.apiUrl}/auth/recuperar`);
    expect(req.request.method).toBe("POST");
    expect(req.request.body).toEqual({ email: "admin@cotizapp.test" });
    expect(req.request.headers.has("Authorization")).toBeFalse();
    req.flush({ ok: true }, { status: 202, statusText: "Accepted" });
    await p;
    f.detectChanges();
    const mensaje = el.querySelector('[role="status"]');
    expect(mensaje?.textContent?.trim()).toBe(MENSAJE_ENLACE_ENVIADO);
    expect(MENSAJE_ENLACE_ENVIADO).toContain("Vence en 30 minutos");
  });

  it("429 RATE_LIMIT muestra un mensaje claro de espera", async () => {
    const { f, c, el } = crear();
    c.form.setValue({ email: "admin@cotizapp.test" });
    const p = c.enviar();
    ctrl
      .expectOne(`${environment.apiUrl}/auth/recuperar`)
      .flush({ error: { code: "RATE_LIMIT", message: "x" } }, { status: 429, statusText: "Too Many Requests", headers: { "Retry-After": "600" } });
    await p;
    f.detectChanges();
    expect(c.enviado()).toBeFalse();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain("Espera 10 minutos");
  });

  it("mensajesValidacion quita el prefijo del campo", () => {
    expect(mensajesValidacion("clave: La contraseña debe tener al menos 12 caracteres; clave: La contraseña debe tener al menos un número")).toBe(
      "La contraseña debe tener al menos 12 caracteres. La contraseña debe tener al menos un número."
    );
  });
});
