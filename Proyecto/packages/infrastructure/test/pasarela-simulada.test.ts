import { describe, expect, it } from "vitest";
import { PasarelaSimulada } from "../src/pagos/pasarela-simulada.js";

// Sin base de datos: la pasarela simulada de las pruebas end-to-end (KAN-164).
describe("PasarelaSimulada", () => {
  const solicitud = { ordenCompra: "CM-90020", sesionId: "8", monto: 41690, urlRetorno: "http://localhost:8000/pagos/webpay/retorno" };

  it("aprueba una sola vez el pago que inicio, por su monto; la pagina de pago es el retorno", async () => {
    const p = new PasarelaSimulada();
    const { token, url } = await p.iniciar(solicitud);
    expect(token).toMatch(/^sim-[0-9a-f-]{36}$/);
    expect(url).toBe(solicitud.urlRetorno);
    expect(await p.confirmar(token)).toMatchObject({ aprobado: true, ordenCompra: "CM-90020", sesionId: "8", monto: 41690, codigoRespuesta: 0 });
    expect((await p.confirmar(token)).aprobado).toBe(false);
  });

  it("urlFormulario (GET /pagos/webpay/ir): el retorno de esa solicitud, con su ?origen=app; null si no la inicio", async () => {
    const p = new PasarelaSimulada();
    const { token } = await p.iniciar({ ...solicitud, urlRetorno: `${solicitud.urlRetorno}?origen=app` });
    expect(p.urlFormulario(token)).toBe("http://localhost:8000/pagos/webpay/retorno?origen=app");
    expect(p.urlFormulario("sim-otro")).toBeNull();
  });

  it("devolver (KAN-148): aprueba la de un token propio como anulacion; uno ajeno lanza", async () => {
    const p = new PasarelaSimulada();
    const { token } = await p.iniciar(solicitud);
    expect(await p.devolver({ referencia: token, monto: 1000, ordenCompra: "CM-90020" })).toEqual({
      referencia: expect.stringMatching(/^SIM-DEV-[0-9a-f]{8}$/),
      tipo: "NULLIFIED"
    });
    await expect(p.devolver({ referencia: "01ab", monto: 1000, ordenCompra: "CM-1" })).rejects.toThrow(/no es de esta pasarela/);
  });

  it("un token que no inicio (o de antes de reiniciar) se rechaza", async () => {
    expect(await new PasarelaSimulada().confirmar("tok-inventado")).toMatchObject({ aprobado: false, codigoRespuesta: -1 });
  });
});
