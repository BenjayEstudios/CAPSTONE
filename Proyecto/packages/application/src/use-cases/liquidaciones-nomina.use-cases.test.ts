import { describe, expect, it } from "vitest";
import type {
  CalculoLiquidacion,
  CorreoSaliente,
  CorridaLiquidacion,
  FilaNominaPago,
  GeneradorNominaPago,
  Liquidacion,
  LiquidacionRepository,
  NominaPago,
  OrdenEnvio,
  ServicioCorreo
} from "@cotizapp/domain";
import {
  generarArchivoNomina,
  generarLiquidacionesConNomina,
  listarCorridas
} from "./liquidaciones.use-cases.js";
import { armarNominaPago, glosaLiquidacion, rutParaBanco } from "./nomina-pago.js";

// Liquidaciones con nomina de pago y deposito anticipado (2026-12-12).

const falla = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as { statusCode: number; code: string });

const envio = (id: number, proveedorId: number, cierre: string, extra: Partial<OrdenEnvio> = {}): OrdenEnvio => ({
  id, ordenId: 100 + id, proveedorId, modalidad: "despacho", puntoRetiroId: null, direccionEntregaId: null, plazoHoras: null,
  costoDespacho: 0, subtotal: 100_000, comisionPct: "10.00", comisionMonto: 10_000, estado: "entregado", liquidacionId: null,
  montoBrutoLiquidado: null, comisionLiquidada: null, montoNetoLiquidado: null, actualizadoEn: new Date(cierre), ...extra
});

const ORG = { 2: { rut: "76.123.456-k", razonSocial: "Distribuidora Los Andes Ltda.", banco: "Banco de Chile", tipoCuenta: "corriente" as const, cuenta: "00-001-48213-02", email: "ventas@losandes.test" }, 3: { rut: "77.888.999-1", razonSocial: "Comercial Ñuble SpA", banco: null, tipoCuenta: null, cuenta: null, email: null } };

const noUsado = async (): Promise<never> => {
  throw new Error("no usado en este test");
};

function repoMem(envios: OrdenEnvio[]) {
  const liquidaciones: Liquidacion[] = [];
  const corridas: CorridaLiquidacion[] = [];
  const pendiente = (e: OrdenEnvio) => e.estado === "entregado" && e.liquidacionId === null;
  const repo: LiquidacionRepository = {
    async proveedoresConPendientes(r) {
      return [...new Set(envios.filter((e) => pendiente(e) && e.actualizadoEn >= r.desde && e.actualizadoEn < r.hasta).map((e) => e.proveedorId))].sort();
    },
    async liquidarProveedor(proveedorId, r, calcular: (e: OrdenEnvio[]) => CalculoLiquidacion, _actor, opciones = {}) {
      const sel = envios.filter(
        (e) => e.proveedorId === proveedorId && pendiente(e) && e.actualizadoEn >= r.desde && e.actualizadoEn < r.hasta && (!opciones.envioIds || opciones.envioIds.includes(e.id))
      );
      if (!sel.length) return null;
      const c = calcular(sel);
      const l: Liquidacion = {
        id: liquidaciones.length + 1, proveedorId, periodoDesde: r.periodoDesde, periodoHasta: r.periodoHasta, montoBruto: c.montoBruto,
        comision: c.comision, montoNeto: c.montoNeto, estado: "pendiente", pagadaEn: null, tipo: opciones.tipo ?? "semanal",
        comisionAnticipo: c.comisionAnticipo ?? 0, corridaId: null
      };
      liquidaciones.push(l);
      for (const x of c.envios) envios.find((e) => e.id === x.envioId)!.liquidacionId = l.id;
      return l;
    },
    async enviosPendientes(proveedorId) {
      return envios
        .filter((e) => e.proveedorId === proveedorId && pendiente(e))
        .sort((a, b) => a.actualizadoEn.getTime() - b.actualizadoEn.getTime() || a.id - b.id)
        .map((e) => ({ ...e, ordenCodigo: `CM-${e.ordenId}`, cliente: "Almacén Don Pepe" }));
    },
    async estadoEnvios(proveedorId, ids) {
      return envios
        .filter((e) => e.proveedorId === proveedorId && ids.includes(e.id))
        .map((e) => ({ id: e.id, estado: e.estado, liquidacionId: e.liquidacionId, solicitudAnticipoId: null }));
    },
    // Solicitudes de anticipo: se prueban en anticipos.use-cases.test.ts.
    crearSolicitud: noUsado,
    aprobarSolicitud: noUsado,
    cerrarSolicitud: noUsado,
    buscarSolicitud: noUsado,
    listarSolicitudes: noUsado,
    solicitudesDelProveedor: noUsado,
    contactoProveedor: noUsado,
    correosAprobadores: noUsado,
    async anticipoAbierto(proveedorId) {
      return liquidaciones.find((l) => l.proveedorId === proveedorId && l.tipo === "anticipada" && l.estado === "pendiente") ?? null;
    },
    async crearCorrida(d) {
      const ls = liquidaciones.filter((l) => d.liquidacionIds.includes(l.id));
      const c: CorridaLiquidacion = {
        id: corridas.length + 1, tipo: d.tipo, origen: d.origen, periodoDesde: d.periodoDesde, periodoHasta: d.periodoHasta, cantidad: ls.length,
        montoNeto: ls.reduce((a, l) => a + l.montoNeto, 0), creadaPor: d.creadaPor, creadaEn: new Date("2026-12-12T12:00:00Z"),
        correoEnviadoA: null, correoEnviadoEn: null, correoError: null
      };
      corridas.push(c);
      for (const l of ls) l.corridaId = c.id;
      return c;
    },
    async registrarCorreoCorrida(id, e) {
      Object.assign(corridas.find((c) => c.id === id)!, { correoEnviadoA: e.enviadoA, correoEnviadoEn: e.enviadoEn, correoError: e.error });
    },
    async listarCorridas(f) {
      return { items: corridas.slice((f.pagina - 1) * f.tamano, f.pagina * f.tamano), total: corridas.length };
    },
    async buscarCorrida(id) {
      return corridas.find((c) => c.id === id) ?? null;
    },
    async filasNomina(corridaId) {
      return liquidaciones
        .filter((l) => l.corridaId === corridaId)
        .map((l): FilaNominaPago => {
          const o = ORG[l.proveedorId as 2 | 3];
          return {
            liquidacionId: l.id, proveedorId: l.proveedorId, rut: o.rut, razonSocial: o.razonSocial, emailContacto: o.email, banco: o.banco,
            tipoCuenta: o.tipoCuenta, numeroCuenta: o.cuenta, montoNeto: l.montoNeto, comisionAnticipo: l.comisionAnticipo,
            periodoDesde: l.periodoDesde, periodoHasta: l.periodoHasta, tipo: l.tipo
          };
        });
    },
    async listar() {
      return { items: [], total: 0 };
    },
    async buscarPorId() {
      return null;
    },
    async marcarPagada() {
      return { resultado: "no_existe" };
    }
  };
  return { repo, liquidaciones, corridas };
}

