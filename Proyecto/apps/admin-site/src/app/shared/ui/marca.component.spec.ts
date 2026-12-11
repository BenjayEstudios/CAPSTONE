import { TestBed } from "@angular/core/testing";
import { MarcaComponent } from "./marca.component";

describe("MarcaComponent", () => {
  function crear(claro: boolean, tamano: number): HTMLImageElement {
    const f = TestBed.createComponent(MarcaComponent);
    f.componentRef.setInput("nombre", "Cotizapp");
    f.componentRef.setInput("claro", claro);
    f.componentRef.setInput("tamano", tamano);
    f.detectChanges();
    return f.nativeElement.querySelector("img") as HTMLImageElement;
  }

  it("usa el logo horizontal sobre fondo claro, con el nombre como texto alternativo", () => {
    const img = crear(false, 40);
    expect(img.getAttribute("src")).toBe("marca/logo-horizontal.svg");
    expect(img.alt).toBe("Cotizapp");
  });

  it("usa la variante para fondo oscuro con claro y respeta la proporción 884 x 227", () => {
    const img = crear(true, 40);
    expect(img.getAttribute("src")).toBe("marca/logo-horizontal-fondo-oscuro.svg");
    expect(img.getAttribute("height")).toBe("40");
    expect(img.getAttribute("width")).toBe("156");
  });
});
