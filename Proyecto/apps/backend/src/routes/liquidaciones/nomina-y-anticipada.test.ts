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

const envio = (id: number, subtotal = 400_000) => ({
  id, ordenId: id, proveedorId: 9, modalidad: "despacho", subtotal, costoDespacho: 0, comisionMonto: subtotal / 10, estado: "entregado",
  liquidacionId: null, actualizadoEn: new Date(`2026-12-0${id}T15:00:00Z`), ordenCodigo: `CM-9041${id}`, cliente: "Almacén Don Pepe"
});
const estado = {
  envios: [envio(1)],
  abierta: null as null | Record<string, unknown>,
  tareaOcupada: false,
  liquidadas: [] as Array<Record<string, unknown>>,
  envioIdsSolicitud: undefined as number[] | null | undefined,
  solicitud: null as null | Record<string, unknown> & { id: number; estado: string; proveedorId: number },
  filtrosSolicitudes: null as null | Record<string, unknown>
};
const solicitud = (extra: Record<string, unknown>) => ({
  id: 4, proveedorId: 9, proveedorNombre: "Distribuidora Andina", estado: "pendiente", cantidadEnvios: 1, montoBruto: 400_000, comision: 40_000,
  comisionAnticipo: 5_400, montoNeto: 354_600, envios: [], solicitadaEn: new Date("2026-12-12T13:00:00Z"), solicitadaPor: 3, resueltaEn: null,
  resueltaPor: null, motivoRechazo: null, liquidacionId: null, ...extra
});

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
    async estadoEnvios(_p: number, ids: number[]) {
      // El envio 8 es del proveedor pero sigue despachado; los demas no estan (ajenos o inexistentes).
      return ids.includes(8) ? [{ id: 8, estado: "despachado", liquidacionId: null, solicitudAnticipoId: null }] : [];
    }
    async solicitudesDelProveedor() {
      return estado.solicitud ? [estado.solicitud] : [];
    }
    async crearSolicitud(proveedorId: number, envioIds: number[] | null, calcular: (e: unknown[]) => Record<string, unknown>, actorId: number) {
      estado.envioIdsSolicitud = envioIds;
      const sel = estado.envios.filter((e) => !envioIds || envioIds.includes(e.id));
      const c = calcular(sel);
      estado.solicitud = solicitud({ proveedorId, solicitadaPor: actorId, cantidadEnvios: sel.length, ...c });
      return { resultado: "ok", solicitud: estado.solicitud };
    }
    async cerrarSolicitud(id: number, cierre: { estado: string; motivo?: string; proveedorId?: number; actorId: number }) {
      const s = estado.solicitud;
      if (!s || s.id !== id || (cierre.proveedorId !== undefined && s.proveedorId !== cierre.proveedorId)) return { resultado: "no_existe" };
      if (s.estado !== "pendiente") return { resultado: "no_pendiente", solicitud: s };
      estado.solicitud = { ...s, estado: cierre.estado, motivoRechazo: cierre.motivo ?? null, resueltaPor: cierre.actorId };
      return { resultado: "ok", solicitud: estado.solicitud };
    }
    async aprobarSolicitud(id: number, calcular: (e: unknown[]) => Record<string, number>, actorId: number) {
      const s = estado.solicitud;
      if (!s || s.id !== id) return { resultado: "no_existe" };
      if (s.estado !== "pendiente") return { resultado: "no_pendiente", solicitud: s };
      const c = calcular(estado.envios);
      const l = { id: 1050, proveedorId: s.proveedorId, ...c, envios: undefined, estado: "pendiente", tipo: "anticipada", corridaId: null };
      estado.liquidadas.push(l);
      estado.solicitud = { ...s, estado: "aprobada", liquidacionId: 1050, resueltaPor: actorId };
      return { resultado: "ok", solicitud: estado.solicitud, liquidacion: l };
    }
    async buscarSolicitud(id: number) {
      return estado.solicitud?.id === id ? estado.solicitud : null;
    }
    async listarSolicitudes(f: Record<string, unknown>) {
      estado.filtrosSolicitudes = f;
      return { items: estado.solicitud ? [estado.solicitud] : [], total: estado.solicitud ? 1 : 0 };
    }
    async contactoProveedor() {
      return { nombre: "Distribuidora Andina", email: "a@x.cl" };
    }
    async correosAprobadores() {
      return ["admin@x.cl"];
    }
    async anticipoAbierto() {
      return estado.abierta;
    }
    async liquidarProveedor(proveedorId: number, rango: { periodoDesde: string; periodoHasta: string }, calcular: (e: unknown[]) => Record<string, number>, _a: unknown, op: { tipo: string; envioIds?: number[] }) {
      estado.envioIdsLiquidar = op.envioIds;
      const c = calcular(op.envioIds ? estado.envios.filter((e) => op.envioIds!.includes(e.id)) : estado.envios);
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
  estado.envioIdsSolicitud = undefined;
  estado.solicitud = null;
  estado.filtrosSolicitudes = null;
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
      acumulado: { envios: 1, montoBruto: 400_000, comision: 40_000, montoNeto: 360_000, desde: "2026-12-01" },
      comisionAnticipo: 5_400,
      netoARecibir: 354_600,
      tramo: "$300.000 a $1.999.999: 1,5% con tope de $10.000"
    });
  });

  it("solicitar: 201 con la solicitud pendiente (no liquida); la vista previa la muestra", async () => {
    const r = await app.inject({ method: "POST", url: "/liquidaciones/anticipada", headers: bearer("3"), payload: { netoConfirmado: 354_600 } });
    expect(r.statusCode).toBe(201);
    expect(r.json()).toEqual({
      solicitud: expect.objectContaining({ id: 4, estado: "pendiente", montoBruto: 400_000, comision: 40_000, comisionAnticipo: 5_400, montoNeto: 354_600, tramo: "$300.000 a $1.999.999: 1,5% con tope de $10.000" })
    });
    expect(estado.liquidadas).toHaveLength(0);
    const v = await app.inject({ method: "GET", url: "/liquidaciones/anticipada", headers: bearer("3") });
    expect(v.json()).toMatchObject({ disponible: false, motivo: "SOLICITUD_PENDIENTE", solicitudPendiente: { id: 4 }, solicitudes: [{ id: 4 }] });
  });

  it("409: neto distinto, anticipo abierto, sin pendientes; 400 sin netoConfirmado", async () => {
    const post = (payload: unknown) => app.inject({ method: "POST", url: "/liquidaciones/anticipada", headers: bearer("3"), payload: payload as object });
    expect((await post({ netoConfirmado: 1 })).json().error.code).toBe("ACUMULADO_CAMBIO");
    estado.abierta = { id: 1, tipo: "anticipada", estado: "pendiente" };
    expect((await post({ netoConfirmado: 354_600 })).json().error.code).toBe("ANTICIPO_ABIERTO");
    estado.abierta = null;
    estado.envios = [];
    expect((await post({ netoConfirmado: 0 })).json().error.code).toBe("SIN_PENDIENTES");
    expect((await post({})).statusCode).toBe(400);
    expect(estado.liquidadas).toHaveLength(0);
  });
});

