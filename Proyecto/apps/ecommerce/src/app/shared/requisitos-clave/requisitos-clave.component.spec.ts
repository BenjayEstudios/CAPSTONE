import { TestBed } from "@angular/core/testing";
import { RequisitosClaveComponent } from "./requisitos-clave.component";

describe("RequisitosClaveComponent", () => {
  function montar(clave: string) {
    const f = TestBed.createComponent(RequisitosClaveComponent);
    f.componentRef.setInput("clave", clave);
    f.detectChanges();
    return f;
  }

  it("marca en vivo cada requisito de la politica, con texto para lectores de pantalla", () => {
    const f = montar("abc");
    const cumplidos = () => Array.from(f.nativeElement.querySelectorAll("li.cumple") as NodeListOf<HTMLElement>).map((li) => li.dataset["codigo"]);
    expect(f.nativeElement.querySelectorAll("li").length).toBe(5);
    expect(cumplidos()).toEqual(["minuscula"]);
    expect(f.nativeElement.querySelector("ul").getAttribute("aria-live")).toBe("polite");
    expect(f.nativeElement.textContent).toContain("Al menos 12 caracteres: pendiente");

    f.componentRef.setInput("clave", "Cotizapp#2026");
    f.detectChanges();
    expect(cumplidos()).toEqual(["largo", "mayuscula", "minuscula", "numero", "simbolo"]);
    expect(f.componentInstance.cumpleTodo()).toBeTrue();
  });
});
