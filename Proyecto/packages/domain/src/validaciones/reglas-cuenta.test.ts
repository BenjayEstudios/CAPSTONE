import { describe, expect, it } from "vitest";
import { actualizarPerfilCuentaSchema, cambiarClaveSchema } from "../dtos/perfil.dto.js";
import { claveNuevaSchema, rutSchema, telefonoSchema } from "../dtos/validaciones.js";
import {
  erroresClave,
  evaluarClave,
  formatearRut,
  formatearRutParcial,
  normalizarRut,
  normalizarTelefono
} from "./reglas-cuenta.js";

describe("RUT", () => {
  it("normaliza con o sin puntos y guion y valida el DV (modulo 11)", () => {
    expect(normalizarRut("12.345.678-5")).toBe("12345678-5");
    expect(normalizarRut("123456785")).toBe("12345678-5");
    expect(normalizarRut("76.086.428-5")).toBe("76086428-5");
    expect(normalizarRut("10.000.013-k")).toBe("10000013-K");
    expect(normalizarRut("12.345.678-9")).toBeNull();
    expect(normalizarRut("abc")).toBeNull();
    expect(normalizarRut("1-9")).toBeNull();
  });

  it("formatea con puntos solo si es valido y en parcial mientras se escribe", () => {
    expect(formatearRut("123456785")).toBe("12.345.678-5");
    expect(formatearRut("123")).toBe("123");
    expect(formatearRutParcial("1")).toBe("1");
    expect(formatearRutParcial("1234567")).toBe("123.456-7");
    expect(formatearRutParcial("12.345.678-5")).toBe("12.345.678-5");
    expect(formatearRutParcial("10000013k")).toBe("10.000.013-K");
    expect(formatearRutParcial("12k45")).toBe("124-5");
  });

  it("rutSchema transforma a la forma canonica y rechaza el DV malo con mensaje claro", () => {
    expect(rutSchema.parse("12.345.678-5")).toBe("12345678-5");
    const r = rutSchema.safeParse("12.345.678-9");
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.message).toContain("dígito verificador");
  });
});

describe("telefono chileno", () => {
  it.each([
    ["+56 9 1234 5678", "+56 9 1234 5678"],
    ["+56912345678", "+56 9 1234 5678"],
    ["912345678", "+56 9 1234 5678"],
    ["9 1234 5678", "+56 9 1234 5678"],
    ["56 2 2345 6789", "+56 2 2345 6789"],
    ["(2) 2345-6789", "+56 2 2345 6789"]
  ])("%s -> %s", (entrada, esperado) => {
    expect(normalizarTelefono(entrada)).toBe(esperado);
    expect(telefonoSchema.parse(entrada)).toBe(esperado);
  });

  it.each(["12345678", "+54 9 1234 5678", "012345678", "9123456789", "abc", "+56 1 2345 6789"])("rechaza %s", (v) => {
    expect(normalizarTelefono(v)).toBeNull();
    expect(telefonoSchema.safeParse(v).success).toBe(false);
  });
});

describe("politica de contrasena", () => {
  it("exige 12 caracteres, mayuscula, minuscula, numero y simbolo", () => {
    expect(erroresClave("Cotizapp#2026")).toEqual([]);
    expect(claveNuevaSchema.safeParse("Cotizapp#2026").success).toBe(true);
    expect(erroresClave("Ñandú-segura9")).toEqual([]);
    expect(evaluarClave("abc").map((r) => [r.codigo, r.cumple])).toEqual([
      ["largo", false],
      ["mayuscula", false],
      ["minuscula", true],
      ["numero", false],
      ["simbolo", false]
    ]);
  });

  it("devuelve un mensaje por requisito incumplido (la clave de prueba antigua ya no sirve)", () => {
    const r = claveNuevaSchema.safeParse("clave123");
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues.map((i) => i.message)).toEqual([
        "La contraseña debe tener al menos 12 caracteres",
        "La contraseña debe tener al menos una letra mayúscula",
        "La contraseña debe tener al menos un símbolo (por ejemplo ! ? # $ %)"
      ]);
    }
    expect(erroresClave("Aa1!" + "x".repeat(69))).toContain("La contraseña puede tener como máximo 72 caracteres");
  });
});

describe("perfil de la cuenta", () => {
  it("exige al menos un campo y normaliza RUT y telefono de la empresa", () => {
    expect(actualizarPerfilCuentaSchema.safeParse({}).success).toBe(false);
    const r = actualizarPerfilCuentaSchema.parse({ telefono: "912345678", empresa: { rut: "76.086.428-5", giro: "" } });
    expect(r).toEqual({ telefono: "+56 9 1234 5678", empresa: { rut: "76086428-5", giro: null } });
    expect(actualizarPerfilCuentaSchema.safeParse({ email: "x@y.cl" }).success).toBe(false);
  });

  it("cambio de clave: la nueva cumple la politica y la actual es obligatoria", () => {
    expect(cambiarClaveSchema.safeParse({ claveActual: "vieja", claveNueva: "Cotizapp#2026" }).success).toBe(true);
    expect(cambiarClaveSchema.safeParse({ claveActual: "", claveNueva: "Cotizapp#2026" }).success).toBe(false);
    expect(cambiarClaveSchema.safeParse({ claveActual: "vieja", claveNueva: "corta" }).success).toBe(false);
  });
});