describe("deposito anticipado con seleccion de entregas", () => {
  // Envio 1: neto $360.000 (tramo 1,5%); envio 2: neto $180.000 (tramo fijo). Juntos: $540.000.
  beforeEach(() => {
    estado.envios = [envio(1), envio(2, 200_000)];
  });

  it("GET sin ?envios: elegibles con folio y cliente, seleccion = todas", async () => {
    const r = await app.inject({ method: "GET", url: "/liquidaciones/anticipada", headers: bearer("3") });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({
      seleccion: [1, 2],
      acumulado: { envios: 2, montoNeto: 540_000 },
      comisionAnticipo: 8_100,
      elegibles: [
        { envioId: 1, ordenId: 1, ordenCodigo: "CM-90411", cliente: "Almacén Don Pepe", entregadoEn: "2026-12-01T15:00:00.000Z", montoBruto: 400_000, comision: 40_000, montoNeto: 360_000 },
        { envioId: 2, ordenCodigo: "CM-90412", montoNeto: 180_000 }
      ]
    });
  });

  it("GET ?envios=2: el tramo se calcula sobre la suma elegida", async () => {
    const r = await app.inject({ method: "GET", url: "/liquidaciones/anticipada?envios=2", headers: bearer("3") });
    expect(r.json()).toMatchObject({ seleccion: [2], acumulado: { envios: 1, montoNeto: 180_000 }, comisionAnticipo: 3_000, netoARecibir: 177_000, tramo: "Menos de $300.000: $3.000 fijo" });
    expect(r.json().elegibles).toHaveLength(2);
    expect((await app.inject({ method: "GET", url: "/liquidaciones/anticipada?envios=", headers: bearer("3") })).statusCode).toBe(400);
    expect((await app.inject({ method: "GET", url: "/liquidaciones/anticipada?envios=1,x", headers: bearer("3") })).json().error.code).toBe("VALIDACION");
  });

  it("POST { envios, netoConfirmado }: la solicitud lleva solo esos", async () => {
    const r = await app.inject({ method: "POST", url: "/liquidaciones/anticipada", headers: bearer("3"), payload: { envios: [2], netoConfirmado: 177_000 } });
    expect(r.statusCode).toBe(201);
    expect(r.json().solicitud).toMatchObject({ cantidadEnvios: 1, montoNeto: 177_000, comisionAnticipo: 3_000 });
    expect(estado.envioIdsSolicitud).toEqual([2]);
  });

  it("409 ENVIO_NO_ELEGIBLE con la lista y su motivo (GET y POST)", async () => {
    const post = await app.inject({ method: "POST", url: "/liquidaciones/anticipada", headers: bearer("3"), payload: { envios: [2, 8, 77], netoConfirmado: 1 } });
    expect(post.statusCode).toBe(409);
    expect(post.json().error).toMatchObject({
      code: "ENVIO_NO_ELEGIBLE",
      detalle: { envios: [{ envioId: 8, motivo: "NO_ENTREGADO" }, { envioId: 77, motivo: "NO_ENCONTRADO" }] }
    });
    const get = await app.inject({ method: "GET", url: "/liquidaciones/anticipada?envios=77", headers: bearer("3") });
    expect([get.statusCode, get.json().error.code]).toEqual([409, "ENVIO_NO_ELEGIBLE"]);
    expect(estado.liquidadas).toHaveLength(0);
  });

  it("compatibilidad: POST solo con netoConfirmado pide todas", async () => {
    const r = await app.inject({ method: "POST", url: "/liquidaciones/anticipada", headers: bearer("3"), payload: { netoConfirmado: 531_900 } });
    expect(r.statusCode).toBe(201);
    expect(r.json().solicitud.cantidadEnvios).toBe(2);
    expect(estado.envioIdsSolicitud).toEqual([1, 2]);
  });
});

