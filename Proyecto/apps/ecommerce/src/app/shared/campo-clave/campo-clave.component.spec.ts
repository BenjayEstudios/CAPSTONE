import { Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import { CampoClaveComponent } from "./campo-clave.component";

@Component({
  standalone: true,
  imports: [CampoClaveComponent, ReactiveFormsModule],
  template: `<app-campo-clave para="clave"><input id="clave" type="password" [formControl]="control" /></app-campo-clave>`
})
class AnfitrionComponent {
  readonly control = new FormControl("Secreta#2026");
}

describe("CampoClaveComponent (ojito)", () => {
  it("alterna el type del input y el aria-pressed/aria-label del boton, sin perder el valor", () => {
    const f = TestBed.createComponent(AnfitrionComponent);
    f.detectChanges();
    const input: HTMLInputElement = f.nativeElement.querySelector("input");
    const boton: HTMLButtonElement = f.nativeElement.querySelector("button");
    expect(boton.type).toBe("button");
    expect(boton.getAttribute("aria-controls")).toBe("clave");
    expect(input.type).toBe("password");
    expect(boton.getAttribute("aria-pressed")).toBe("false");
    expect(boton.getAttribute("aria-label")).toBe("Mostrar contraseña");

    boton.click();
    f.detectChanges();
    expect(input.type).toBe("text");
    expect(boton.getAttribute("aria-pressed")).toBe("true");
    expect(boton.getAttribute("aria-label")).toBe("Ocultar contraseña");
    expect(input.value).toBe("Secreta#2026");

    boton.click();
    f.detectChanges();
    expect(input.type).toBe("password");
  });
});
