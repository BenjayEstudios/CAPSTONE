import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { environment } from "../environments/environment";
import { AppComponent } from "./app.component";
import { CarroDrawerState } from "./core/state/carro-drawer.state";
import { CarroState } from "./core/state/carro.state";
import { SessionState } from "./core/state/session.state";
import { usuarioDePrueba } from "./core/testing/usuario-de-prueba";

const url = (p: string) => `${environment.apiUrl}${p}`;

describe("AppComponent (cabecera)", () => {
  let ctrl: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => localStorage.clear());

  function crear() {
    const f = TestBed.createComponent(AppComponent);
    f.detectChanges();
    ctrl.expectOne(url("/catalogo/resumen")).flush({
      proveedoresActivos: 3,
      productosComparados: 17,
      categorias: [{ id: 1, nombre: "Abarrotes", slug: "abarrotes", productos: 4, hijos: [{ id: 8, nombre: "Aceites", slug: "aceites", productos: 2, hijos: [] }] }]
    });
    return f;
  }

  it("sin sesion: ingresar, crear cuenta y el carro vacio sin badge ni monto", async () => {
    const f = crear();
    await f.whenStable();
    f.detectChanges();
    const texto = f.nativeElement.querySelector(".acciones").textContent.replace(/\s+/g, " ");
    expect(texto).toContain("Ingresar");
    expect(texto).toContain("Crear cuenta");
    const boton: HTMLButtonElement = f.nativeElement.querySelector(".boton-carro");
    expect(boton.getAttribute("aria-label")).toBe("Abrir el carro (vacío)");
    expect(boton.querySelector(".badge")).toBeNull();
    expect(boton.querySelector(".monto")).toBeNull();
    expect(texto).not.toContain("Sin proveedores aún");
  });

  it("franja con proveedores activos; secciones en la cabecera y sin la barra de categorias", async () => {
    const f = crear();
    await f.whenStable();
    f.detectChanges();
    expect(f.nativeElement.querySelector(".franja").textContent).toContain("3 proveedores activos");
    expect(f.nativeElement.querySelector(".categorias")).toBeNull();
    const secciones = [...f.nativeElement.querySelectorAll(".secciones a")].map((a: HTMLElement) => a.textContent?.trim());
    expect(secciones).toEqual(["Tienda", "Catálogo", "Donde más ahorras", "Cómo funciona", "¿Eres distribuidor? Vende en Cotizapp"]);
    const hrefs = [...f.nativeElement.querySelectorAll(".secciones a")].map((a: HTMLElement) => a.getAttribute("href"));
    // La portada es la tienda: una sola entrada a "/", sin "Inicio" y "Tienda" duplicados.
    expect(hrefs.slice(0, 4)).toEqual(["/", "/catalogo", "/catalogo?orden=diferencia", "/como-funciona"]);
  });

  it("'Tienda' queda marcada en la portada aunque la URL traiga query params", async () => {
    const f = crear();
    await TestBed.inject(Router).navigateByUrl("/?utm=correo");
    await f.whenStable();
    f.detectChanges();
    const tienda: HTMLElement = f.nativeElement.querySelector(".secciones a");
    expect(tienda.textContent!.trim()).toBe("Tienda");
    expect(tienda.classList).toContain("activo");
  });

  it("el boton del carro no navega: abre el carro lateral", async () => {
    const f = crear();
    await f.whenStable();
    f.detectChanges();
    const nav = spyOn(TestBed.inject(Router), "navigateByUrl").and.callThrough();
    f.nativeElement.querySelector(".boton-carro").click();
    f.detectChanges();
    expect(TestBed.inject(CarroDrawerState).abierto()).toBeTrue();
    expect(nav).not.toHaveBeenCalled();
    const dialogo: HTMLDialogElement = f.nativeElement.querySelector("dialog.drawer");
    expect(dialogo.open).toBeTrue();
    // Sin sesion invita a ingresar.
    expect(dialogo.textContent).toContain("Ingresa para armar tu carro");
  });

  it("el logo lleva a la portada (la tienda) con o sin sesion", async () => {
    const f = crear();
    f.detectChanges();
    expect(f.nativeElement.querySelector("a.marca").getAttribute("href")).toBe("/");
    TestBed.inject(SessionState).iniciar("t", usuarioDePrueba());
    ctrl.match(url("/carro")).forEach((r) => r.flush({ id: 1, estado: "abierto", items: [] }));
    f.detectChanges();
    expect(f.nativeElement.querySelector("a.marca").getAttribute("href")).toBe("/");
  });

  it("KAN-249: lo primero con Tab es \"Saltar al contenido\", que lleva el foco al <main>", async () => {
    const f = crear();
    await f.whenStable();
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    document.body.appendChild(el);
    try {
      const enfocables = el.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea");
      const saltar = enfocables[0]!;
      expect(saltar.textContent!.trim()).toBe("Saltar al contenido");
      expect(saltar.getAttribute("href")).toBe("#contenido");
      const main = el.querySelector<HTMLElement>("main")!;
      expect(main.id).toBe("contenido");
      expect(main.getAttribute("tabindex")).toBe("-1");
      const url = TestBed.inject(Router).url;
      saltar.click();
      expect(document.activeElement).toBe(main);
      expect(TestBed.inject(Router).url).toBe(url);
    } finally {
      el.remove();
    }
  });

  it("el buscador lleva a /catalogo?q=", () => {
    const f = crear();
    const nav = spyOn(TestBed.inject(Router), "navigate").and.resolveTo(true);
    f.componentInstance.busqueda = "  aceite ";
    f.componentInstance.buscar();
    expect(nav).toHaveBeenCalledWith(["/buscar"], { queryParams: { q: "aceite" } });
  });

  it("con sesion de comprador: saludo, y el carro con badge de cantidad y monto", async () => {
    TestBed.inject(SessionState).iniciar("t", usuarioDePrueba());
    const f = crear();
    TestBed.inject(CarroState).items.set([
      { ofertaId: 1, cantidad: 2, precioActual: 1000, precioVisto: 1000, productoId: 1, nombreProducto: "A", formato: null, proveedorId: 2, disponible: true, cajasDisponibles: 9 }
    ]);
    ctrl.match(url("/carro")).forEach((r) => r.flush({ id: 1, estado: "abierto", items: [] }));
    TestBed.inject(CarroState).items.set([
      { ofertaId: 1, cantidad: 2, precioActual: 1000, precioVisto: 1000, productoId: 1, nombreProducto: "A", formato: null, proveedorId: 2, disponible: true, cajasDisponibles: 9 }
    ]);
    f.detectChanges();
    const texto = f.nativeElement.querySelector(".acciones").textContent.replace(/\s+/g, " ");
    expect(texto).toContain("Hola, Marta");
    const boton: HTMLButtonElement = f.nativeElement.querySelector(".boton-carro");
    expect(boton.querySelector(".badge")?.textContent?.trim()).toBe("1");
    expect(boton.querySelector(".monto")?.textContent?.trim()).toBe("$2.000");
    expect(boton.getAttribute("aria-label")).toBe("Abrir el carro: 1 producto, $2.000");
  });
});
