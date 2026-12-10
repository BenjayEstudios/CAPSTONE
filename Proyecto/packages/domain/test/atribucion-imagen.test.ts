import { describe, expect, it } from "vitest";
import { atribucionImagenSchema, reemplazarImagenesSchema } from "../src/dtos/producto.dto.js";

// KAN-222: validacion de la atribucion de una imagen ajena.
describe("atribucionImagenSchema", () => {
  const OFF = {
    fuente: " Open Food Facts ",
    autor: "contribuidor-off",
    licencia: "CC BY-SA 3.0",
    licenciaUrl: "https://creativecommons.org/licenses/by-sa/3.0/deed.es",
    urlFuente: "https://world.openfoodfacts.org/product/7801234567890"
  };

  it("acepta la de Open Food Facts y recorta espacios", () => {
    expect(atribucionImagenSchema.parse(OFF).fuente).toBe("Open Food Facts");
  });

  it("fuente y licencia obligatorias; autor y URLs opcionales o null", () => {
    expect(atribucionImagenSchema.safeParse({ fuente: "X", licencia: "CC0" }).success).toBe(true);
    expect(atribucionImagenSchema.safeParse({ fuente: "X", licencia: "CC0", autor: null, urlFuente: null }).success).toBe(true);
    expect(atribucionImagenSchema.safeParse({ licencia: "CC0" }).success).toBe(false);
    expect(atribucionImagenSchema.safeParse({ fuente: "X" }).success).toBe(false);
    expect(atribucionImagenSchema.safeParse({ fuente: "X".repeat(81), licencia: "CC0" }).success).toBe(false);
  });

  it("solo URL http(s): nada de javascript: ni data:", () => {
    for (const u of ["javascript:alert(1)", "data:text/html,hola", "no es url"]) {
      expect(atribucionImagenSchema.safeParse({ ...OFF, urlFuente: u }).success).toBe(false);
      expect(atribucionImagenSchema.safeParse({ ...OFF, licenciaUrl: u }).success).toBe(false);
    }
  });

  it("es aditiva en PUT /productos/:id/imagenes: sin el campo sigue valido", () => {
    expect(reemplazarImagenesSchema.parse({ imagenes: [{ url: "https://cdn.test/a.jpg", esPrincipal: true }] }).imagenes[0])
      .not.toHaveProperty("atribucion");
    expect(reemplazarImagenesSchema.parse({ imagenes: [{ url: "https://cdn.test/a.jpg", esPrincipal: true, atribucion: OFF }] }).imagenes[0]!.atribucion)
      .toMatchObject({ fuente: "Open Food Facts" });
  });
});
