import { FormControl, FormGroup } from "@angular/forms";
import {
  claveValidator, clavesIgualesValidator, formatearRut, formatearTelefono, mensajeRut, mensajeTelefono, normalizarRut,
  normalizarTelefono, rutValidator, telefonoValidator
} from "./validadores";

describe("validadores de cuenta (mismas reglas que el backend)", () => {
  it("rutValidator valida el dígito verificador y acepta vacío", () => {
    expect(rutValidator(new FormControl(""))).toBeNull();
    expect(rutValidator(new FormControl("12.345.678-5"))).toBeNull();
    expect(rutValidator(new FormControl("123456785"))).toBeNull();
    expect(rutValidator(new FormControl("12.345.678-9"))).toEqual({ rut: true });
    expect(rutValidator(new FormControl("abc"))).toEqual({ rut: true });
  });

  it("mensajeRut: obligatorio, formato y DV", () => {
    expect(mensajeRut("", true)).toBe("El RUT es obligatorio.");
    expect(mensajeRut("")).toBeNull();
    expect(mensajeRut("12345678-9")).toContain("dígito verificador");
    expect(normalizarRut("12.345.678-5")).toBe("12345678-5");
    expect(formatearRut("123456785")).toBe("12.345.678-5");
  });

  it("telefonoValidator: chileno de 9 dígitos, con o sin +56; vacío es válido", () => {
    expect(telefonoValidator(new FormControl(""))).toBeNull();
    expect(telefonoValidator(new FormControl("912345678"))).toBeNull();
    expect(telefonoValidator(new FormControl("+56 2 2345 6789"))).toBeNull();
    expect(telefonoValidator(new FormControl("12345"))).toEqual({ telefono: true });
    expect(mensajeTelefono("12345")).toContain("+56 9 1234 5678");
    expect(normalizarTelefono("9 1234 5678")).toBe("+56 9 1234 5678");
    expect(formatearTelefono("12345")).toBe("12345");
  });

  it("claveValidator devuelve el primer requisito incumplido", () => {
    expect(claveValidator(new FormControl(""))).toBeNull();
    expect(claveValidator(new FormControl("Cotizapp#2026"))).toBeNull();
    expect(claveValidator(new FormControl("corta"))?.["clave"]).toContain("12 caracteres");
  });

  it("clavesIgualesValidator compara clave y confirmar", () => {
    const g = new FormGroup({ clave: new FormControl("a"), confirmar: new FormControl("b") });
    expect(clavesIgualesValidator(g)).toEqual({ clavesDistintas: true });
    g.controls.confirmar.setValue("a");
    expect(clavesIgualesValidator(g)).toBeNull();
  });
});
