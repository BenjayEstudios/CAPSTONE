import { TestBed } from "@angular/core/testing";
import { AtribucionImagen } from "../../core/models/catalogo.models";
import { AtribucionImagenComponent } from "./atribucion-imagen.component";

// KAN-222: la atribucion CC BY-SA se ve bajo la foto del producto.
describe("AtribucionImagenComponent (KAN-222)", () => {
  const OFF: AtribucionImagen = {
    fuente: "Open Food Facts",
    autor: "contribuidor-off",
    licencia: "CC BY-SA 3.0",
    licenciaUrl: "https://creativecommons.org/licenses/by-sa/3.0/deed.es",
    urlFuente: "https://world.openfoodfacts.org/product/7801234567890"
  };

  function render(atribucion: AtribucionImagen | null | undefined): HTMLElement {
    const fixture = TestBed.createComponent(AtribucionImagenComponent);
    fixture.componentRef.setInput("atribucion", atribucion);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it("muestra fuente, autor y licencia con enlaces que abren en otra pestaña", () => {
    const el = render(OFF);
    const texto = el.textContent!.replace(/\s+/g, " ").trim();
    expect(texto).toBe("Foto: Open Food Facts (contribuidor-off) · CC BY-SA 3.0");
    const enlaces = Array.from(el.querySelectorAll("a"));
    expect(enlaces.map((a) => a.getAttribute("href"))).toEqual([OFF.urlFuente!, OFF.licenciaUrl!]);
    expect(enlaces.every((a) => a.target === "_blank" && a.rel.includes("noopener"))).toBeTrue();
  });

  it("sin URLs ni autor queda en texto plano", () => {
    const el = render({ fuente: "Open Food Facts", licencia: "CC BY-SA 3.0" });
    expect(el.querySelectorAll("a").length).toBe(0);
    expect(el.textContent!.replace(/\s+/g, " ").trim()).toBe("Foto: Open Food Facts · CC BY-SA 3.0");
  });

  it("foto propia (sin atribucion): no muestra nada", () => {
    expect(render(null).querySelector(".atribucion")).toBeNull();
    expect(render(undefined).querySelector(".atribucion")).toBeNull();
  });
});
