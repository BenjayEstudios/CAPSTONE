import { TestBed } from "@angular/core/testing";
import { CargandoComponent } from "./cargando.component";

describe("CargandoComponent", () => {
  function crear(entradas: Record<string, unknown> = {}): HTMLElement {
    const f = TestBed.createComponent(CargandoComponent);
    for (const [k, v] of Object.entries(entradas)) f.componentRef.setInput(k, v);
    f.detectChanges();
    return f.nativeElement as HTMLElement;
  }

  it("por defecto es de página: región de estado que anuncia «Cargando…» y dibuja el isotipo completo a 72 px", () => {
    const el = crear();
    expect(el.getAttribute("role")).toBe("status");
    expect(el.getAttribute("aria-live")).toBe("polite");
    expect(el.textContent).toContain("Cargando…");
    const svg = el.querySelector("svg")!;
    expect(svg.getAttribute("height")).toBe("72");
    expect(svg.getAttribute("width")).toBe("79");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(el.querySelectorAll(".linea").length).toBe(3);
    expect(el.querySelector(".c")).not.toBeNull();
    expect(el.querySelector(".check")).not.toBeNull();
    expect(el.querySelectorAll(".rueda").length).toBe(2);
  });

  it("muestra el texto contextual en vez del genérico", () => {
    const el = crear({ texto: "Cargando el catálogo…" });
    expect(el.querySelector(".texto")?.textContent).toBe("Cargando el catálogo…");
    expect(el.querySelector(".oculto-visual")).toBeNull();
  });

  it("mini sin texto es un adorno del botón: oculto para lectores, sin región de estado ni líneas de velocidad", () => {
    const el = crear({ tamano: "mini" });
    expect(el.getAttribute("aria-hidden")).toBe("true");
    expect(el.getAttribute("role")).toBeNull();
    expect(el.textContent?.trim()).toBe("");
    expect(el.querySelector("svg")!.getAttribute("height")).toBe("20");
    expect(el.querySelectorAll(".linea").length).toBe(0);
  });

  it("mini con texto es una línea de estado", () => {
    const el = crear({ tamano: "mini", texto: "Cargando los envíos…" });
    expect(el.getAttribute("role")).toBe("status");
    expect(el.getAttribute("aria-hidden")).toBeNull();
    expect(el.textContent).toContain("Cargando los envíos…");
  });

  it("sobreOscuro pinta la C y las ruedas en blanco", () => {
    const el = crear({ sobreOscuro: true });
    expect(el.classList).toContain("sobre-oscuro");
    expect(getComputedStyle(el.querySelector(".c")!).fill).toBe("rgb(255, 255, 255)");
    expect(getComputedStyle(el.querySelector(".rueda")!).fill).toBe("rgb(255, 255, 255)");
  });
});