const generador: GeneradorNominaPago & { ultimas: NominaPago[] } = {
  ultimas: [],
  extension: "xlsx",
  mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  async generar(n) {
    this.ultimas.push(n);
    return new Uint8Array([0x50, 0x4b, 3, 4]);
  }
};

function correoMem(fallar = false) {
  const enviados: CorreoSaliente[] = [];
  const servicio: ServicioCorreo = {
    async enviar(c) {
      if (fallar) throw new Error("smtp caido");
      enviados.push(c);
    }
  };
  return { servicio, enviados };
}


// Martes 2026-12-15, 09:00 en Chile (UTC-3): la semana anterior es 07-12 al 13-12.
const MARTES = new Date("2026-12-15T12:00:00Z");

describe("nomina de pago (armarNominaPago)", () => {
  const corrida = { id: 7, tipo: "semanal", origen: "tarea", periodoDesde: "2026-11-09", periodoHasta: "2026-11-15" } as CorridaLiquidacion;
  const fila = (extra: Partial<FilaNominaPago> = {}): FilaNominaPago => ({
    liquidacionId: 1049, proveedorId: 2, rut: "76.123.456-k", razonSocial: "Distribuidora Andina de Bebidas y Aseo S.A.", emailContacto: "a@x.cl",
    banco: "Banco de Chile", tipoCuenta: "corriente", numeroCuenta: "00-001-48213-02", montoNeto: 479_674, comisionAnticipo: 0,
    periodoDesde: "2026-11-09", periodoHasta: "2026-11-15", tipo: "semanal", ...extra
  });

  it("RUT sin puntos con DV en mayuscula, cuenta solo digitos, codigo de banco y glosa de 40", () => {
    const n = armarNominaPago(corrida, [fila()]);
    expect(n.pagables[0]).toEqual({
      numero: 1, rutBeneficiario: "76123456-K", nombreBeneficiario: "DISTRIBUIDORA ANDINA DE BEBIDAS Y ASEO S.A.", codigoBanco: "001",
      banco: "Banco de Chile", tipoCuenta: "Cuenta corriente", numeroCuenta: "00001482130" + "2", monto: 479_674,
      glosa: "COTIZAPP LIQ 1049 09-11 AL 15-11", emailAviso: "a@x.cl", liquidacionId: 1049
    });
    expect(n.totalPagable).toBe(479_674);
    expect(rutParaBanco("7.654.321-0")).toBe("7654321-0");
    expect(glosaLiquidacion({ ...fila(), tipo: "anticipada", liquidacionId: 1234567 }).length).toBeLessThanOrEqual(40);
  });

  it("sin datos bancarios o con banco desconocido van aparte; los $0 no se depositan; tildes fuera del nombre", () => {
    const n = armarNominaPago(corrida, [
      fila({ liquidacionId: 1, razonSocial: "Comercial Ñuble Lácteos" }),
      fila({ liquidacionId: 2, banco: null, tipoCuenta: null, numeroCuenta: null }),
      fila({ liquidacionId: 3, banco: "Banco Inventado" }),
      fila({ liquidacionId: 4, montoNeto: 0 })
    ]);
    expect(n.pagables.map((p) => [p.liquidacionId, p.nombreBeneficiario])).toEqual([[1, "COMERCIAL NUBLE LACTEOS"]]);
    expect(n.sinDatos.map((x) => [x.fila.liquidacionId, x.faltan])).toEqual([
      [2, ["banco", "tipo de cuenta", "número de cuenta"]],
      [3, ["banco reconocido"]]
    ]);
    expect(n.montoCero.map((f) => f.liquidacionId)).toEqual([4]);
  });
});

