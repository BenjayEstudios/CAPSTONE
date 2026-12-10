import { TestBed } from "@angular/core/testing";
import { CampoFechaComponent } from "./campo-fecha.component";
import { etiquetaMes, isoATexto, mesesHasta, textoAIso } from "./fechas";
import { SelectorMesComponent } from "./selector-mes.component";

describe("fechas en es-CL", () => {
  it("etiqueta y lista de meses en espanol", () => {
    expect(etiquetaMes("2026-12")).toBe("diciembre 2026");
    expect(etiquetaMes("2026-13")).toBeNull();
    expect(mesesHasta("2026-02", 4)).toEqual(["2026-02", "2026-01", "2025-12", "2025-11"]);
  });

  it("convierte entre dd-mm-aaaa e ISO y rechaza fechas que no existen", () => {
    expect(isoATexto("2026-12-08")).toBe("08-12-2026");
    expect(isoATexto("")).toBe("");
    expect(textoAIso("08-12-2026")).toBe("2026-12-08");
    expect(textoAIso("8/12/2026")).toBe("2026-12-08");
    expect(textoAIso("2026-12-08")).toBe("2026-12-08");
    expect(textoAIso("  ")).toBe("");
    expect(textoAIso("31-02-2026")).toBeNull();
    expect(textoAIso("08-12")).toBeNull();
  });
});

describe("SelectorMesComponent", () => {
  it("muestra los meses en espanol y emite el elegido", () => {
    const f = TestBed.createComponent(SelectorMesComponent);
    f.componentRef.setInput("idCampo", "d-mes");
    f.componentRef.setInput("max", "2026-12");
    f.componentRef.setInput("valor", "2026-10");
    f.detectChanges();
    const select = f.nativeElement.querySelector("select#d-mes") as HTMLSelectElement;
    expect(select.options[0]!.textContent).toBe("diciembre 2026");
    expect(select.value).toBe("2026-10");
    const elegidos: string[] = [];
    f.componentInstance.cambio.subscribe((m) => elegidos.push(m));
    select.value = "2026-11";
    select.dispatchEvent(new Event("change"));
    expect(elegidos).toEqual(["2026-11"]);
  });
});

describe("CampoFechaComponent", () => {
  function montar(valor = "") {
    const f = TestBed.createComponent(CampoFechaComponent);
    f.componentRef.setInput("idCampo", "f-desde");
    f.componentRef.setInput("valor", valor);
    f.detectChanges();
    const emitidos: string[] = [];
    f.componentInstance.cambio.subscribe((v) => emitidos.push(v));
    return { f, emitidos, input: f.nativeElement.querySelector("input#f-desde") as HTMLInputElement };
  }

  it("muestra el valor como dd-mm-aaaa con placeholder en espanol", () => {
    const { input } = montar("2026-12-08");
    expect(input.value).toBe("08-12-2026");
    expect(input.placeholder).toBe("dd-mm-aaaa");
  });

  it("emite ISO al completar una fecha valida, y vacio al borrarla", () => {
    const { f, emitidos, input } = montar();
    input.value = "01-10";
    input.dispatchEvent(new Event("input"));
    input.value = "01-10-2026";
    input.dispatchEvent(new Event("input"));
    input.value = "";
    input.dispatchEvent(new Event("input"));
    f.detectChanges();
    expect(emitidos).toEqual(["2026-10-01", ""]);
  });

  it("una fecha incompleta se marca al salir del campo", () => {
    const { f, input } = montar();
    input.value = "31-02-2026";
    input.dispatchEvent(new Event("input"));
    input.dispatchEvent(new Event("blur"));
    f.detectChanges();
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(f.nativeElement.textContent).toContain("Usa el formato dd-mm-aaaa.");
  });
});
