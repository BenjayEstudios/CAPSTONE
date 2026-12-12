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
  ServicioCorreo,
  UsuarioRepository
} from "@cotizapp/domain";
import {
  generarArchivoNomina,
  generarLiquidacionesConNomina,
  listarCorridas,
  solicitarAnticipo,
  vistaPreviaAnticipo,
  type CandadoLiquidaciones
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

function repoMem(envios: OrdenEnvio[]) {
  const liquidaciones: Liquidacion[] = [];
  const corridas: CorridaLiquidacion[] = [];
  const pendiente = (e: OrdenEnvio) => e.estado === "entregado" && e.liquidacionId === null;
  const repo: LiquidacionRepository = {
    async proveedoresConPendientes(r) {
      return [...new Set(envios.filter((e) => pendiente(e) && e.actualizadoEn >= r.desde && e.actualizadoEn < r.hasta).map((e) => e.proveedorId))].sort();
    },
    async liquidarProveedor(proveedorId, r, calcular: (e: OrdenEnvio[]) => CalculoLiquidacion, _actor, opciones = {}) {
      const sel = envios.filter((e) => e.proveedorId === proveedorId && pendiente(e) && e.actualizadoEn >= r.desde && e.actualizadoEn < r.hasta);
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
      return envios.filter((e) => e.proveedorId === proveedorId && pendiente(e));
    },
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

const usuarios = (orgId = 2, tipo: "proveedor" | "cliente" = "proveedor") =>
  ({
    async buscarPorId(id: number) {
      return { usuario: { id, estado: "activo" }, organizacion: { id: orgId, tipo, estado: "activa" }, rol: { permisos: { ver_ordenes_propias: "total" } } };
    }
  }) as unknown as UsuarioRepository;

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

/** Candado libre (corre fn) u ocupado (otra instancia liquidando). */
const candadoLibre: CandadoLiquidaciones = async (fn) => ({ ocupada: false, valor: await fn() });
const candadoOcupado: CandadoLiquidaciones = async () => ({ ocupada: true });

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

describe("liquidacion anticipada", () => {
  // Los Andes (org 2): 2 entregas sin liquidar de $100.000 con 10% de comision = neto $180.000 -> tramo 1 ($3.000).
  const base = () => repoMem([envio(1, 2, "2026-12-09T15:00:00Z"), envio(2, 2, "2026-12-14T15:00:00Z"), envio(3, 3, "2026-12-10T15:00:00Z")]);
  const deps = (repo: LiquidacionRepository, candado: CandadoLiquidaciones = candadoLibre, correo = correoMem()) => ({
    liquidacionRepository: repo, usuarioRepository: usuarios(), generadorNomina: generador, servicioCorreo: correo.servicio,
    correoBanco: ["pagos@banco.test"], candado, ahora: () => MARTES
  });

  it("vista previa: acumulado de todas las entregas sin liquidar, comision del tramo y neto a recibir", async () => {
    const { repo } = base();
    expect(await vistaPreviaAnticipo(deps(repo))(5)).toEqual({
      disponible: true, motivo: null, mensaje: null,
      acumulado: { envios: 2, montoBruto: 200_000, comision: 20_000, montoNeto: 180_000, desde: "2026-12-09", hasta: "2026-12-15" },
      comisionAnticipo: 3_000, netoARecibir: 177_000, tramo: "Menos de $300.000: $3.000 fijo",
      tramos: ["Menos de $300.000: $3.000 fijo", "$300.000 a $1.999.999: 1,5% con tope de $10.000", "$2.000.000 o más: 1% sin tope"],
      solicitudAbierta: null
    });
  });

  it("confirmar: liquida solo a ese proveedor, descuenta la comision, crea su corrida y avisa con el Excel", async () => {
    const { repo, liquidaciones, corridas } = base();
    const correo = correoMem();
    const r = await solicitarAnticipo(deps(repo, candadoLibre, correo))(5, { netoConfirmado: 177_000 });
    expect(r.liquidacion).toMatchObject({
      proveedorId: 2, tipo: "anticipada", periodoDesde: "2026-12-09", periodoHasta: "2026-12-15",
      montoBruto: 200_000, comision: 20_000, comisionAnticipo: 3_000, montoNeto: 177_000, estado: "pendiente", corridaId: 1
    });
    expect(r.corridaId).toBe(1);
    expect(liquidaciones).toHaveLength(1); // el proveedor 3 no se toca
    expect(corridas[0]).toMatchObject({ tipo: "anticipada", origen: "proveedor", creadaPor: 5, cantidad: 1, montoNeto: 177_000 });
    expect(correo.enviados[0]!.asunto).toContain("Nómina de pago anticipada #1");
    expect(correo.enviados[0]!.texto).toContain("Depósito anticipado pedido por Distribuidora Los Andes Ltda.");
    expect(correo.enviados[0]!.texto).toContain("$3.000");
    // Una abierta a la vez: la vista previa lo explica y un segundo pedido es 409.
    const previa = await vistaPreviaAnticipo(deps(repo))(5);
    expect(previa).toMatchObject({ disponible: false, motivo: "ANTICIPO_ABIERTO", solicitudAbierta: { id: 1 } });
    expect(await falla(solicitarAnticipo(deps(repo))(5, { netoConfirmado: 0 }))).toMatchObject({ statusCode: 409, code: "ANTICIPO_ABIERTO" });
  });

  it("409 ACUMULADO_CAMBIO si el neto confirmado no es el de ahora; 409 LIQUIDACION_EN_CURSO si la tarea corre", async () => {
    const { repo, liquidaciones } = base();
    expect(await falla(solicitarAnticipo(deps(repo))(5, { netoConfirmado: 180_000 }))).toMatchObject({ statusCode: 409, code: "ACUMULADO_CAMBIO" });
    expect(await falla(solicitarAnticipo(deps(repo, candadoOcupado))(5, { netoConfirmado: 177_000 }))).toMatchObject({ statusCode: 409, code: "LIQUIDACION_EN_CURSO" });
    expect(liquidaciones).toHaveLength(0);
    expect(await falla(solicitarAnticipo(deps(repo))(5, {}))).toMatchObject({ statusCode: 400 });
  });

  it("sin entregas pendientes: SIN_PENDIENTES; neto que no cubre la comision: MONTO_INSUFICIENTE", async () => {
    const vacio = repoMem([]).repo;
    expect(await vistaPreviaAnticipo(deps(vacio))(5)).toMatchObject({ disponible: false, motivo: "SIN_PENDIENTES", comisionAnticipo: 0, netoARecibir: 0, tramo: null });
    expect(await falla(solicitarAnticipo(deps(vacio))(5, { netoConfirmado: 0 }))).toMatchObject({ statusCode: 409, code: "SIN_PENDIENTES" });
    const chico = repoMem([envio(1, 2, "2026-12-09T15:00:00Z", { subtotal: 3_000, comisionMonto: 0 })]).repo;
    expect(await vistaPreviaAnticipo(deps(chico))(5)).toMatchObject({ disponible: false, motivo: "MONTO_INSUFICIENTE", comisionAnticipo: 3_000 });
  });

  it("un cliente no puede pedirlo (403)", async () => {
    const { repo } = base();
    expect(await falla(vistaPreviaAnticipo({ ...deps(repo), usuarioRepository: usuarios(9, "cliente") })(5))).toMatchObject({ statusCode: 403 });
  });

  it("la tarea semanal siguiente ya no incluye lo adelantado", async () => {
    const { repo, liquidaciones } = base();
    await solicitarAnticipo(deps(repo))(5, { netoConfirmado: 177_000 });
    const r = await generarLiquidacionesConNomina({ liquidacionRepository: repo, generadorNomina: generador, ahora: () => MARTES })({}, null, "tarea");
    // Solo el proveedor 3 (su entrega del 10-12 cae en la semana 07-12 al 13-12).
    expect(r.liquidaciones.map((l) => l.proveedorId)).toEqual([3]);
    expect(liquidaciones).toHaveLength(2);
  });
});
