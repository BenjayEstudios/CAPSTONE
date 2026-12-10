import { describe, expect, it } from "vitest";
import { pasarelaDeOrden } from "@cotizapp/domain";

// Pasarela de la orden, para nombrar el medio de pago (2026-12-09).
describe("pasarelaDeOrden", () => {
  const tarjeta = (referenciaPasarela: string | null) => ({ medioPago: "tarjeta" as const, referenciaPasarela });

  it("prefiere la pasarela registrada al confirmar o anular", () => {
    expect(pasarelaDeOrden(tarjeta("SIM-CM-1"), "paypal")).toBe("paypal");
    expect(pasarelaDeOrden(tarjeta(null), "webpay")).toBe("webpay");
    // Un nombre que no es una pasarela real (la de los tests) no cuenta.
    expect(pasarelaDeOrden(tarjeta("SIM-CM-1"), "memoria")).toBeNull();
  });

  it("si no hay registro, la deduce de la referencia", () => {
    expect(pasarelaDeOrden(tarjeta("01ab9f0e2c4d6b8a01ab9f0e2c4d6b8a01ab9f0e2c4d6b8a01ab9f0e2c4d6b8a"), null)).toBe("webpay");
    expect(pasarelaDeOrden(tarjeta("5O190127TN364715T"), null)).toBe("paypal");
    expect(pasarelaDeOrden(tarjeta("sim-0b6c9a52-8a4e-4f4b-9d55-6f1c2c3a1b2c"), null)).toBe("simulada");
    expect(pasarelaDeOrden(tarjeta("otra-cosa"), null)).toBeNull();
    // Referencias de datos antiguos (seed anterior al 2026-12-09, datos-qa): no se sabe con que se pago.
    expect(pasarelaDeOrden(tarjeta("SIM-CM-10009"), null)).toBeNull();
    expect(pasarelaDeOrden(tarjeta("sim-123"), null)).toBeNull();
    expect(pasarelaDeOrden(tarjeta(null), null)).toBeNull();
  });

  it("pago iniciado (medio aun null) cuenta; transferencia y linea de credito no tienen pasarela", () => {
    expect(pasarelaDeOrden({ medioPago: null, referenciaPasarela: "5O190127TN364715T" }, null)).toBe("paypal");
    expect(pasarelaDeOrden({ medioPago: "transferencia", referenciaPasarela: "SIM-CM-2" }, "webpay")).toBeNull();
    expect(pasarelaDeOrden({ medioPago: "linea_credito", referenciaPasarela: "SIM-CM-5" }, null)).toBeNull();
  });
});
