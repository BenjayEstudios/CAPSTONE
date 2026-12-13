import { TestBed } from "@angular/core/testing";
import { RequisitosClaveComponent } from "./requisitos-clave.component";

describe("RequisitosClaveComponent", () => {
  function crear(clave: string) {
    const f = TestBed.createComponent(RequisitosClaveComponent);
    f.componentRef.setInput("clave", clave);
    f.componentRef.setInput("idLista", "req");
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement };
  }

  it("lista los 5 requisitos de la política como pendientes con la clave vacía", () => {
    const { el } = crear("");
    const items = el.querySelectorAll("li");
    expect(items.length).toBe(5);
    expect(el.querySelector("ul")?.getAttribute("aria-live")).toBe("polite");
    expect(el.querySelector("ul")?.id).toBe("req");
    expect(el.querySelectorAll("li.cumple").length).toBe(0);
    expect(items[0]!.textContent).toContain("Al menos 12 caracteres");
    expect(items[0]!.textContent).toContain("pendiente");
  });

  it("marca en vivo cada requisito cumplido, con texto y no solo color", () => {
    const { f, el } = crear("abc");
    expect(el.querySelector('li[data-codigo="minuscula"]')?.classList).toContain("cumple");
    expect(el.querySelector('li[data-codigo="minuscula"]')?.textContent).toContain("cumplido");
    expect(el.querySelector('li[data-codigo="mayuscula"]')?.textContent).toContain("pendiente");

    f.componentRef.setInput("clave", "Cotizapp#2026");
    f.detectChanges();
    expect(el.querySelectorAll("li.cumple").length).toBe(5);
    expect(f.componentInstance.cumpleTodo()).toBeTrue();
  });
});
