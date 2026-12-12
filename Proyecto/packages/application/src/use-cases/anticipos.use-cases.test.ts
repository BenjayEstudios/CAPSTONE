import { describe, expect, it } from "vitest";
import type {
  CalculoLiquidacion,
  CorreoSaliente,
  CorridaLiquidacion,
  GeneradorNominaPago,
  Liquidacion,
  LiquidacionRepository,
  OrdenEnvio,
  ServicioCorreo,
  SolicitudAnticipo,
  UsuarioRepository
} from "@cotizapp/domain";
import {
  aprobarSolicitudAnticipo,
  cancelarSolicitudAnticipo,
  listarSolicitudesAnticipo,
  obtenerSolicitudAnticipo,
  rechazarSolicitudAnticipo,
  solicitarAnticipo,
  vistaPreviaAnticipo,
  type CandadoLiquidaciones
} from "./anticipos.use-cases.js";
import { generarLiquidacionesConNomina } from "./liquidaciones.use-cases.js";

// Deposito anticipado (2026-12-12): seleccion de entregas, solicitud del
// proveedor (reserva) y aprobacion o rechazo del admin.

type Envio = OrdenEnvio & { solicitudAnticipoId: number | null };
const falla = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as { statusCode: number; code: string; detalle?: unknown });

const envio = (id: number, proveedorId: number, cierre: string, extra: Partial<Envio> = {}): Envio => ({
  id, ordenId: 100 + id, proveedorId, modalidad: "despacho", puntoRetiroId: null, direccionEntregaId: null, plazoHoras: null,
  costoDespacho: 0, subtotal: 100_000, comisionPct: "10.00", comisionMonto: 10_000, estado: "entregado", liquidacionId: null,
  montoBrutoLiquidado: null, comisionLiquidada: null, montoNetoLiquidado: null, solicitudAnticipoId: null, actualizadoEn: new Date(cierre), ...extra
});

