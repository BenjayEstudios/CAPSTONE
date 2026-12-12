import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { ActivatedRoute, convertToParamMap, provideRouter } from "@angular/router";
import { BehaviorSubject } from "rxjs";
import { environment } from "../../../environments/environment";
import { SessionState } from "../../core/state/session.state";
import { UsuarioItem } from "../../core/models/usuarios.models";
import { UsuariosComponent } from "./usuarios.component";

// Revision del 12-12 ("ver cómo funcionan"): Editar, Suspender y los filtros.
const u = (id: number, nombre: string, estado: UsuarioItem["estado"] = "activo"): UsuarioItem => ({
  id, nombre, email: `u${id}@x.cl`, rut: null, telefono: null, rol: { id: 3, codigo: "comprador", nombre: "Comprador" },
  organizacion: { id: 9, razonSocial: "Org", tipo: "cliente" }, ultimoAcceso: null, mfaEstado: "inactivo", estado
});

describe("UsuariosComponent", () => {
  let http: HttpTestingController;
  const params = new BehaviorSubject(convertToParamMap({ estado: "activo", rolId: "3", q: "ana" }));

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [UsuariosComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: ActivatedRoute, useValue: { queryParamMap: params } }]
    });
    TestBed.inject(SessionState).iniciar("t", {
      id: "1", nombre: "Admin", email: "a@x.cl", organizacionId: "1", rol: "admin_general", permisos: { crear_usuario: "total" }
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  function crear(items: UsuarioItem[]) {
    const f = TestBed.createComponent(UsuariosComponent);
    f.detectChanges();
    http.expectOne(`${environment.apiUrl}/usuarios/opciones`).flush({ roles: [{ id: 3, codigo: "comprador", nombre: "Comprador" }] });
    const lista = http.expectOne((r) => r.url.startsWith(`${environment.apiUrl}/usuarios?`));
    // Los filtros de la URL llegan al backend.
    const q = new URL(lista.request.urlWithParams, "http://x").searchParams;
    expect([q.get("estado"), q.get("rolId"), q.get("q")]).toEqual(["activo", "3", "ana"]);
    lista.flush({ items, pagina: 1, tamano: 20, orden: "reciente", total: items.length, totalExacto: true, totalPaginas: 1, hayMas: false });
    f.detectChanges();
    return f;
  }
  const boton = (f: { nativeElement: HTMLElement }, texto: string) =>
    Array.from(f.nativeElement.querySelectorAll("button") as NodeListOf<HTMLElement>).find((b) => b.textContent?.trim() === texto) as HTMLButtonElement;

  it("Editar abre el formulario con los datos, lo lleva a la vista y guarda con aviso", async () => {
    const f = crear([u(2, "Ana Pérez")]);
    const scroll = spyOn(HTMLElement.prototype, "scrollIntoView");
    boton(f, "Editar").click();
    f.detectChanges();
    await new Promise((r) => setTimeout(r));
    expect(scroll).toHaveBeenCalled();
    const nombre = f.nativeElement.querySelector("#u-nombre") as HTMLInputElement;
    expect(nombre.value).toBe("Ana Pérez");
    expect(document.activeElement).toBe(nombre);
    nombre.value = "Ana María Pérez";
    nombre.dispatchEvent(new Event("input"));
    boton(f, "Guardar cambios").click();
    const req = http.expectOne(`${environment.apiUrl}/usuarios/2`);
    expect(req.request.method).toBe("PATCH");
    expect(req.request.body).toEqual(jasmine.objectContaining({ nombre: "Ana María Pérez", rolId: 3, organizacionId: 9 }));
    req.flush(u(2, "Ana María Pérez"));
    http.expectOne((r) => r.url.startsWith(`${environment.apiUrl}/usuarios?`)).flush({ items: [], pagina: 1, tamano: 20, orden: "reciente", total: 0, totalExacto: true, totalPaginas: 1, hayMas: false });
    f.detectChanges();
    expect(f.nativeElement.querySelector(".aviso-ok")?.textContent).toContain("Se guardaron los cambios de Ana María Pérez");
  });

  it("Suspender pide confirmación, llama al backend y avisa que ya no puede entrar", () => {
    const f = crear([u(2, "Ana Pérez")]);
    boton(f, "Suspender").click();
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain("¿Suspender a Ana Pérez?");
    http.expectNone(`${environment.apiUrl}/usuarios/2/suspender`); // nada sin confirmar
    boton(f, "Confirmar").click();
    http.expectOne(`${environment.apiUrl}/usuarios/2/suspender`).flush(u(2, "Ana Pérez", "suspendido"));
    http.expectOne((r) => r.url.startsWith(`${environment.apiUrl}/usuarios?`)).flush({ items: [u(2, "Ana Pérez", "suspendido")], pagina: 1, tamano: 20, orden: "reciente", total: 1, totalExacto: true, totalPaginas: 1, hayMas: false });
    f.detectChanges();
    expect(f.nativeElement.querySelector(".aviso-ok")?.textContent).toContain("ya no puede iniciar sesión");
    expect(boton(f, "Reactivar")).toBeTruthy();
  });

  it("no ofrece suspenderse a uno mismo", () => {
    const f = crear([u(1, "Admin")]);
    expect(boton(f, "Suspender")).toBeUndefined();
    expect(boton(f, "Editar")).toBeTruthy();
  });
});

