import { describe, expect, it } from "vitest";
import { CourierSimulado, tramoSimulado } from "./courier-simulado.js";

const lugar = (comunaId: number, regionCodigo: string) => ({ comunaId, comuna: `C${comunaId}`, comunaCodigo: `${regionCodigo}101`, regionCodigo });
const nunoa = lugar(20, "13");
const quilicura = lugar(21, "13");
const concepcion = lugar(80, "08");
const puntaArenas = lugar(300, "12");

describe("CourierSimulado (KAN-215)", () => {
  it("cotiza por tramo, con recargo por bulto y por kg sobre 20, siempre igual", async () => {
    const c = new CourierSimulado();
    expect(await c.cotizar({ origen: nunoa, destino: nunoa, bultos: 1, pesoKg: 10 })).toEqual({ courier: "SIMULADO", servicio: "normal", tarifa: 2990, plazoHoras: 24 });
    expect((await c.cotizar({ origen: quilicura, destino: nunoa, bultos: 1, pesoKg: 10 })).tarifa).toBe(3990);
    expect(await c.cotizar({ origen: quilicura, destino: concepcion, bultos: 3, pesoKg: 30 })).toMatchObject({ tarifa: 6990 + 2000 + 1500, plazoHoras: 72 });
    expect(await c.cotizar({ origen: quilicura, destino: puntaArenas, bultos: 1, pesoKg: 10 })).toMatchObject({ tarifa: 9990, plazoHoras: 120 });
    expect(tramoSimulado({ origen: puntaArenas, destino: concepcion })).toBe("extremo");
  });

  it("crearEnvio es determinista por referencia y minuto; el seguimiento avanza con el tiempo del codigo", async () => {
    let ahora = new Date("2026-12-08T12:00:00Z");
    const c = new CourierSimulado(() => ahora);
    const s = { origen: quilicura, destino: nunoa, bultos: 2, pesoKg: 20, referencia: "CM-90012-E21", descripcion: "x", valorDeclarado: 1000,
      destinatario: { nombre: "El Fogon", email: null, telefono: null, direccion: "Av. X 1", referencia: null } };
    const e = await c.crearEnvio(s);
    expect(e).toEqual({ courier: "SIMULADO", codigoSeguimiento: expect.stringMatching(/^SIM-[0-9A-Z]+-[0-9A-F]{6}$/), idExterno: e.codigoSeguimiento, etiquetaUrl: null });
    expect((await c.crearEnvio(s)).codigoSeguimiento).toBe(e.codigoSeguimiento);
    expect((await c.crearEnvio({ ...s, referencia: "CM-90012-E22" })).codigoSeguimiento).not.toBe(e.codigoSeguimiento);

    const estadoEn = async (horas: number) => {
      ahora = new Date(Date.parse("2026-12-08T12:00:00Z") + horas * 3_600_000);
      return (await c.seguimiento(e.idExterno)).estado;
    };
    expect(await estadoEn(1)).toBe("creado");
    expect(await estadoEn(3)).toBe("retirado");
    expect(await estadoEn(20)).toBe("en_transito");
    expect(await estadoEn(40)).toBe("en_reparto");
    expect(await estadoEn(50)).toBe("entregado");
    expect((await c.seguimiento("BLX123")).estado).toBe("desconocido");
  });
});
