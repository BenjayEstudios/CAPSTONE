import { TestBed } from "@angular/core/testing";
import { AtribucionImagen } from "../../core/models/catalogo.models";
import { AtribucionImagenComponent } from "./atribucion-imagen.component";

// KAN-222: bajo la foto del producto se ve su atribucion solo cuando la licencia
// la exige (trae licenciaUrl, las CC BY-SA de Open Food Facts), con el texto de
// los datos. Las fotos referenciales (Jumbo.cl, Unsplash) no muestran nada.
describe("AtribucionImagenComponent (KAN-222)", () => {
  const OFF: AtribucionImagen = {
    fuente: "Open Food Facts",
    autor: "contribuidor-off",
    licencia: "CC BY-SA 3.0",
    licenciaUrl: "https://creativecommons.org/licenses/by-sa/3.0/deed.es",
    urlFuente: "https://world.openfoodfacts.org/product/7801234567890"
  };
  const JUMBO: AtribucionImagen = {
    fuente: "Jumbo.cl",
    autor: "Jumbo.cl",
    licencia: "Imagen referencial, solo demo",
    urlFuente: "https://www.jumbo.cl/aceite-vegetal-belmont-1-l-0-colesterol/p"
  };
  const UNSPLASH: AtribucionImagen = {
    fuente: "Unsplash",
    autor: "John Vid",
    licencia: "Licencia Unsplash",
    urlFuente: "https://unsplash.com/photos/an-avocado-cut-in-half-on-a-white-surface-G2dOfCLm4OA"
  };

  function render(atribucion: AtribucionImagen | null | undefined): HTMLElement {
    const fixture = TestBed.createComponent(AtribucionImagenComponent);
    fixture.componentRef.setInput("atribucion", atribucion);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }
  const texto = (el: HTMLElement) => el.textContent!.replace(/\s+/g, " ").trim();
  const enlaces = (el: HTMLElement) => Array.from(el.querySelectorAll("a"));

  it("Open Food Facts con CC BY-SA (trae licenciaUrl): fuente, autor y licencia, con enlaces que abren en otra pestaña", () => {
    const el = render(OFF);
    expect(texto(el)).toBe("Foto: Open Food Facts (contribuidor-off) · CC BY-SA 3.0");
    expect(enlaces(el).map((a) => a.getAttribute("href"))).toEqual([OFF.urlFuente!, OFF.licenciaUrl!]);
    expect(enlaces(el).every((a) => a.target === "_blank" && a.rel.includes("noopener"))).toBeTrue();
    expect(enlaces(el)[1]!.rel).toContain("license");
  });

  it("Jumbo.cl y Unsplash no traen licenciaUrl: la licencia no exige atribucion y no se muestra nada", () => {
    expect(render(JUMBO).querySelector(".atribucion")).toBeNull();
    expect(render(UNSPLASH).querySelector(".atribucion")).toBeNull();
    expect(texto(render(UNSPLASH))).toBe("");
  });

  it("con licenciaUrl pero sin urlFuente: la fuente queda en texto plano; el autor igual a la fuente no se repite", () => {
    const el = render({ fuente: "Open Food Facts", autor: "open food facts", licencia: "CC BY-SA 3.0", licenciaUrl: OFF.licenciaUrl });
    expect(texto(el)).toBe("Foto: Open Food Facts · CC BY-SA 3.0");
    expect(enlaces(el).map((a) => a.getAttribute("href"))).toEqual([OFF.licenciaUrl!]);
  });

  it("foto propia (sin atribucion): no muestra nada", () => {
    expect(render(null).querySelector(".atribucion")).toBeNull();
    expect(render(undefined).querySelector(".atribucion")).toBeNull();
  });
});
