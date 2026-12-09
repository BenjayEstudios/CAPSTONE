import { rangosDashboard } from "../features/proveedor/dashboard.calculo";
import { desdeHace } from "../features/proveedor/demanda.component";
import { diaChile, fechaChile } from "./hora-chile";

// Dias de Chile en el panel web del proveedor (KAN-218): una compra de las
// 23:33 del 8 de diciembre en Chile (02:33 UTC del 9) es del 8.
describe("hora de Chile", () => {
  const nocheDel8 = new Date("2026-12-09T02:33:00Z");

  it("fechaChile y diaChile usan el dia de Chile, con horario de verano e invierno", () => {
    expect(fechaChile(nocheDel8)).toBe("2026-12-08");
    expect(diaChile(nocheDel8).toISOString()).toBe("2026-12-08T00:00:00.000Z");
    // Julio: UTC-4.
    expect(fechaChile(new Date("2026-07-01T03:30:00Z"))).toBe("2026-06-30");
    expect(fechaChile(new Date("2026-07-01T04:30:00Z"))).toBe("2026-07-01");
  });

  it("el dashboard pide diciembre hasta el 8 y la demanda la ventana que termina el 8", () => {
    expect(rangosDashboard(diaChile(nocheDel8)).mes).toEqual({ desde: "2026-12-01", hasta: "2026-12-08" });
    expect(desdeHace(30, diaChile(nocheDel8))).toBe("2026-11-09");
  });
});
