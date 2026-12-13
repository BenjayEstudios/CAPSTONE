import { describe, expect, it } from "vitest";
import { solicitarAnticipoSchema, vistaPreviaAnticipoQuerySchema } from "./liquidacion.dto.js";

// Deposito anticipado con seleccion de entregas (2026-12-12).
describe("seleccion de entregas del deposito anticipado", () => {
  it("?envios=: ids separados por coma, sin duplicados; sin parametro = todas", () => {
    expect(vistaPreviaAnticipoQuerySchema.parse({ envios: "12,15,12" })).toEqual({ envios: [12, 15] });
    expect(vistaPreviaAnticipoQuerySchema.parse({})).toEqual({});
    for (const malo of ["", "1,", "a", "1,,2", "-1", "0", "1.5"]) {
      expect(vistaPreviaAnticipoQuerySchema.safeParse({ envios: malo }).success, malo).toBe(false);
    }
    expect(vistaPreviaAnticipoQuerySchema.safeParse({ envios: Array.from({ length: 501 }, (_, i) => i + 1).join(",") }).success).toBe(false);
  });

  it("POST: envios opcional (1 a 500, enteros positivos) y netoConfirmado obligatorio", () => {
    expect(solicitarAnticipoSchema.parse({ netoConfirmado: 100 })).toEqual({ netoConfirmado: 100 });
    expect(solicitarAnticipoSchema.parse({ envios: [3, 3, 4], netoConfirmado: 100 })).toEqual({ envios: [3, 4], netoConfirmado: 100 });
    expect(solicitarAnticipoSchema.safeParse({ envios: [], netoConfirmado: 100 }).success).toBe(false);
    expect(solicitarAnticipoSchema.safeParse({ envios: [0], netoConfirmado: 100 }).success).toBe(false);
    expect(solicitarAnticipoSchema.safeParse({ envios: [1] }).success).toBe(false);
    expect(solicitarAnticipoSchema.safeParse({ envios: [1], netoConfirmado: 1, otro: 1 }).success).toBe(false);
  });
});