describe("solicitudes de anticipo: cancelar (proveedor), aprobar y rechazar (admin)", () => {
  beforeEach(() => {
    estado.solicitud = solicitud({});
  });
  const post = (url: string, sub: string, payload?: object) => app.inject({ method: "POST", url, headers: bearer(sub), payload });

  it("cancelar: el proveedor dueño; ajena o inexistente 404; ya cerrada 409", async () => {
    expect((await post("/liquidaciones/anticipada/solicitudes/4/cancelar", "1")).statusCode).toBe(403); // el admin no es proveedor
    expect((await post("/liquidaciones/anticipada/solicitudes/99/cancelar", "3")).json().error.code).toBe("SOLICITUD_NO_ENCONTRADA");
    const r = await post("/liquidaciones/anticipada/solicitudes/4/cancelar", "3");
    expect([r.statusCode, r.json().solicitud.estado]).toEqual([200, "cancelada"]);
    expect((await post("/liquidaciones/anticipada/solicitudes/4/cancelar", "3")).json().error.code).toBe("SOLICITUD_NO_PENDIENTE");
  });

  it("admin: lista con filtros y detalle; el proveedor no entra", async () => {
    expect((await app.inject({ method: "GET", url: "/liquidaciones/solicitudes", headers: bearer("3") })).statusCode).toBe(403);
    const l = await app.inject({ method: "GET", url: "/liquidaciones/solicitudes?estado=pendiente&proveedorId=9&desde=2026-12-12&hasta=2026-12-12", headers: bearer("1") });
    expect(l.json()).toMatchObject({ total: 1, items: [{ id: 4, tramo: "$300.000 a $1.999.999: 1,5% con tope de $10.000" }] });
    expect(estado.filtrosSolicitudes).toMatchObject({ estado: "pendiente", proveedorId: 9, desde: new Date("2026-12-12T03:00:00.000Z"), hasta: new Date("2026-12-13T03:00:00.000Z") });
    expect((await app.inject({ method: "GET", url: "/liquidaciones/solicitudes?estado=x", headers: bearer("1") })).statusCode).toBe(400);
    expect((await app.inject({ method: "GET", url: "/liquidaciones/solicitudes/4", headers: bearer("1") })).json()).toMatchObject({ id: 4, estado: "pendiente" });
    expect((await app.inject({ method: "GET", url: "/liquidaciones/solicitudes/5", headers: bearer("1") })).statusCode).toBe(404);
  });

  it("aprobar: 200 con solicitud, liquidacion anticipada y corrida; con la tarea corriendo 409; neto distinto 409 con el calculo", async () => {
    expect((await post("/liquidaciones/solicitudes/4/aprobar", "3", { netoConfirmado: 354_600 })).statusCode).toBe(403);
    const distinto = await post("/liquidaciones/solicitudes/4/aprobar", "1", { netoConfirmado: 1 });
    expect(distinto.json().error).toMatchObject({ code: "ACUMULADO_CAMBIO", detalle: { montoNeto: 354_600, comisionAnticipo: 5_400 } });
    estado.tareaOcupada = true;
    expect((await post("/liquidaciones/solicitudes/4/aprobar", "1", { netoConfirmado: 354_600 })).json().error.code).toBe("LIQUIDACION_EN_CURSO");
    estado.tareaOcupada = false;
    const r = await post("/liquidaciones/solicitudes/4/aprobar", "1", { netoConfirmado: 354_600 });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({
      corridaId: 7,
      solicitud: { id: 4, estado: "aprobada", liquidacionId: 1050, resueltaPor: 1 },
      liquidacion: { id: 1050, tipo: "anticipada", montoBruto: 400_000, comision: 40_000, comisionAnticipo: 5_400, montoNeto: 354_600, corridaId: 7 }
    });
    expect((await post("/liquidaciones/solicitudes/4/aprobar", "1", { netoConfirmado: 354_600 })).json().error.code).toBe("SOLICITUD_NO_PENDIENTE");
  });

  it("rechazar: motivo obligatorio; 200 con la solicitud rechazada", async () => {
    expect((await post("/liquidaciones/solicitudes/4/rechazar", "1", {})).statusCode).toBe(400);
    const r = await post("/liquidaciones/solicitudes/4/rechazar", "1", { motivo: "Reclamo abierto por la orden" });
    expect(r.json().solicitud).toMatchObject({ estado: "rechazada", motivoRechazo: "Reclamo abierto por la orden" });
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
