import Fastify from "fastify";
import ExcelJS from "exceljs";
import jwt from "jsonwebtoken";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";

// Nominas de pago y deposito anticipado (2026-12-12): permisos, contrato y el
// Excel real (exceljs) que baja el admin.

const SECRET = "secreto-solo-para-test";
let app: FastifyInstance;

const ctx = (id: number, tipo: string, orgId: number, permisos: Record<string, string>, estado = "activa") => ({
  usuario: { id, estado: "activo", organizacionId: orgId },
  rol: { permisos },
  organizacion: { id: orgId, tipo, estado }
});
const usuarios: Record<number, unknown> = {
  1: ctx(1, "interna", 1, { liquidar_proveedor: "total" }),
  3: ctx(3, "proveedor", 9, { ver_ordenes_propias: "total" }),
  5: ctx(5, "proveedor", 7, { ver_ordenes_propias: "total" }, "en_revision"),
  6: ctx(6, "cliente", 4, { comprar: "total" })
};

const envio = (id: number) => ({
  id, ordenId: id, proveedorId: 9, modalidad: "despacho", subtotal: 400_000, costoDespacho: 0, comisionMonto: 40_000, estado: "entregado",
  liquidacionId: null, actualizadoEn: new Date("2026-12-09T15:00:00Z")
});
const estado = {
  envios: [envio(1)],
  abierta: null as null | Record<string, unknown>,
  tareaOcupada: false,
  liquidadas: [] as Array<Record<string, unknown>>
};

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      return usuarios[id] ?? null;
    }
  },
  DrizzleTareaProgramadaRepository: class {
    async buscarPorClave(clave: string) {
      return { id: 2, clave, activa: true, expresionCron: "0 6 * * 2", zonaHoraria: "America/Santiago" };
    }
    async tomarCandado() {
      return estado.tareaOcupada ? null : 77;
    }
    async terminar() {}
    async podarHistorial() {
      return 0;
    }
    async buscarEjecucion(id: number) {
      return { id, estado: "ok" };
    }
  },
  DrizzleLiquidacionRepository: class {
    async enviosPendientes() {
      return estado.envios;
    }
    async anticipoAbierto() {
      return estado.abierta;
    }
    async liquidarProveedor(proveedorId: number, rango: { periodoDesde: string; periodoHasta: string }, calcular: (e: unknown[]) => Record<string, number>, _a: unknown, op: { tipo: string }) {
      const c = calcular(estado.envios);
      const l = { id: 1050, proveedorId, periodoDesde: rango.periodoDesde, periodoHasta: rango.periodoHasta, ...c, envios: undefined, estado: "pendiente", tipo: op.tipo, corridaId: null };
      estado.liquidadas.push(l);
      return l;
    }
    async crearCorrida(d: Record<string, unknown>) {
      return { id: 7, ...d, cantidad: 1, montoNeto: 354_600, creadaEn: new Date(), correoEnviadoA: null, correoEnviadoEn: null, correoError: null };
    }
    async buscarCorrida(id: number) {
      return id === 7
        ? { id: 7, tipo: "semanal", origen: "tarea", periodoDesde: "2026-11-09", periodoHasta: "2026-11-15", cantidad: 2, montoNeto: 600_000, creadaPor: null, creadaEn: new Date(), correoEnviadoA: null, correoEnviadoEn: null, correoError: null }
        : null;
    }
    async registrarCorreoCorrida() {}
    async listarCorridas() {
      return { items: [{ id: 7, tipo: "semanal" }], total: 1 };
    }
    async filasNomina() {
      return [
        { liquidacionId: 1049, proveedorId: 9, rut: "76.123.456-k", razonSocial: "Distribuidora Andina", emailContacto: "a@x.cl", banco: "BancoEstado", tipoCuenta: "vista", numeroCuenta: "0012-345", montoNeto: 400_000, comisionAnticipo: 0, periodoDesde: "2026-11-09", periodoHasta: "2026-11-15", tipo: "semanal" },
        { liquidacionId: 1050, proveedorId: 8, rut: "77.111.222-3", razonSocial: "Sin Cuenta SpA", emailContacto: null, banco: null, tipoCuenta: null, numeroCuenta: null, montoNeto: 200_000, comisionAnticipo: 0, periodoDesde: "2026-11-09", periodoHasta: "2026-11-15", tipo: "semanal" }
      ];
    }
  }
}));

const bearer = (sub: string) => ({ authorization: `Bearer ${jwt.sign({ sub, organizacionId: 1, rol: "x" }, SECRET)}` });

beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { liquidacionRoutes } = await import("./index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  app = Fastify();
  app.setErrorHandler(errorHandler);
  liquidacionRoutes.forEach((r) => app.route(r));
});

beforeEach(() => {
  estado.envios = [envio(1)];
  estado.abierta = null;
  estado.tareaOcupada = false;
  estado.liquidadas = [];
});

