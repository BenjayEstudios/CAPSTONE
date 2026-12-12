import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { ActivatedRoute, convertToParamMap, provideRouter } from "@angular/router";
import { BehaviorSubject } from "rxjs";
import { environment } from "../../../environments/environment";
import { CatalogoListComponent } from "./catalogo-list.component";

const item = (id: string, estado: "publicado" | "archivado", nImagenes = 0) => ({
  id, nombre: `Producto ${id}`, sku: `SKU-${id}`, ean: null, categoria: { id: "4", nombre: "Frutas" }, formato: null,
  proveedoresConOfertaActiva: 1, precioDesde: 1000, nImagenes, estado
});

describe("CatalogoListComponent (despublicar, 2026-12-12)", () => {
  let http: HttpTestingController;
  const params = new BehaviorSubject(convertToParamMap({ sinImagen: "1", categoriaId: "4" }));

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CatalogoListComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: ActivatedRoute, useValue: { queryParamMap: params } }]
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function crear() {
    const f = TestBed.createComponent(CatalogoListComponent);
    f.detectChanges();
    http.expectOne(`${environment.apiUrl}/categorias?incluirOcultas=true`).flush([{ id: 4, padreId: null, nombre: "Frutas y verduras", slug: "f", orden: 1, estado: "activa" }]);
    const lista = http.expectOne((r) => r.url.startsWith(`${environment.apiUrl}/productos?`));
    expect(lista.request.urlWithParams).toContain("sinImagen=true");
    expect(lista.request.urlWithParams).toContain("categoriaId=4");
    lista.flush({ items: [item("1", "publicado"), item("2", "archivado")], pagina: 1, tamano: 20, total: 2, totalPaginas: 1 });
    f.detectChanges();
    return f;
  }

  it("despublica la seleccion con motivo y recarga", () => {
    const f = crear();
    const c = f.componentInstance;
    c.alternarTodos(true);
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain("2 seleccionados");
    c.pedirSeleccion("despublicar");
    f.detectChanges();
    c.confirmar();
    expect(c.errorAccion()).toContain("motivo"); // sin motivo no se envia
    c.motivo.set("No corresponde al rubro");
    c.confirmar();
    const req = http.expectOne(`${environment.apiUrl}/productos/publicacion`);
    expect(req.request.body).toEqual({ accion: "despublicar", ids: [1, 2], motivo: "No corresponde al rubro" });
    req.flush({ accion: "despublicar", solicitados: 2, cambiados: [1], omitidos: [{ id: 2, nombre: "Producto 2", motivo: "Ya estaba despublicado" }] });
    http.expectOne((r) => r.url.startsWith(`${environment.apiUrl}/productos?`)).flush({ items: [], pagina: 1, tamano: 20, total: 0, totalPaginas: 1 });
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain("Se despublicó 1 producto. 1 quedó sin cambios.");
    expect(c.seleccionados().length).toBe(0);
  });

  it("acciones masivas: sin imagen y categoria completa van por seleccion", () => {
    const f = crear();
    const c = f.componentInstance;
    c.pedirCategoria();
    expect(c.pendiente()?.titulo).toContain("Frutas y verduras");
    const conteo = http.expectOne((r) => r.url.includes("/productos?") && r.urlWithParams.includes("tamano=1"));
    expect(conteo.request.urlWithParams).toContain("estado=publicado");
    conteo.flush({ items: [], pagina: 1, tamano: 1, total: 7, totalPaginas: 7 });
    expect(c.alcance()).toBe(7);
    c.motivo.set("Fuera del rubro");
    c.confirmar();
    const req = http.expectOne(`${environment.apiUrl}/productos/publicacion`);
    expect(req.request.body).toEqual({ accion: "despublicar", seleccion: { categoriaId: 4 }, motivo: "Fuera del rubro" });
    req.flush({ message: "x" }, { status: 500, statusText: "x" });
    expect(c.errorAccion()).toBeTruthy();
    c.pedirSinImagen();
    expect(c.pendiente()?.solicitud).toEqual({ accion: "despublicar", seleccion: { sinImagen: true } });
    http.expectOne((r) => r.urlWithParams.includes("sinImagen=true") && r.urlWithParams.includes("tamano=1")).flush({ items: [], pagina: 1, tamano: 1, total: 0, totalPaginas: 1 });
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain("no se cambiará nada");
  });

  it("muestra el estado archivado como Despublicado y ofrece Publicar", () => {
    const f = crear();
    const texto = f.nativeElement.textContent as string;
    expect(texto).toContain("Despublicado");
    const botones = Array.from(f.nativeElement.querySelectorAll("button.btn-fila") as NodeListOf<HTMLElement>).map((b) => (b as HTMLElement).textContent?.trim());
    expect(botones).toEqual(["Despublicar", "Publicar"]);
  });
});
