import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { FormControl, FormGroup, ReactiveFormsModule } from "@angular/forms";
import { CampoClaveComponent } from "./campo-clave.component";

@Component({
  standalone: true,
  imports: [CampoClaveComponent, ReactiveFormsModule],
  template: `
    <form [formGroup]="form">
      <app-campo-clave para="clave">
        <input id="clave" type="password" formControlName="clave" autocomplete="current-password" />
      </app-campo-clave>
    </form>
  `
})
class AnfitrionComponent {
  readonly form = new FormGroup({ clave: new FormControl("Secreta#2026", { nonNullable: true }) });
}

describe("CampoClaveComponent (ojito)", () => {
  function crear() {
    const f = TestBed.createComponent(AnfitrionComponent);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    return {
      f,
      input: el.querySelector<HTMLInputElement>("#clave")!,
      boton: el.querySelector<HTMLButtonElement>("button.campo-clave-ojito")!
    };
  }

  it("parte oculta, con un botón accesible que controla el input", () => {
    const { input, boton } = crear();
    expect(input.type).toBe("password");
    expect(boton.type).toBe("button");
    expect(boton.getAttribute("aria-label")).toBe("Mostrar contraseña");
    expect(boton.getAttribute("aria-pressed")).toBe("false");
    expect(boton.getAttribute("aria-controls")).toBe("clave");
    expect(boton.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("alterna el type y aria-pressed sin tocar el valor del formulario", () => {
    const { f, input, boton } = crear();
    boton.click();
    f.detectChanges();
    expect(input.type).toBe("text");
    expect(boton.getAttribute("aria-pressed")).toBe("true");
    expect(boton.getAttribute("aria-label")).toBe("Ocultar contraseña");
    expect(input.value).toBe("Secreta#2026");

    boton.click();
    f.detectChanges();
    expect(input.type).toBe("password");
    expect(boton.getAttribute("aria-pressed")).toBe("false");
    expect(f.componentInstance.form.controls.clave.value).toBe("Secreta#2026");
  });

  it("no envía el formulario al pulsarlo (type=button)", () => {
    const { f, boton } = crear();
    const enviado = jasmine.createSpy("submit");
    (f.nativeElement as HTMLElement).querySelector("form")!.addEventListener("submit", (e) => {
      e.preventDefault();
      enviado();
    });
    boton.click();
    expect(enviado).not.toHaveBeenCalled();
  });
});