describe("deposito anticipado", () => {
  it("permisos: sin token 401, cliente 403, proveedor en revision 403 PROVEEDOR_EN_REVISION", async () => {
    expect((await app.inject({ method: "GET", url: "/liquidaciones/anticipada" })).statusCode).toBe(401);
    expect((await app.inject({ method: "GET", url: "/liquidaciones/anticipada", headers: bearer("6") })).statusCode).toBe(403);
    const r = await app.inject({ method: "POST", url: "/liquidaciones/anticipada", headers: bearer("5"), payload: { netoConfirmado: 1 } });
    expect(r.statusCode).toBe(403);
    expect(r.json().error.code).toBe("PROVEEDOR_EN_REVISION");
  });

  it("vista previa: neto $360.000 -> tramo 1,5% -> $5.400 de comision", async () => {
    const r = await app.inject({ method: "GET", url: "/liquidaciones/anticipada", headers: bearer("3") });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({
      disponible: true,
      acumulado: { envios: 1, montoBruto: 400_000, comision: 40_000, montoNeto: 360_000, desde: "2026-12-09" },
      comisionAnticipo: 5_400,
      netoARecibir: 354_600,
      tramo: "$300.000 a $1.999.999: 1,5% con tope de $10.000"
    });
  });

  it("confirmar: 201 con la liquidacion anticipada y su corrida", async () => {
    const r = await app.inject({ method: "POST", url: "/liquidaciones/anticipada", headers: bearer("3"), payload: { netoConfirmado: 354_600 } });
    expect(r.statusCode).toBe(201);
    expect(r.json()).toMatchObject({
      corridaId: 7,
      liquidacion: { id: 1050, proveedorId: 9, tipo: "anticipada", montoBruto: 400_000, comision: 40_000, comisionAnticipo: 5_400, montoNeto: 354_600, corridaId: 7 }
    });
  });

  it("409: neto distinto, tarea corriendo, anticipo abierto, sin pendientes; 400 sin netoConfirmado", async () => {
    const post = (payload: unknown) => app.inject({ method: "POST", url: "/liquidaciones/anticipada", headers: bearer("3"), payload: payload as object });
    expect((await post({ netoConfirmado: 1 })).json().error.code).toBe("ACUMULADO_CAMBIO");
    estado.tareaOcupada = true;
    const ocupada = await post({ netoConfirmado: 354_600 });
    expect([ocupada.statusCode, ocupada.json().error.code]).toEqual([409, "LIQUIDACION_EN_CURSO"]);
    estado.tareaOcupada = false;
    estado.abierta = { id: 1, tipo: "anticipada", estado: "pendiente" };
    expect((await post({ netoConfirmado: 354_600 })).json().error.code).toBe("ANTICIPO_ABIERTO");
    estado.abierta = null;
    estado.envios = [];
    expect((await post({ netoConfirmado: 0 })).json().error.code).toBe("SIN_PENDIENTES");
    expect((await post({})).statusCode).toBe(400);
    expect(estado.liquidadas).toHaveLength(0);
  });
});

describe("nominas de pago (admin)", () => {
  it("lista de corridas y Excel: solo con liquidar_proveedor", async () => {
    expect((await app.inject({ method: "GET", url: "/liquidaciones/corridas", headers: bearer("3") })).statusCode).toBe(403);
    const l = await app.inject({ method: "GET", url: "/liquidaciones/corridas", headers: bearer("1") });
    expect(l.json()).toMatchObject({ total: 1, pagina: 1, items: [{ id: 7 }] });
    expect((await app.inject({ method: "GET", url: "/liquidaciones/corridas/7/nomina", headers: bearer("3") })).statusCode).toBe(403);
    expect((await app.inject({ method: "GET", url: "/liquidaciones/corridas/99/nomina", headers: bearer("1") })).json().error.code).toBe("CORRIDA_NO_ENCONTRADA");
  });

  it("el Excel: hoja Nomina con una fila por proveedor pagable y hoja aparte para los sin datos bancarios", async () => {
    const r = await app.inject({ method: "GET", url: "/liquidaciones/corridas/7/nomina", headers: bearer("1") });
    expect(r.statusCode).toBe(200);
    expect(r.headers["content-type"]).toContain("spreadsheetml");
    expect(r.headers["content-disposition"]).toBe('attachment; filename="nomina-pago-7-semanal-2026-11-09.xlsx"');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(r.rawPayload as unknown as ArrayBuffer);
    expect(wb.worksheets.map((h) => h.name)).toEqual(["Nomina", "Resumen", "Sin datos bancarios"]);
    const nomina = wb.getWorksheet("Nomina")!;
    expect(nomina.getRow(1).values).toEqual([
      undefined, "N°", "RUT beneficiario", "Nombre beneficiario", "Código banco", "Banco", "Tipo de cuenta", "N° de cuenta", "Monto", "Glosa", "Email aviso", "ID liquidación"
    ]);
    expect(nomina.getRow(2).values).toEqual([
      undefined, 1, "76123456-K", "DISTRIBUIDORA ANDINA", "012", "BancoEstado", "Cuenta vista", "0012345", 400_000, "COTIZAPP LIQ 1049 09-11 AL 15-11", "a@x.cl", 1049
    ]);
    expect(nomina.rowCount).toBe(2);
    expect(wb.getWorksheet("Sin datos bancarios")!.getRow(2).getCell(8).value).toBe("banco, tipo de cuenta, número de cuenta");
  });
});
