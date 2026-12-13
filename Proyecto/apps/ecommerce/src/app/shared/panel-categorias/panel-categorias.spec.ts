import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { environment } from "../../../environments/environment";
import { ResumenCatalogo } from "../../core/models/catalogo.models";
import { PanelCategoriasComponent } from "./panel-categorias.component";

const RESUMEN: ResumenCatalogo = {
  proveedoresActivos: 3,
  productosComparados: 9,
  categorias: [
    { id: 1, nombre: "Abarrotes", slug: "a", productos: 4, hijos: [
      { id: 8, nombre: "Aceites", slug: "b", productos: 2, hijos: [] },
      { id: 9, nombre: "Arroz", slug: "c", productos: 2, hijos: [] },
      { id: 12, nombre: "Vacia", slug: "d", productos: 0, hijos: [] }
    ] },
    { id: 2, nombre: "Lácteos", slug: "e", productos: 5, hijos: [{ id: 11, nombre: "Quesos", slug: "f", productos: 5, hijos: [] }] },
    { id: 7, nombre: "Sin productos", slug: "g", productos: 0, hijos: [] }
  ]
};

describe("Panel de categorias (2026-12-12)", () => {
  let ctrl: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PanelCategoriasComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    ctrl = TestBed.inject(HttpTestingController);
  });

  async function montar(seleccionada?: number) {
    const f = TestBed.createComponent(PanelCategoriasComponent);
    if (seleccionada !== undefined) f.componentRef.setInput("seleccionada", seleccionada);
    f.detectChanges();
    ctrl.expectOne(`${environment.apiUrl}/catalogo/resumen`).flush(RESUMEN);
    await f.whenStable();
    f.detectChanges();
    const panel: HTMLElement = f.nativeElement.querySelector("nav.panel");
    return { f, panel };
  }

  /** "Abarrotes 4": nombre y contador de cada enlace. */
  const textos = (el: Element, sel: string) =>
    Array.from(el.querySelectorAll(sel)).map((a) => `${a.querySelector(".nombre")!.textContent!.trim()} ${a.querySelector(".n")!.textContent!.trim()}`);

  it("lista vertical: 'Todas' con el total y cada categoria con su contador, sin las vacias", async () => {
    const { panel } = await montar();
    expect(panel.getAttribute("aria-label")).toBe("Categorías");
    expect(textos(panel, ".lista > li > a.raiz, .fila-raiz a.raiz")).toEqual(["Todas las categorías 9", "Abarrotes 4", "Lácteos 5"]);
    expect(panel.textContent).not.toContain("Vacia");
    expect(panel.textContent).not.toContain("Sin productos");
    // Sin eleccion: "Todas" queda marcada y las subcategorias plegadas.
    expect(panel.querySelector("a.activa")?.textContent).toContain("Todas las categorías");
    expect((panel.querySelector("#sub-1") as HTMLElement).hidden).toBeTrue();
  });

  it("los enlaces van al catalogo con la categoria y vuelven a la pagina 1", async () => {
    const { panel } = await montar();
    const hrefs = Array.from(panel.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/catalogo?categoria=1");
    expect(hrefs).toContain("/catalogo?categoria=8");
  });

  it("el boton despliega y pliega las subcategorias (aria-expanded)", async () => {
    const { f, panel } = await montar();
    const boton = panel.querySelector("button.desplegar") as HTMLButtonElement;
    expect(boton.getAttribute("aria-expanded")).toBe("false");
    expect(boton.getAttribute("aria-controls")).toBe("sub-1");
    boton.click();
    f.detectChanges();
    expect(boton.getAttribute("aria-expanded")).toBe("true");
    expect((panel.querySelector("#sub-1") as HTMLElement).hidden).toBeFalse();
    expect(textos(panel, "#sub-1 a")).toEqual(["Aceites 2", "Arroz 2"]);
    boton.click();
    f.detectChanges();
    expect(boton.getAttribute("aria-expanded")).toBe("false");
  });

  it("con una subcategoria elegida, su madre queda desplegada y la hija marcada", async () => {
    const { panel } = await montar(8);
    expect((panel.querySelector("#sub-1") as HTMLElement).hidden).toBeFalse();
    const activa = panel.querySelector("a.activa")!;
    expect(activa.textContent).toContain("Aceites");
    expect(activa.getAttribute("aria-current")).toBe("page");
  });

  it("en movil, el boton 'Categorías' abre la lista en un panel lateral modal", async () => {
    const { f } = await montar(11);
    const boton = f.nativeElement.querySelector(".boton-movil") as HTMLButtonElement;
    expect(boton.textContent).toContain("Quesos");
    const dialogo = f.nativeElement.querySelector("dialog.dialogo") as HTMLDialogElement;
    expect(dialogo.open).toBeFalse();
    boton.click();
    expect(dialogo.open).toBeTrue();
    expect(dialogo.querySelector("#sub-d-2")).not.toBeNull();
    // Elegir una categoria cierra el panel.
    (dialogo.querySelector("a.raiz") as HTMLAnchorElement).click();
    expect(dialogo.open).toBeFalse();
  });
});
