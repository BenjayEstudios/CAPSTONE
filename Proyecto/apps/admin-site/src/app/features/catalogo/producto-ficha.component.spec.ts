import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { ActivatedRoute, convertToParamMap, provideRouter } from "@angular/router";
import { environment } from "../../../environments/environment";
import { ProductoFichaComponent } from "./producto-ficha.component";

// Ficha de un producto existente: la categoria guardada tiene que quedar
// elegida en el <select>, aunque el backend mande los ids como numero.
describe("ProductoFichaComponent", () => {
  let http: HttpTestingController;

  function montar(id: string | null) {
    TestBed.configureTestingModule({
      imports: [ProductoFichaComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}) } } }
      ]
    });
    http = TestBed.inject(HttpTestingController);
    return TestBed.createComponent(ProductoFichaComponent);
  }
  afterEach(() => http.verify());

  const categorias = [
    { id: 6, padreId: null, nombre: "Panadería y pastelería", slug: "p", orden: 6, estado: "activa" },
    { id: 14, padreId: 6, nombre: "Harinas", slug: "h", orden: 1, estado: "activa" }
  ];
  const producto = {
    id: 5, sku: "HAR-0001", ean: null, nombre: "Harina sin polvos de hornear", marca: "Selecta", formato: "Saco 25 kg", contenido: "25",
    unidad: "kg", descripcion: null, precioReferencia: 21990, topeSobreReferenciaPct: 30, estado: "publicado", imagenes: [],
    categoriaId: 14, categoria: { id: 14, nombre: "Harinas" }
  };

  it("muestra la categoria del producto elegida, llegue antes o despues que la lista", async () => {
    const f = montar("5");
    f.detectChanges();
    // El producto llega antes que las categorias.
    http.expectOne(`${environment.apiUrl}/productos/5`).flush(producto);
    http.expectOne(`${environment.apiUrl}/categorias?incluirOcultas=true`).flush(categorias);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    const select = f.nativeElement.querySelector("#p-cat") as HTMLSelectElement;
    expect(select.value).toBe("14");
    expect(select.selectedOptions[0]!.textContent!.trim()).toBe("Panadería y pastelería > Harinas");
    expect(f.componentInstance.form().categoriaId).toBe("14");
  });

  it("un producto nuevo parte sin categoria", () => {
    const f = montar(null);
    f.detectChanges();
    http.expectOne(`${environment.apiUrl}/categorias?incluirOcultas=true`).flush(categorias);
    f.detectChanges();
    const select = f.nativeElement.querySelector("#p-cat") as HTMLSelectElement;
    expect(select.value).toBe("");
  });
});