const base = environment.apiUrl;

// Cuenta y seguridad (2026-12-12): RUT con DV y teléfono chileno.
describe("UsuariosComponent (RUT y teléfono)", () => {
  let ctrl: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [UsuariosComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    ctrl = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionState).iniciar("tok", {
      id: "1", nombre: "Admin", email: "admin@cotizapp.test", organizacionId: "1", rol: "admin_general", permisos: { crear_usuario: "total" }
    });
  });
  afterEach(() => localStorage.clear());

  function crear() {
    const f = TestBed.createComponent(UsuariosComponent);
    f.detectChanges();
    ctrl.match(`${base}/usuarios/opciones`).forEach((r) => r.flush({ roles: [{ id: 2, codigo: "soporte", nombre: "Soporte" }] }));
    ctrl.match((r) => r.url === `${base}/usuarios`).forEach((r) => r.flush({ items: [], total: 0, totalExacto: true, hayMas: false }));
    return { f, c: f.componentInstance, el: f.nativeElement as HTMLElement };
  }

  function escribir(el: HTMLElement, selector: string, valor: string) {
    const input = el.querySelector<HTMLInputElement>(selector)!;
    input.value = valor;
    input.dispatchEvent(new Event("input"));
    input.dispatchEvent(new Event("blur"));
  }

  it("muestra el error bajo el RUT y el teléfono al salir del campo y no envía", () => {
    const { f, c, el } = crear();
    c.abrirCrear();
    f.detectChanges();
    expect(el.querySelector<HTMLInputElement>("#u-tel")!.placeholder).toBe("+56 9 1234 5678");
    escribir(el, "#u-rut", "12.345.678-9");
    escribir(el, "#u-tel", "12345");
    f.detectChanges();
    expect(el.querySelector("#u-rut-error")?.textContent).toContain("dígito verificador");
    expect(el.querySelector("#u-tel-error")?.textContent).toContain("+56 9 1234 5678");
    expect(el.querySelector("#u-rut")?.getAttribute("aria-invalid")).toBe("true");

    c.guardar();
    f.detectChanges();
    expect(el.querySelector("#u-nombre-error")?.textContent).toContain("obligatorio");
    ctrl.expectNone(`${base}/usuarios`, "no debe crear con errores");
    expect(c.errorForm()).toBe("Revisa los campos marcados.");
  });

  it("formatea al salir y envía RUT y teléfono normalizados", () => {
    const { f, c, el } = crear();
    c.abrirCrear();
    f.detectChanges();
    escribir(el, "#u-nombre", "Ana Pérez");
    escribir(el, "#u-email", "ana@cotizapp.test");
    escribir(el, "#u-rut", "123456785");
    escribir(el, "#u-tel", "9 1234 5678");
    f.detectChanges();
    expect(el.querySelector<HTMLInputElement>("#u-rut")!.value).toBe("12.345.678-5");
    expect(el.querySelector<HTMLInputElement>("#u-tel")!.value).toBe("+56 9 1234 5678");
    c.fRol.set("2");
    c.fOrg.set("1");

    c.guardar();
    const req = ctrl.expectOne((r) => r.method === "POST" && r.url === `${base}/usuarios`);
    expect(req.request.body).toEqual(
      jasmine.objectContaining({ rut: "12345678-5", telefono: "+56 9 1234 5678", nombre: "Ana Pérez", email: "ana@cotizapp.test" })
    );
    req.flush({ usuario: { email: "ana@cotizapp.test" }, correoEnviado: true });
  });

  it("al editar, borrar el teléfono envía null", () => {
    const { c } = crear();
    const u = {
      id: 9, nombre: "Bea", email: "bea@cotizapp.test", rut: null, telefono: "+56 9 1234 5678",
      rol: { id: 2, codigo: "soporte", nombre: "Soporte" }, organizacion: { id: 1, razonSocial: "Cotizapp", tipo: "interna" },
      ultimoAcceso: null, mfaEstado: "inactivo", estado: "activo"
    } as UsuarioItem;
    c.abrirEditar(u);
    c.fTelefono.set("  ");
    c.guardar();
    const req = ctrl.expectOne((r) => r.method === "PATCH" || r.method === "PUT");
    expect(req.request.body.telefono).toBeNull();
    req.flush({});
  });
});
