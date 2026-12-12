import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { environment } from "../../../environments/environment";
import { routes } from "../../app.routes";
import { PaginaCatalogo, ProductoCatalogo } from "../../core/models/catalogo.models";
import { SessionState } from "../../core/state/session.state";
import { usuarioDePrueba } from "../../core/testing/usuario-de-prueba";
import { ComoFuncionaComponent } from "../como-funciona/como-funciona.component";
import { FRANJA_CERRADA_KEY } from "./franja-bienvenida.component";
import { TiendaComponent } from "./tienda.component";

const API = environment.apiUrl;
const producto = (id: number, nombre: string, over: Partial<ProductoCatalogo> = {}): ProductoCatalogo => ({
  id, sku: `S-${id}`, nombre, marca: null, formato: "Caja", contenido: 1, unidad: "L", categoriaId: 1, imagenUrl: `/img/${id}.jpg`,
  precioDesde: 12000, precioHasta: 13200, precioPorUnidadDesde: 1000, precioPorUnidadHasta: 1100, ofertas: 2, plazoMinHoras: 24,
  proveedorMasBarato: { id: 2, nombre: "Los Andes" }, ...over
});
const pagina = (items: ProductoCatalogo[], total = items.length): PaginaCatalogo => ({ items, total, pagina: 1, porPagina: 24, marcas: [] });

