import { describe, expect, it } from "vitest";
import { crearOfertaSchema, precioPorUnidad, unidadesDeCaja } from "./oferta.dto.js";

// Precio por mayor (KAN-212): el precio de la oferta es el de la caja.
describe("precio por caja", () => {
  it("unidadesDeCaja: null, 0 o negativo cuentan como 1", () => {
    expect(unidadesDeCaja(4)).toBe(4);
    expect(unidadesDeCaja(null)).toBe(1);
    expect(unidadesDeCaja(undefined)).toBe(1);
    expect(unidadesDeCaja(0)).toBe(1);
    expect(unidadesDeCaja(-3)).toBe(1);
  });

  it("precioPorUnidad: caja / unidades, redondeado al peso", () => {
    expect(precioPorUnidad(49960, 4)).toBe(12490);
    expect(precioPorUnidad(38670, 3)).toBe(12890);
    expect(precioPorUnidad(10000, 3)).toBe(3333);
    expect(precioPorUnidad(10001, 2)).toBe(5001);
    expect(precioPorUnidad(20990, null)).toBe(20990);
    expect(precioPorUnidad(20990, 0)).toBe(20990);
  });

  it("el schema sigue aceptando precioUnitario como precio de la caja y minimoCompra en cajas", () => {
    const d = crearOfertaSchema.parse({ productoId: 1, precioUnitario: 49960, unidadesPorCaja: 4, minimoCompra: 2, modalidadEntrega: "ambos" });
    expect(d).toMatchObject({ precioUnitario: 49960, unidadesPorCaja: 4, minimoCompra: 2, estado: "publicada" });
    expect(crearOfertaSchema.safeParse({ productoId: 1, precioUnitario: 1000, unidadesPorCaja: 0, modalidadEntrega: "ambos" }).success).toBe(false);
  });
});
