import { TestBed } from "@angular/core/testing";
import { ChipEstadoComponent } from "./chip-estado.component";

describe("ChipEstadoComponent (2026-12-12)", () => {
  const montar = (estado: string, texto: string) => {
    const f = TestBed.createComponent(ChipEstadoComponent);
    f.componentRef.setInput("estado", estado);
    f.componentRef.setInput("texto", texto);
    f.detectChanges();
    return f.nativeElement.querySelector(".chip") as HTMLElement;
  };

  it("muestra la etiqueta y el tono del estado", () => {
    const chip = montar("pagada", "Pagada");
    expect(chip.textContent?.trim()).toBe("Pagada");
    expect(chip.classList).toContain("tono-pagado");
  });

  it("un estado desconocido queda neutro, sin perder el texto", () => {
    const chip = montar("raro", "Raro");
    expect(chip.classList).toContain("tono-neutro");
    expect(chip.textContent?.trim()).toBe("Raro");
  });
});