describe("Tienda en la portada (2026-12-12)", () => {
  let ctrl: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [TiendaComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => localStorage.clear());

  async function montar() {
    const f = TestBed.createComponent(TiendaComponent);
    f.detectChanges();
    ctrl.match(`${API}/catalogo/resumen`).forEach((r) =>
      r.flush({ proveedoresActivos: 3, productosComparados: 30, categorias: [{ id: 1, nombre: "Abarrotes", slug: "a", productos: 30, hijos: [] }] })
    );
    ctrl.expectOne(`${API}/catalogo/productos?orden=diferencia&porPagina=12`).flush(pagina([producto(1, "Harina", { precioPorUnidadHasta: 2500 })]));
    ctrl.expectOne(`${API}/catalogo/productos?plazoMaxHoras=24&orden=precio&porPagina=12`).flush(pagina([producto(2, "Leche")]));
    ctrl.expectOne(`${API}/catalogo/productos?orden=precio&porPagina=24`).flush(pagina([producto(1, "Harina"), producto(2, "Leche")], 30));
    await f.whenStable();
    f.detectChanges();
    return f;
  }

  it("panel de categorias a la izquierda, carruseles y el catalogo con enlace al completo", async () => {
    const f = await montar();
    const el: HTMLElement = f.nativeElement;
    expect(el.querySelector(".lateral app-panel-categorias")).not.toBeNull();
    const titulos = Array.from(el.querySelectorAll("app-carrusel h2")).map((h) => h.textContent!.trim());
    expect(titulos).toEqual(["Donde más ahorras eligiendo bien", "Compra por categoría", "Entrega en 24 horas"]);
    expect(el.querySelector("app-carrusel")!.textContent).toContain("Ahorra hasta $1.500 c/u");
    expect(el.querySelectorAll(".grilla app-tarjeta-producto")).toHaveSize(2);
    expect(el.textContent).toContain("Ver el catálogo completo (30 productos)");
  });

  it("las fotos de las tarjetas no se recortan: contain dentro de un cuadrado fijo", async () => {
    const f = await montar();
    const img = f.nativeElement.querySelector(".grilla app-tarjeta-producto .imagen img") as HTMLImageElement;
    expect(getComputedStyle(img).objectFit).toBe("contain");
    expect(getComputedStyle(img.parentElement!).aspectRatio).toBe("1 / 1");
  });

  it("si una seccion falla, ofrece reintentar solo esa", async () => {
    const f = TestBed.createComponent(TiendaComponent);
    f.detectChanges();
    ctrl.match(`${API}/catalogo/resumen`).forEach((r) => r.flush({ proveedoresActivos: 0, productosComparados: 0, categorias: [] }));
    ctrl.expectOne(`${API}/catalogo/productos?orden=diferencia&porPagina=12`).flush({}, { status: 500, statusText: "x" });
    ctrl.expectOne(`${API}/catalogo/productos?plazoMaxHoras=24&orden=precio&porPagina=12`).flush(pagina([]));
    ctrl.expectOne(`${API}/catalogo/productos?orden=precio&porPagina=24`).flush(pagina([]));
    await f.whenStable();
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain("No pudimos cargar esta sección");
    expect(f.nativeElement.textContent).toContain("Hoy no hay productos con entrega en 24 horas");
  });

  describe("franja de bienvenida", () => {
    const franja = (el: HTMLElement) => el.querySelector<HTMLElement>("app-franja-bienvenida .franja");

    it("una visita ve la frase con los distribuidores, las cifras en linea, '¿Cómo funciona?' y la X", async () => {
      const f = await montar();
      const el: HTMLElement = f.nativeElement;
      const fr = franja(el)!;
      expect(fr).not.toBeNull();
      expect(fr.getAttribute("role")).toBe("region");
      expect(fr.getAttribute("aria-label")).toBe("Bienvenida a Cotizapp");
      const texto = fr.textContent!.replace(/\s+/g, " ");
      expect(texto).toContain("Compara el mismo producto entre 3 distribuidores y paga todo en un solo carro.");
      expect(fr.querySelector(".cifras")!.textContent!.replace(/\s+/g, " ").trim()).toBe("3 distribuidores · 30 productos");
      expect(fr.querySelector("a.como")!.getAttribute("href")).toBe("/como-funciona");
      expect(fr.querySelector("button.cerrar")!.getAttribute("aria-label")).toBe("Cerrar la bienvenida");
      // Reemplaza a la cinta grande de la tienda.
      expect(el.querySelector(".cinta")).toBeNull();
      // La pagina sigue teniendo un h1 (oculto a la vista para la visita).
      expect(el.querySelector("h1")!.textContent).toContain("Tienda Cotizapp");
    });

    it("la X la cierra, lo recuerda en localStorage y lleva el foco al titulo", async () => {
      const f = await montar();
      const el: HTMLElement = f.nativeElement;
      document.body.appendChild(el);
      try {
        franja(el)!.querySelector<HTMLButtonElement>("button.cerrar")!.click();
        f.detectChanges();
        expect(franja(el)).toBeNull();
        expect(localStorage.getItem(FRANJA_CERRADA_KEY)).toBe("1");
        expect(document.activeElement).toBe(el.querySelector("h1"));
      } finally {
        el.remove();
      }
    });

    it("cerrada antes, no vuelve a aparecer", async () => {
      localStorage.setItem(FRANJA_CERRADA_KEY, "1");
      const f = await montar();
      expect(franja(f.nativeElement)).toBeNull();
    });

    it("no se muestra a un comprador con sesion, que ve su saludo", async () => {
      TestBed.inject(SessionState).iniciar("t", usuarioDePrueba());
      ctrl.match(`${API}/carro`).forEach((r) => r.flush({ id: 1, estado: "abierto", items: [] }));
      const f = await montar();
      expect(franja(f.nativeElement)).toBeNull();
      expect(f.nativeElement.querySelector("h1.saludo").textContent).toContain("Hola, Marta. ¿Qué compras hoy?");
    });

    it("a un distribuidor con sesion si se le muestra (no es comprador)", async () => {
      TestBed.inject(SessionState).iniciar("t", usuarioDePrueba({ organizacion: { id: 2, nombre: "Los Andes", tipo: "proveedor", estado: "activa" } }));
      const f = await montar();
      expect(franja(f.nativeElement)).not.toBeNull();
    });
  });
});

describe("Rutas de la portada (2026-12-12)", () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()] });
  });
  afterEach(() => localStorage.clear());

  it("/ muestra la tienda", async () => {
    const h = await RouterTestingHarness.create();
    const c = await h.navigateByUrl("/");
    expect(c).toBeInstanceOf(TiendaComponent);
  });

  it("/tienda redirige a / sin perder los query params (enlaces guardados)", async () => {
    const h = await RouterTestingHarness.create();
    const c = await h.navigateByUrl("/tienda?utm=correo");
    expect(c).toBeInstanceOf(TiendaComponent);
    expect(TestBed.inject(Router).url).toBe("/?utm=correo");
  });

  it("/como-funciona muestra la explicacion completa que era la bienvenida", async () => {
    const h = await RouterTestingHarness.create();
    const c = await h.navigateByUrl("/como-funciona");
    expect(c).toBeInstanceOf(ComoFuncionaComponent);
  });
});