function repoMem(envios: Envio[]) {
  const liquidaciones: Liquidacion[] = [];
  const corridas: CorridaLiquidacion[] = [];
  const solicitudes: SolicitudAnticipo[] = [];
  const auditoria: Array<{ entidad: string; accion: string; actorId: number | null }> = [];
  const libre = (e: Envio) => e.estado === "entregado" && e.liquidacionId === null && e.solicitudAnticipoId === null;
  const liquidar = (proveedorId: number, sel: Envio[], c: CalculoLiquidacion, periodo: { periodoDesde: string; periodoHasta: string }, tipo: Liquidacion["tipo"]) => {
    const l: Liquidacion = {
      id: liquidaciones.length + 1, proveedorId, ...periodo, montoBruto: c.montoBruto, comision: c.comision, montoNeto: c.montoNeto,
      estado: "pendiente", pagadaEn: null, tipo, comisionAnticipo: c.comisionAnticipo ?? 0, corridaId: null
    };
    liquidaciones.push(l);
    for (const x of c.envios) sel.find((e) => e.id === x.envioId)!.liquidacionId = l.id;
    return l;
  };
  const copia = (s: SolicitudAnticipo) => ({ ...s, envios: [...s.envios] });
  const repo: LiquidacionRepository = {
    async proveedoresConPendientes(r) {
      return [...new Set(envios.filter((e) => libre(e) && e.actualizadoEn >= r.desde && e.actualizadoEn < r.hasta).map((e) => e.proveedorId))].sort();
    },
    async liquidarProveedor(proveedorId, r, calcular, actorId, opciones = {}) {
      const sel = envios.filter((e) => e.proveedorId === proveedorId && libre(e) && e.actualizadoEn >= r.desde && e.actualizadoEn < r.hasta);
      if (!sel.length) return null;
      auditoria.push({ entidad: "liquidacion", accion: "crear", actorId });
      return liquidar(proveedorId, sel, calcular(sel), r, opciones.tipo ?? "semanal");
    },
    async enviosPendientes(proveedorId) {
      return envios
        .filter((e) => e.proveedorId === proveedorId && libre(e))
        .sort((a, b) => a.actualizadoEn.getTime() - b.actualizadoEn.getTime() || a.id - b.id)
        .map((e) => ({ ...e, ordenCodigo: `CM-${e.ordenId}`, cliente: "Almacén Don Pepe" }));
    },
    async estadoEnvios(proveedorId, ids) {
      return envios
        .filter((e) => e.proveedorId === proveedorId && ids.includes(e.id))
        .map((e) => ({ id: e.id, estado: e.estado, liquidacionId: e.liquidacionId, solicitudAnticipoId: e.solicitudAnticipoId }));
    },
    async anticipoAbierto(proveedorId) {
      return liquidaciones.find((l) => l.proveedorId === proveedorId && l.tipo === "anticipada" && l.estado === "pendiente") ?? null;
    },
    async crearSolicitud(proveedorId, envioIds, calcular, actorId) {
      const abierta = solicitudes.find((s) => s.proveedorId === proveedorId && s.estado === "pendiente");
      if (abierta) return { resultado: "pendiente_existente", solicitud: copia(abierta) };
      const sel = (await repo.enviosPendientes(proveedorId)).filter((e) => !envioIds || envioIds.includes(e.id));
      const faltan = (envioIds ?? []).filter((id) => !sel.some((e) => e.id === id));
      if (faltan.length) return { resultado: "no_elegibles", envioIds: faltan };
      if (!sel.length) return { resultado: "sin_envios" };
      const c = calcular(sel);
      const s: SolicitudAnticipo = {
        id: solicitudes.length + 1, proveedorId, proveedorNombre: `Proveedor ${proveedorId}`, estado: "pendiente", cantidadEnvios: sel.length,
        montoBruto: c.montoBruto, comision: c.comision, comisionAnticipo: c.comisionAnticipo, montoNeto: c.montoNeto, envios: c.envios,
        solicitadaEn: new Date("2026-12-12T13:00:00Z"), solicitadaPor: actorId, resueltaEn: null, resueltaPor: null, motivoRechazo: null, liquidacionId: null
      };
      solicitudes.push(s);
      for (const e of sel) envios.find((x) => x.id === e.id)!.solicitudAnticipoId = s.id;
      auditoria.push({ entidad: "liquidacion_solicitud", accion: "crear", actorId });
      return { resultado: "ok", solicitud: copia(s) };
    },
    async aprobarSolicitud(id, calcular, actorId) {
      const s = solicitudes.find((x) => x.id === id);
      if (!s) return { resultado: "no_existe" };
      if (s.estado !== "pendiente") return { resultado: "no_pendiente", solicitud: copia(s) };
      const sel = envios.filter((e) => e.solicitudAnticipoId === id && e.estado === "entregado" && e.liquidacionId === null);
      const perdidos = s.envios.map((e) => e.envioId).filter((x) => !sel.some((e) => e.id === x));
      if (perdidos.length) return { resultado: "envios_perdidos", envioIds: perdidos };
      const c = calcular(sel);
      const l = liquidar(s.proveedorId, sel, c, c, "anticipada");
      Object.assign(s, {
        estado: "aprobada", liquidacionId: l.id, resueltaPor: actorId, resueltaEn: new Date(),
        montoBruto: l.montoBruto, comision: l.comision, comisionAnticipo: l.comisionAnticipo, montoNeto: l.montoNeto
      });
      auditoria.push({ entidad: "liquidacion_solicitud", accion: "aprobar", actorId });
      return { resultado: "ok", solicitud: copia(s), liquidacion: l };
    },
    async cerrarSolicitud(id, cierre) {
      const s = solicitudes.find((x) => x.id === id);
      if (!s || (cierre.proveedorId !== undefined && s.proveedorId !== cierre.proveedorId)) return { resultado: "no_existe" };
      if (s.estado !== "pendiente") return { resultado: "no_pendiente", solicitud: copia(s) };
      Object.assign(s, { estado: cierre.estado, resueltaPor: cierre.actorId, resueltaEn: new Date(), motivoRechazo: cierre.motivo ?? null });
      for (const e of envios) if (e.solicitudAnticipoId === id) e.solicitudAnticipoId = null;
      auditoria.push({ entidad: "liquidacion_solicitud", accion: "editar", actorId: cierre.actorId });
      return { resultado: "ok", solicitud: copia(s) };
    },
    async buscarSolicitud(id) {
      const s = solicitudes.find((x) => x.id === id);
      return s ? copia(s) : null;
    },
    async listarSolicitudes(f) {
      const items = solicitudes
        .filter((s) => (!f.estado || s.estado === f.estado) && (f.proveedorId === undefined || s.proveedorId === f.proveedorId))
        .filter((s) => (!f.desde || s.solicitadaEn >= f.desde) && (!f.hasta || s.solicitadaEn < f.hasta))
        .reverse();
      return { items: items.slice((f.pagina - 1) * f.tamano, f.pagina * f.tamano).map(copia), total: items.length };
    },
    async solicitudesDelProveedor(proveedorId, limite) {
      return solicitudes.filter((s) => s.proveedorId === proveedorId).reverse().slice(0, limite).map(copia);
    },
    async contactoProveedor() {
      return { nombre: "Distribuidora Los Andes", email: "ventas@losandes.test" };
    },
    async correosAprobadores() {
      return ["admin@cotizapp.test", "finanzas@cotizapp.test"];
    },
    async crearCorrida(d) {
      const ls = liquidaciones.filter((l) => d.liquidacionIds.includes(l.id));
      const c: CorridaLiquidacion = {
        id: corridas.length + 1, tipo: d.tipo, origen: d.origen, periodoDesde: d.periodoDesde, periodoHasta: d.periodoHasta, cantidad: ls.length,
        montoNeto: ls.reduce((a, l) => a + l.montoNeto, 0), creadaPor: d.creadaPor, creadaEn: new Date(), correoEnviadoA: null, correoEnviadoEn: null, correoError: null
      };
      corridas.push(c);
      for (const l of ls) l.corridaId = c.id;
      return c;
    },
    async registrarCorreoCorrida() {},
    async listarCorridas() {
      return { items: corridas, total: corridas.length };
    },
    async buscarCorrida(id) {
      return corridas.find((c) => c.id === id) ?? null;
    },
    async filasNomina(corridaId) {
      return liquidaciones
        .filter((l) => l.corridaId === corridaId)
        .map((l) => ({
          liquidacionId: l.id, proveedorId: l.proveedorId, rut: "76.123.456-k", razonSocial: "Distribuidora Los Andes", emailContacto: null, banco: "Banco de Chile",
          tipoCuenta: "corriente" as const, numeroCuenta: "00-001-48213-02", montoNeto: l.montoNeto, comisionAnticipo: l.comisionAnticipo,
          periodoDesde: l.periodoDesde, periodoHasta: l.periodoHasta, tipo: l.tipo
        }));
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
  return { repo, envios, liquidaciones, corridas, solicitudes, auditoria };
}

const usuarios = (orgId = 2, tipo: "proveedor" | "cliente" = "proveedor") =>
  ({
    async buscarPorId(id: number) {
      return { usuario: { id, estado: "activo" }, organizacion: { id: orgId, tipo, estado: "activa" }, rol: { permisos: { ver_ordenes_propias: "total" } } };
    }
  }) as unknown as UsuarioRepository;

const generador: GeneradorNominaPago = {
  extension: "xlsx",
  mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  async generar() {
    return new Uint8Array([0x50, 0x4b, 3, 4]);
  }
};

function correoMem() {
  const enviados: CorreoSaliente[] = [];
  const servicio: ServicioCorreo = {
    async enviar(c) {
      enviados.push(c);
    }
  };
  return { servicio, enviados };
}

const candadoLibre: CandadoLiquidaciones = async (fn) => ({ ocupada: false, valor: await fn() });
const candadoOcupado: CandadoLiquidaciones = async () => ({ ocupada: true });

// Martes 2026-12-15, 09:00 en Chile: la semana anterior es 07-12 al 13-12.
const MARTES = new Date("2026-12-15T12:00:00Z");
const PROVEEDOR = 5; // usuario del proveedor (org 2)
const ADMIN = 1;

// Los Andes (org 2): envio 1 neto $270.000, envio 2 neto $1.800.000, envio 3 aun despachado,
// envio 4 ya liquidado; el envio 5 es de otro proveedor (org 3).
const base = () =>
  repoMem([
    envio(1, 2, "2026-12-09T15:00:00Z", { subtotal: 300_000, comisionMonto: 30_000 }),
    envio(2, 2, "2026-12-11T15:00:00Z", { subtotal: 2_000_000, comisionMonto: 200_000 }),
    envio(3, 2, "2026-12-12T15:00:00Z", { estado: "despachado" }),
    envio(4, 2, "2026-12-08T15:00:00Z", { liquidacionId: 40 }),
    envio(5, 3, "2026-12-10T15:00:00Z")
  ]);

const deps = (repo: LiquidacionRepository, correo = correoMem(), candado: CandadoLiquidaciones = candadoLibre) => ({
  liquidacionRepository: repo,
  usuarioRepository: usuarios(),
  generadorNomina: generador,
  servicioCorreo: correo.servicio,
  correoBanco: ["pagos@banco.test"],
  urlAdmin: "https://admin.x.cl",
  urlEcommerce: "https://x.cl",
  candado,
  ahora: () => MARTES
});
const detalle = (e: unknown) => (e as { detalle?: { envios: unknown[] } }).detalle?.envios;

describe("vista previa con seleccion", () => {
  it("elegibles: solo lo entregado, sin liquidar y sin reservar; el tramo cambia segun la suma elegida", async () => {
    const { repo } = base();
    const todo = await vistaPreviaAnticipo(deps(repo))(PROVEEDOR);
    expect(todo.elegibles.map((e) => e.envioId)).toEqual([1, 2]);
    expect(todo.elegibles[0]).toEqual({
      envioId: 1, ordenId: 101, ordenCodigo: "CM-101", cliente: "Almacén Don Pepe", entregadoEn: new Date("2026-12-09T15:00:00Z"),
      montoBruto: 300_000, comision: 30_000, montoNeto: 270_000
    });
    // $2.070.000 -> 1% = $20.700
    expect(todo).toMatchObject({ seleccion: [1, 2], acumulado: { envios: 2, montoNeto: 2_070_000 }, comisionAnticipo: 20_700, tramo: "$2.000.000 o más: 1% sin tope", solicitudPendiente: null, solicitudes: [] });
    // Solo el envio 1 ($270.000) -> $3.000 fijo
    expect(await vistaPreviaAnticipo(deps(repo))(PROVEEDOR, { envios: "1" })).toMatchObject({
      disponible: true, seleccion: [1], acumulado: { envios: 1, montoBruto: 300_000, comision: 30_000, montoNeto: 270_000, desde: "2026-12-09", hasta: "2026-12-15" },
      comisionAnticipo: 3_000, netoARecibir: 267_000, tramo: "Menos de $300.000: $3.000 fijo"
    });
    // Solo el envio 2 ($1.800.000) -> 1,5% con tope: $10.000
    expect(await vistaPreviaAnticipo(deps(repo))(PROVEEDOR, { envios: "2,2" })).toMatchObject({ seleccion: [2], comisionAnticipo: 10_000, netoARecibir: 1_790_000 });
  });

  it("409 ENVIO_NO_ELEGIBLE: ajeno o inexistente, no entregado, ya liquidado; 400 con ?envios= mal formado", async () => {
    const { repo } = base();
    const e = await falla(vistaPreviaAnticipo(deps(repo))(PROVEEDOR, { envios: "1,5,3,4,999" }));
    expect(e).toMatchObject({ statusCode: 409, code: "ENVIO_NO_ELEGIBLE" });
    expect(detalle(e)).toEqual([
      { envioId: 5, motivo: "NO_ENCONTRADO" },
      { envioId: 3, motivo: "NO_ENTREGADO" },
      { envioId: 4, motivo: "YA_LIQUIDADO" },
      { envioId: 999, motivo: "NO_ENCONTRADO" }
    ]);
    for (const malo of ["", "1,x", "0"]) expect(await falla(vistaPreviaAnticipo(deps(repo))(PROVEEDOR, { envios: malo }))).toMatchObject({ statusCode: 400 });
  });

  it("un cliente no puede verla (403)", async () => {
    const { repo } = base();
    expect(await falla(vistaPreviaAnticipo({ ...deps(repo), usuarioRepository: usuarios(9, "cliente") })(PROVEEDOR))).toMatchObject({ statusCode: 403 });
  });
});

describe("solicitud del proveedor", () => {
  it("seleccion parcial: crea la solicitud pendiente, reserva solo lo elegido, no liquida y avisa a los admins", async () => {
    const { repo, envios, liquidaciones, auditoria } = base();
    const correo = correoMem();
    const { solicitud } = await solicitarAnticipo(deps(repo, correo))(PROVEEDOR, { envios: [1], netoConfirmado: 267_000 });
    expect(solicitud).toMatchObject({
      id: 1, estado: "pendiente", cantidadEnvios: 1, montoBruto: 300_000, comision: 30_000, comisionAnticipo: 3_000, montoNeto: 267_000,
      tramo: "Menos de $300.000: $3.000 fijo", solicitadaPor: PROVEEDOR, liquidacionId: null
    });
    expect(solicitud.envios.map((e) => e.envioId)).toEqual([1]);
    expect(liquidaciones).toHaveLength(0);
    expect(envios.find((e) => e.id === 1)!.solicitudAnticipoId).toBe(1);
    expect(envios.find((e) => e.id === 2)!.solicitudAnticipoId).toBeNull();
    expect(auditoria).toContainEqual({ entidad: "liquidacion_solicitud", accion: "crear", actorId: PROVEEDOR });
    expect(correo.enviados).toHaveLength(1);
    expect(correo.enviados[0]).toMatchObject({ para: "admin@cotizapp.test, finanzas@cotizapp.test", asunto: "Solicitud de depósito anticipado #1 de Proveedor 2" });
    expect(correo.enviados[0]!.plantilla?.clave).toBe("solicitud_anticipo_admin");
    expect(correo.enviados[0]!.texto).toContain("$267.000");

    // La vista previa muestra la pendiente y ya no ofrece el envio reservado.
    const previa = await vistaPreviaAnticipo(deps(repo))(PROVEEDOR);
    expect(previa).toMatchObject({ disponible: false, motivo: "SOLICITUD_PENDIENTE", solicitudPendiente: { id: 1, estado: "pendiente" }, seleccion: [2] });
    expect(previa.elegibles.map((e) => e.envioId)).toEqual([2]);
    expect(previa.solicitudes.map((s) => s.id)).toEqual([1]);
    // Una pendiente a la vez; y el reservado no se puede pedir.
    expect(await falla(solicitarAnticipo(deps(repo))(PROVEEDOR, { envios: [2], netoConfirmado: 1_790_000 }))).toMatchObject({ statusCode: 409, code: "SOLICITUD_PENDIENTE" });
    expect(detalle(await falla(solicitarAnticipo(deps(repo))(PROVEEDOR, { envios: [1], netoConfirmado: 0 })))).toEqual([{ envioId: 1, motivo: "RESERVADO" }]);
  });

  it("la liquidacion semanal no toma lo reservado, si lo no elegido (sin comision de anticipo)", async () => {
    const { repo } = base();
    await solicitarAnticipo(deps(repo))(PROVEEDOR, { envios: [1], netoConfirmado: 267_000 });
    const semanal = await generarLiquidacionesConNomina({ liquidacionRepository: repo, generadorNomina: generador, ahora: () => MARTES })({}, null, "tarea");
    const losAndes = semanal.liquidaciones.filter((l) => l.proveedorId === 2);
    expect(losAndes).toHaveLength(1);
    expect(losAndes[0]).toMatchObject({ tipo: "semanal", montoNeto: 1_800_000, comisionAnticipo: 0 });
  });

  it("409 ACUMULADO_CAMBIO con el neto de otra seleccion; 400 con envios vacio; sin envios = todas (compatibilidad)", async () => {
    const { repo, solicitudes } = base();
    expect(await falla(solicitarAnticipo(deps(repo))(PROVEEDOR, { envios: [1], netoConfirmado: 2_049_300 }))).toMatchObject({ code: "ACUMULADO_CAMBIO" });
    expect(await falla(solicitarAnticipo(deps(repo))(PROVEEDOR, { envios: [], netoConfirmado: 0 }))).toMatchObject({ statusCode: 400, code: "VALIDACION" });
    expect(solicitudes).toHaveLength(0);
    const { solicitud } = await solicitarAnticipo(deps(repo))(PROVEEDOR, { netoConfirmado: 2_049_300 });
    expect(solicitud).toMatchObject({ cantidadEnvios: 2, comisionAnticipo: 20_700, montoNeto: 2_049_300 });
  });

  it("sin entregas: SIN_PENDIENTES; neto que no cubre la comision: MONTO_INSUFICIENTE", async () => {
    const vacio = repoMem([]).repo;
    expect(await falla(solicitarAnticipo(deps(vacio))(PROVEEDOR, { netoConfirmado: 0 }))).toMatchObject({ statusCode: 409, code: "SIN_PENDIENTES" });
    const chico = repoMem([envio(1, 2, "2026-12-09T15:00:00Z", { subtotal: 3_000, comisionMonto: 0 })]).repo;
    expect(await vistaPreviaAnticipo(deps(chico))(PROVEEDOR)).toMatchObject({ disponible: false, motivo: "MONTO_INSUFICIENTE", comisionAnticipo: 3_000 });
  });

  it("cancelar: libera las entregas; una ajena es 404 y una ya cerrada 409", async () => {
    const { repo, envios } = base();
    await solicitarAnticipo(deps(repo))(PROVEEDOR, { envios: [1, 2], netoConfirmado: 2_049_300 });
    expect(await falla(cancelarSolicitudAnticipo({ ...deps(repo), usuarioRepository: usuarios(3) })(PROVEEDOR, 1))).toMatchObject({ statusCode: 404, code: "SOLICITUD_NO_ENCONTRADA" });
    const { solicitud } = await cancelarSolicitudAnticipo(deps(repo))(PROVEEDOR, 1);
    expect(solicitud).toMatchObject({ estado: "cancelada", resueltaPor: PROVEEDOR });
    expect(envios.filter((e) => e.solicitudAnticipoId !== null)).toHaveLength(0);
    expect(await falla(cancelarSolicitudAnticipo(deps(repo))(PROVEEDOR, 1))).toMatchObject({ statusCode: 409, code: "SOLICITUD_NO_PENDIENTE" });
    expect((await vistaPreviaAnticipo(deps(repo))(PROVEEDOR)).disponible).toBe(true);
  });
});

describe("aprobacion y rechazo del admin", () => {
  const conSolicitud = async () => {
    const m = base();
    await solicitarAnticipo(deps(m.repo))(PROVEEDOR, { envios: [1], netoConfirmado: 267_000 });
    return m;
  };

  it("aprobar: liquida lo reservado (anticipada), crea la corrida con su Excel, avisa al banco y al proveedor", async () => {
    const { repo, liquidaciones, corridas, auditoria } = await conSolicitud();
    const correo = correoMem();
    const r = await aprobarSolicitudAnticipo(deps(repo, correo))(1, { netoConfirmado: 267_000 }, ADMIN);
    expect(r.liquidacion).toMatchObject({
      tipo: "anticipada", proveedorId: 2, montoBruto: 300_000, comision: 30_000, comisionAnticipo: 3_000, montoNeto: 267_000,
      periodoDesde: "2026-12-09", periodoHasta: "2026-12-15", corridaId: 1
    });
    expect(r.solicitud).toMatchObject({ estado: "aprobada", liquidacionId: r.liquidacion.id, resueltaPor: ADMIN });
    expect(r.corridaId).toBe(1);
    expect(liquidaciones).toHaveLength(1);
    expect(corridas[0]).toMatchObject({ tipo: "anticipada", origen: "proveedor", creadaPor: ADMIN, montoNeto: 267_000 });
    expect(auditoria).toContainEqual({ entidad: "liquidacion_solicitud", accion: "aprobar", actorId: ADMIN });
    expect(correo.enviados.map((c) => [c.para, c.plantilla?.clave])).toEqual([
      ["pagos@banco.test", "nomina_liquidaciones"],
      ["ventas@losandes.test", "anticipo_resuelto"]
    ]);
    expect(correo.enviados[1]!.asunto).toBe("Tu depósito anticipado: aprobado");
    // Ya no esta pendiente; y el proveedor ve el anticipo abierto (sin pagar).
    expect(await falla(aprobarSolicitudAnticipo(deps(repo))(1, { netoConfirmado: 267_000 }, ADMIN))).toMatchObject({ statusCode: 409, code: "SOLICITUD_NO_PENDIENTE" });
    expect(await vistaPreviaAnticipo(deps(repo))(PROVEEDOR)).toMatchObject({ motivo: "ANTICIPO_ABIERTO", solicitudes: [{ id: 1, estado: "aprobada" }] });
  });

  it("si el monto cambio: 409 ACUMULADO_CAMBIO con el calculo nuevo, y se aprueba confirmando ese neto", async () => {
    const { repo, envios, liquidaciones } = await conSolicitud();
    envios.find((e) => e.id === 1)!.subtotal = 290_000; // p. ej. una correccion despues de solicitar
    const e = await falla(aprobarSolicitudAnticipo(deps(repo))(1, { netoConfirmado: 267_000 }, ADMIN));
    expect(e).toMatchObject({ statusCode: 409, code: "ACUMULADO_CAMBIO", detalle: { montoBruto: 290_000, comision: 30_000, comisionAnticipo: 3_000, montoNeto: 257_000, tramo: "Menos de $300.000: $3.000 fijo" } });
    expect(liquidaciones).toHaveLength(0);
    const r = await aprobarSolicitudAnticipo(deps(repo))(1, { netoConfirmado: 257_000 }, ADMIN);
    expect(r.liquidacion.montoNeto).toBe(257_000);
    // La solicitud aprobada queda con los montos liquidados.
    expect(r.solicitud).toMatchObject({ montoBruto: 290_000, montoNeto: 257_000 });
  });

  it("con la tarea de liquidaciones corriendo: 409 LIQUIDACION_EN_CURSO y nada cambia; 404 si no existe", async () => {
    const { repo, liquidaciones, solicitudes } = await conSolicitud();
    expect(await falla(aprobarSolicitudAnticipo(deps(repo, correoMem(), candadoOcupado))(1, { netoConfirmado: 267_000 }, ADMIN))).toMatchObject({ code: "LIQUIDACION_EN_CURSO" });
    expect(liquidaciones).toHaveLength(0);
    expect(solicitudes[0]!.estado).toBe("pendiente");
    expect(await falla(aprobarSolicitudAnticipo(deps(repo))(99, { netoConfirmado: 1 }, ADMIN))).toMatchObject({ statusCode: 404, code: "SOLICITUD_NO_ENCONTRADA" });
  });

  it("rechazar: motivo obligatorio, libera las entregas (las toma el martes) y avisa al proveedor con el motivo", async () => {
    const { repo, envios } = await conSolicitud();
    expect(await falla(rechazarSolicitudAnticipo(deps(repo))(1, {}, ADMIN))).toMatchObject({ statusCode: 400 });
    expect(await falla(rechazarSolicitudAnticipo(deps(repo))(1, { motivo: "no" }, ADMIN))).toMatchObject({ statusCode: 400 });
    const correo = correoMem();
    const { solicitud } = await rechazarSolicitudAnticipo(deps(repo, correo))(1, { motivo: "  Hay un reclamo abierto por la orden CM-101  " }, ADMIN);
    expect(solicitud).toMatchObject({ estado: "rechazada", motivoRechazo: "Hay un reclamo abierto por la orden CM-101", resueltaPor: ADMIN });
    expect(envios.find((e) => e.id === 1)!.solicitudAnticipoId).toBeNull();
    expect(correo.enviados[0]).toMatchObject({ para: "ventas@losandes.test", asunto: "Tu depósito anticipado: rechazado" });
    expect(correo.enviados[0]!.texto).toContain("Motivo del rechazo: Hay un reclamo abierto por la orden CM-101");
    expect(await falla(rechazarSolicitudAnticipo(deps(repo))(1, { motivo: "otra vez" }, ADMIN))).toMatchObject({ code: "SOLICITUD_NO_PENDIENTE" });
    const semanal = await generarLiquidacionesConNomina({ liquidacionRepository: repo, ahora: () => MARTES })({}, null, "tarea");
    expect(semanal.liquidaciones.find((l) => l.proveedorId === 2)!.montoNeto).toBe(2_070_000);
  });

  it("listar y ver: filtros por estado, proveedor y fecha (hora de Chile)", async () => {
    const { repo } = await conSolicitud();
    const lista = await listarSolicitudesAnticipo(deps(repo))({ estado: "pendiente", proveedorId: "2", desde: "2026-12-12", hasta: "2026-12-12" });
    expect(lista).toMatchObject({ total: 1, pagina: 1, totalPaginas: 1, items: [{ id: 1, tramo: "Menos de $300.000: $3.000 fijo" }] });
    expect((await listarSolicitudesAnticipo(deps(repo))({ desde: "2026-12-13" })).total).toBe(0);
    expect((await listarSolicitudesAnticipo(deps(repo))({ estado: "aprobada" })).total).toBe(0);
    expect(await falla(listarSolicitudesAnticipo(deps(repo))({ estado: "otra" }))).toMatchObject({ statusCode: 400 });
    expect(await falla(listarSolicitudesAnticipo(deps(repo))({ desde: "2026-12-12", hasta: "2026-12-01" }))).toMatchObject({ statusCode: 400 });
    expect(await obtenerSolicitudAnticipo(deps(repo))(1)).toMatchObject({ id: 1, estado: "pendiente" });
    expect(await falla(obtenerSolicitudAnticipo(deps(repo))(7))).toMatchObject({ statusCode: 404 });
  });
});