describe("liquidacion semanal con nomina (tarea y Generar del admin)", () => {
  it("crea la corrida, arma el Excel y lo envia con adjunto a LIQUIDACIONES_CORREO_BANCO", async () => {
    const { repo, corridas, liquidaciones } = repoMem([envio(1, 2, "2026-12-09T15:00:00Z"), envio(2, 3, "2026-12-10T15:00:00Z")]);
    const correo = correoMem();
    const r = await generarLiquidacionesConNomina({
      liquidacionRepository: repo, generadorNomina: generador, servicioCorreo: correo.servicio, correoBanco: ["pagos@banco.test", "finanzas@cotizapp.test"],
      urlAdmin: "https://admin.x.cl", ahora: () => MARTES
    })({}, null, "tarea");
    expect(r.creadas).toBe(2);
    expect(r.corrida).toMatchObject({ id: 1, tipo: "semanal", origen: "tarea", periodoDesde: "2026-12-07", periodoHasta: "2026-12-13", cantidad: 2, montoNeto: 180_000 });
    expect(liquidaciones.every((l) => l.corridaId === 1 && l.tipo === "semanal" && l.comisionAnticipo === 0)).toBe(true);
    expect(r.correo).toEqual({ enviado: true, para: "pagos@banco.test, finanzas@cotizapp.test", error: null });
    const c = correo.enviados[0]!;
    expect(c.para).toBe("pagos@banco.test, finanzas@cotizapp.test");
    expect(c.plantilla?.clave).toBe("nomina_liquidaciones");
    expect(c.asunto).toBe("Nómina de pago semanal #1 · 07-12-2026 al 13-12-2026");
    expect(c.adjuntos?.[0]).toMatchObject({ nombre: "nomina-pago-1-semanal-2026-12-07.xlsx" });
    // Ñuble no tiene datos bancarios: el correo lo avisa.
    expect(c.texto).toContain("Faltan datos bancarios de 1 proveedor");
    expect(corridas[0]).toMatchObject({ correoEnviadoA: "pagos@banco.test, finanzas@cotizapp.test", correoError: null });
  });

  it("sin casilla configurada no envia (pero la corrida y el Excel quedan); sin liquidaciones no hay corrida", async () => {
    const { repo, corridas } = repoMem([envio(1, 2, "2026-12-09T15:00:00Z")]);
    const correo = correoMem();
    const deps = { liquidacionRepository: repo, generadorNomina: generador, servicioCorreo: correo.servicio, correoBanco: [], ahora: () => MARTES };
    const r = await generarLiquidacionesConNomina(deps)({}, 9, "manual");
    expect(r.corrida).toMatchObject({ origen: "manual", creadaPor: 9 });
    expect(r.correo).toEqual({ enviado: false, para: null, error: null });
    expect(correo.enviados).toHaveLength(0);
    const a = await generarArchivoNomina(deps)(1);
    expect(a.nombreArchivo).toBe("nomina-pago-1-semanal-2026-12-07.xlsx");
    const otra = await generarLiquidacionesConNomina(deps)({}, 9, "manual");
    expect(otra.creadas).toBe(0);
    expect(otra.corrida).toBeNull();
    expect(corridas).toHaveLength(1);
    expect((await listarCorridas(deps)({})).total).toBe(1);
    expect(await falla(generarArchivoNomina(deps)(99))).toMatchObject({ statusCode: 404, code: "CORRIDA_NO_ENCONTRADA" });
  });

  it("si el correo falla, las liquidaciones quedan y el error se guarda en la corrida", async () => {
    const { repo, corridas } = repoMem([envio(1, 2, "2026-12-09T15:00:00Z")]);
    const logs: string[] = [];
    const r = await generarLiquidacionesConNomina({
      liquidacionRepository: repo, generadorNomina: generador, servicioCorreo: correoMem(true).servicio, correoBanco: ["pagos@banco.test"],
      ahora: () => MARTES, log: (m) => logs.push(m)
    })({}, null, "tarea");
    expect(r.creadas).toBe(1);
    expect(r.correo).toEqual({ enviado: false, para: null, error: "smtp caido" });
    expect(corridas[0]).toMatchObject({ correoEnviadoA: null, correoError: "smtp caido" });
    expect(logs[0]).toContain("nomina de la corrida 1");
  });
});

// El deposito anticipado (solicitud, seleccion y aprobacion) se prueba en anticipos.use-cases.test.ts.
