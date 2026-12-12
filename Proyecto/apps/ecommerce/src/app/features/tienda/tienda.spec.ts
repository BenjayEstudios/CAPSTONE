import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { environment } from "../../../environments/environment";
import { PaginaCatalogo, ProductoCatalogo } from "../../core/models/catalogo.models";
import { TiendaComponent } from "./tienda.component";

const API = environment.apiUrl;
const producto = (id: number, nombre: string, over: Partial<ProductoCatalogo> = {}): ProductoCatalogo => ({
  id, sku: `S-${id}`, nombre, marca: null, formato: "Caja", contenido: 1, unidad: "L", categoriaId: 1, imagenUrl: `/img/${id}.jpg`,
  precioDesde: 12000, precioHasta: 13200, precioPorUnidadDesde: 1000, precioPorUnidadHasta: 1100, ofertas: 2, plazoMinHoras: 24,
  proveedorMasBarato: { id: 2, nombre: "Los Andes" }, ...over
});
const pagina = (items: ProductoCatalogo[], total = items.length): PaginaCatalogo => ({ items, total, pagina: 1, porPagina: 24, marcas: [] });

describe("Tienda (2026-12-12)", () => {
  let ctrl: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [TiendaComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    ctrl = TestBed.inject(HttpTestingController);
  });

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
});
