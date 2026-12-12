import { describe, expect, it } from "vitest";
import type {
  ContextoEmision,
  CorreoSaliente,
  DocumentoTributario,
  DocumentoTributarioRepository,
  NuevoDocumento,
  Orden,
  OrdenEnvio,
  OrdenLinea,
  OrdenRepository,
  PlanAnulacion,
  PlanEmision,
  PlanReembolso,
  RegistroAuditoria,
  ServicioCorreo,
  UsuarioRepository
} from "@cotizapp/domain";
import { ErrorAplicacion } from "../errors.js";
import {
  anularLineasVenta,
  cambiarEstadoEnvioConAviso,
  detalleVentaProveedor,
  eventoHistorial,
  notificarEstadoEnvio,
  resumenVentasProveedor
} from "./ventas-proveedor.use-cases.js";

// Ordenes de venta del proveedor (2026-12-12): detalle, resumen, anulacion con
// reembolso y correo al comprador por cambio de estado.

const falla = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as ErrorAplicacion);

const ctxUsuario = (id: number, tipo: string, orgId: number) => ({
  usuario: { id, estado: "activo", organizacionId: orgId, nombre: `U${id}`, email: `u${id}@x.cl` },
  rol: { permisos: { ver_ordenes_propias: "total" } },
  organizacion: { id: orgId, tipo, estado: "activa" }
});
const usuarios: Record<number, unknown> = {
  3: ctxUsuario(3, "proveedor", 2), // proveedor dueno del envio 1
  8: ctxUsuario(8, "proveedor", 9), // otro proveedor
  5: { ...ctxUsuario(5, "cliente", 4), usuario: { id: 5, estado: "activo", organizacionId: 4, nombre: "Ana", email: "ana@x.cl" } }
};
const usuarioRepository = { buscarPorId: async (id: number) => usuarios[id] ?? null } as unknown as UsuarioRepository;

const linea = (id: number, total: number, extra: Partial<OrdenLinea> = {}): OrdenLinea => ({
  id, ordenEnvioId: 1, ofertaId: id, productoId: id, nombreProducto: `Producto ${id}`, formato: "Caja", precioUnitario: total, cantidad: 1, totalLinea: total,
  anuladaEn: null, motivoAnulacion: null, detalleAnulacion: null, ...extra
});

function escenario(opciones: { estadoEnvio?: OrdenEnvio["estado"]; orden?: Partial<Orden>; correoFalla?: boolean; reembolsoFalla?: boolean } = {}) {
  const orden: Orden = {
    id: 100, codigo: "CM-100", usuarioId: 5, organizacionId: 4, direccionEntregaId: 1, subtotal: 8000, costoDespachoTotal: 1500,
    comisionTotal: 800, total: 9500, requiereFactura: false, estado: "pagada", medioPago: "tarjeta", estadoPago: "pagado",
    referenciaPasarela: "sim-1", creadaEn: new Date("2026-12-10T12:00:00Z"), pagadoEn: new Date("2026-12-10T12:05:00Z"), ...opciones.orden
  };
  const envioBase = (id: number, proveedorId: number, subtotal: number, despacho: number): OrdenEnvio => ({
    id, ordenId: 100, proveedorId, modalidad: "despacho", puntoRetiroId: null, direccionEntregaId: 1, plazoHoras: 48, costoDespacho: despacho,
    subtotal, comisionPct: "10.00", comisionMonto: Math.round(subtotal / 10), estado: "por_despachar", liquidacionId: null,
    montoBrutoLiquidado: null, comisionLiquidada: null, montoNetoLiquidado: null, actualizadoEn: new Date()
  });
  const envios = [envioBase(1, 2, 5000, 1000), envioBase(2, 9, 3000, 500)];
  envios[0]!.estado = opciones.estadoEnvio ?? "en_preparacion";
  const lineas: OrdenLinea[] = [linea(11, 2000), linea(12, 3000)];
  const st = { orden, envios, lineas, auditoria: [] as RegistroAuditoria[], correos: [] as CorreoSaliente[], docs: [] as DocumentoTributario[], devoluciones: 0 };

  const ordenRepository = {
    buscarEnvio: async (id: number) => st.envios.find((e) => e.id === id) ?? null,
    buscarPorId: async (id: number, a: { tipo: string; proveedorId?: number }) => {
      if (id !== 100) return null;
      const envs = st.envios.filter((e) => a.tipo !== "proveedor" || e.proveedorId === a.proveedorId);
      return {
        orden: st.orden,
        pasarela: "simulada",
        envios: envs.map((e) => ({
          ...e,
          proveedorNombre: `Proveedor ${e.proveedorId}`,
          lineas: e.id === 1 ? st.lineas : [],
          puntoRetiro: null,
          courier: null,
          calificacion: e.id === 1 && e.estado === "entregado" ? { puntaje: 4, comentario: "Bien", creadaEn: new Date("2026-12-12T10:00:00Z") } : null
        })),
        clienteNombre: "Ana",
        organizacionNombre: "El Fogón",
        direccionEntrega: { calle: "Av. Siempre Viva", numero: "742", complemento: null, referencia: null, comunaNombre: "Ñuñoa", regionNombre: "RM" }
      };
    },
    resumenVentas: async () => ({ porDespachar: 2, enPreparacion: 1, ultima: { envioId: 1, ordenId: 100, folio: "CM-100", cliente: "El Fogón", fecha: new Date() } }),
    extrasVenta: async () => ({
      cliente: { organizacionId: 4, nombre: "El Fogón", razonSocial: "El Fogón SpA", rut: "76111222-8", email: "compras@fogon.cl", telefono: "+56 2 1",
        contactoNombre: "Ana", contactoEmail: "ana@x.cl", contactoTelefono: null },
      eventos: [
        { creadoEn: new Date("2026-12-11T09:00:00Z"), usuarioNombre: "U3", datosAntes: { estado: "por_despachar" }, datosDespues: { operacion: "cambiar_estado_envio", estado: "en_preparacion" } },
        { creadoEn: new Date("2026-12-11T09:00:01Z"), usuarioNombre: null, datosAntes: null, datosDespues: { operacion: "correo_estado_envio", estado: "en_preparacion", resultado: "ok" } },
        { creadoEn: new Date("2026-12-11T09:00:02Z"), usuarioNombre: null, datosAntes: null, datosDespues: { operacion: "otra_cosa" } }
      ],
      documentos: [
        { id: 1, tipoDte: 39, folio: 10, total: 9500, ordenEnvioId: null, emitidoEn: new Date() },
        { id: 2, tipoDte: 52, folio: 3, total: 6000, ordenEnvioId: 1, emitidoEn: new Date() }
      ],
      enviosEnOrden: 2,
      liquidacion: null
    }),
    anularLineas: async (envioId: number, planificar: (c: unknown) => Promise<PlanAnulacion>) => {
      const e = st.envios.find((x) => x.id === envioId)!;
      const plan = await planificar({ envio: { ...e }, orden: { ...st.orden }, lineas: st.lineas.map((l) => ({ ...l })), hermanos: st.envios.map((x) => ({ ...x })) });
      for (const l of st.lineas) {
        if (plan.lineasIds.includes(l.id)) Object.assign(l, { anuladaEn: new Date(), motivoAnulacion: plan.motivo, detalleAnulacion: plan.detalle });
      }
      Object.assign(e, { subtotal: plan.subtotal, comisionMonto: plan.comisionMonto, estado: plan.estadoEnvio });
      st.orden.estado = plan.estadoOrden;
      st.orden.comisionTotal -= plan.comisionRestada;
      st.auditoria.push(...plan.auditoria);
    },
    registrarAuditoria: async (r: RegistroAuditoria) => {
      st.auditoria.push(r);
    },
    cambiarEstadoEnvio: async (id: number, planificar: (c: unknown) => Promise<{ estadoEnvio: OrdenEnvio["estado"]; estadoOrden: Orden["estado"] }>) => {
      const e = st.envios.find((x) => x.id === id)!;
      const plan = await planificar({ envio: { ...e }, orden: { ...st.orden }, hermanos: st.envios, entregadosProveedor: async () => [] });
      e.estado = plan.estadoEnvio;
      st.orden.estado = plan.estadoOrden;
    }
  } as unknown as OrdenRepository;

  // Documentos: la boleta ya esta emitida (emitir es idempotente); el reembolso agrega la nota.
  const ctx = (): ContextoEmision => ({
    orden: { ...st.orden },
    clienteRut: "11111111-1",
    clienteNombre: "Ana",
    organizacionRut: "76111222-8",
    organizacionNombre: "El Fogón",
    envios: st.envios.map((e) => ({ envio: e, proveedorRut: `9000000${e.proveedorId}-K`, proveedorNombre: "P" })),
    documentos: st.docs
  });
  let seq = 0;
  const insertar = (n: NuevoDocumento): DocumentoTributario => {
    const d = { ...n, id: ++seq, folio: seq, trackIdSii: null, estadoSii: "aceptado", xmlUrl: null, pdfUrl: null, emitidoEn: new Date() } as DocumentoTributario;
    st.docs.push(d);
    return d;
  };
  const documentoRepository = {
    contextoOrden: async () => ctx(),
    emitirParaOrden: async (_id: number, planificar: (c: ContextoEmision) => Promise<PlanEmision>) => {
      const plan = await planificar(ctx());
      return plan.documentos.map(insertar);
    },
    registrarReembolso: async (_id: number, planificar: (c: ContextoEmision) => Promise<PlanReembolso>) => {
      if (opciones.reembolsoFalla) throw new Error("base caida");
      const plan = await planificar(ctx());
      const nota = insertar(plan.nota);
      if (plan.estadoPago) st.orden.estadoPago = plan.estadoPago;
      if (plan.estadoOrden) st.orden.estado = plan.estadoOrden;
      st.auditoria.push(...plan.auditoria(nota));
      return nota;
    },
    listarReembolsos: async () => [],
    registrarDevolucion: async (r: RegistroAuditoria) => {
      st.auditoria.push(r);
    }
  } as unknown as DocumentoTributarioRepository;

  const servicioCorreo: ServicioCorreo = {
    enviar: async (c) => {
      if (opciones.correoFalla) throw new Error("SMTP caido");
      st.correos.push(c);
    }
  };
  const devolverDinero = async () => {
    st.devoluciones++;
    return { referencia: "dev-1", pasarela: "simulada" };
  };
  const deps = { ordenRepository, usuarioRepository, documentoRepository, servicioCorreo, devolverDinero, urlPedidos: "https://x.cl/pedidos" };
  return { st, deps };
}

describe("resumen de ventas (badge y aviso de nueva orden)", () => {
  it("suma pendientes y trae la ultima venta; solo para proveedores", async () => {
    const { deps } = escenario();
    expect(await resumenVentasProveedor(deps)(3)).toMatchObject({ porDespachar: 2, enPreparacion: 1, pendientes: 3, ultima: { envioId: 1, folio: "CM-100" } });
    expect(await falla(resumenVentasProveedor(deps)(5))).toMatchObject({ statusCode: 403, code: "SOLO_PROVEEDORES" });
  });
});

describe("detalle de una venta", () => {
  it("trae cliente con contacto, lineas, montos, documentos sin el total ajeno, historial y acciones", async () => {
    const { deps } = escenario();
    const d = await detalleVentaProveedor(deps)(3, 1);
    expect(d).toMatchObject({
      envioId: 1,
      folio: "CM-100",
      estado: "en_preparacion",
      siguiente: "despachado",
      puedeAnular: true,
      cliente: { nombre: "El Fogón", rut: "76111222-8", contacto: { nombre: "Ana", email: "ana@x.cl" } },
      direccionEntrega: { comunaNombre: "Ñuñoa" },
      montos: { productos: 5000, anulado: 0, despacho: 1000, comision: 500, recibes: 5500, despachoDevuelto: 0 }
    });
    expect(d.lineas.map((l) => l.id)).toEqual([11, 12]);
    // La boleta es de toda la orden (2 proveedores): sin total ni PDF; la guia es suya.
    expect(d.documentos).toEqual([
      expect.objectContaining({ tipoDte: 39, total: null, pdfUrl: null }),
      expect.objectContaining({ tipoDte: 52, total: 6000, pdfUrl: "/documentos-tributarios/2/pdf" })
    ]);
    expect(d.historial.map((h) => h.tipo)).toEqual(["creada", "pagada", "estado", "correo"]);
  });
  it("el envio de otro proveedor es 404", async () => {
    const { deps } = escenario();
    expect(await falla(detalleVentaProveedor(deps)(8, 1))).toMatchObject({ statusCode: 404, code: "ENVIO_NO_ENCONTRADO" });
  });
  it("entregado: sin anular, con la calificacion del comprador", async () => {
    const { deps } = escenario({ estadoEnvio: "entregado" });
    const d = await detalleVentaProveedor(deps)(3, 1);
    expect(d).toMatchObject({ puedeAnular: false, siguiente: null, calificacion: { puntaje: 4, comentario: "Bien" } });
    expect(d.historial.at(-1)).toMatchObject({ tipo: "calificacion" });
  });
});

describe("anular lineas", () => {
  it("anula una linea: baja subtotal y comision, reembolsa el monto con nota ligada al envio, avisa por correo y audita", async () => {
    const { deps, st } = escenario();
    const r = await anularLineasVenta(deps)(3, 1, { lineas: [11], motivo: "sin_stock" });
    expect(r).toMatchObject({ estado: "en_preparacion", monto: 2000, despachoDevuelto: 0, subtotal: 3000, comision: 300, correo: "ok" });
    expect(r.reembolso).toMatchObject({ resultado: "ok", notaCredito: { total: 2000 }, devolucionPasarela: "ok" });
    expect(st.envios[0]).toMatchObject({ subtotal: 3000, comisionMonto: 300 });
    expect(st.orden.comisionTotal).toBe(600);
    expect(st.lineas[0]).toMatchObject({ motivoAnulacion: "sin_stock" });
    expect(st.docs.find((d) => d.tipoDte === 61)).toMatchObject({ ordenEnvioId: 1, total: 2000 });
    expect(st.devoluciones).toBe(1);
    expect(st.correos[0]).toMatchObject({ para: "ana@x.cl", asunto: "Cambios en tu pedido CM-100", plantilla: { clave: "productos_anulados" } });
    expect(st.correos[0]!.texto).toContain("Motivo: sin stock");
    const ops = st.auditoria.map((a) => (a.datosDespues as { operacion?: string }).operacion);
    expect(ops).toEqual(expect.arrayContaining(["anular_lineas", "reembolso", "devolucion_pasarela", "correo_productos_anulados"]));
  });
  it("anular todo cancela el envio y devuelve tambien el despacho", async () => {
    const { deps, st } = escenario();
    const r = await anularLineasVenta(deps)(3, 1, { lineas: [11, 12], motivo: "otro", detalle: "Se venció el lote" });
    expect(r).toMatchObject({ estado: "cancelado", monto: 6000, despachoDevuelto: 1000, subtotal: 0, comision: 0 });
    expect(st.envios[0]!.estado).toBe("cancelado");
    // El otro proveedor sigue por despachar: la orden queda pagada (no reembolsada: solo se devolvio esta parte).
    expect(st.orden.estado).toBe("pagada");
    expect(st.correos[0]!.texto).toContain("otro motivo: Se venció el lote");
  });
  it("valida motivo, lineas ajenas o ya anuladas, estado del envio y del pago", async () => {
    const { deps } = escenario();
    expect(await falla(anularLineasVenta(deps)(3, 1, { lineas: [], motivo: "sin_stock" }))).toMatchObject({ statusCode: 400 });
    expect(await falla(anularLineasVenta(deps)(3, 1, { lineas: [11], motivo: "otro" }))).toMatchObject({ statusCode: 400 });
    expect(await falla(anularLineasVenta(deps)(3, 1, { lineas: [99], motivo: "sin_stock" }))).toMatchObject({ statusCode: 400, code: "LINEA_INVALIDA" });
    expect(await falla(anularLineasVenta(deps)(8, 1, { lineas: [11], motivo: "sin_stock" }))).toMatchObject({ statusCode: 404 });
    await anularLineasVenta(deps)(3, 1, { lineas: [11], motivo: "sin_stock" });
    expect(await falla(anularLineasVenta(deps)(3, 1, { lineas: [11], motivo: "sin_stock" }))).toMatchObject({ statusCode: 409, code: "LINEA_YA_ANULADA" });
    const despachado = escenario({ estadoEnvio: "despachado" });
    expect(await falla(anularLineasVenta(despachado.deps)(3, 1, { lineas: [11], motivo: "sin_stock" }))).toMatchObject({ statusCode: 409, code: "ENVIO_NO_ANULABLE" });
    const reembolsada = escenario({ orden: { estado: "reembolsada", estadoPago: "reembolsado" } });
    expect(await falla(anularLineasVenta(reembolsada.deps)(3, 1, { lineas: [11], motivo: "sin_stock" }))).toMatchObject({ statusCode: 409, code: "ORDEN_REEMBOLSADA" });
  });
  it("si el reembolso o el correo fallan, la anulacion queda y la respuesta lo dice", async () => {
    const { deps, st } = escenario({ reembolsoFalla: true, correoFalla: true });
    const r = await anularLineasVenta(deps)(3, 1, { lineas: [12], motivo: "error_precio" });
    expect(r).toMatchObject({ monto: 3000, correo: "error", reembolso: { resultado: "error", error: "base caida" } });
    expect(st.envios[0]!.subtotal).toBe(2000);
    const ops = st.auditoria.map((a) => (a.datosDespues as { operacion?: string; resultado?: string }).operacion);
    expect(ops).toEqual(expect.arrayContaining(["anular_lineas", "reembolso_anulacion_pendiente", "correo_productos_anulados"]));
  });
});

describe("correo al comprador por cambio de estado", () => {
  it("al despachar manda el correo con el estado actual y lo audita", async () => {
    const { deps, st } = escenario();
    const r = await cambiarEstadoEnvioConAviso(deps)(3, 1, { estado: "despachado" });
    expect(r).toMatchObject({ estado: "despachado", correoComprador: "ok" });
    expect(st.correos[0]).toMatchObject({ para: "ana@x.cl", asunto: "Tu pedido CM-100: despachado", plantilla: { clave: "estado_pedido" } });
    expect(st.correos[0]!.texto).toContain("Tus productos van en camino");
    expect(st.auditoria.at(-1)).toMatchObject({ entidad: "orden_envio", entidadId: 1, datosDespues: { operacion: "correo_estado_envio", estado: "despachado", resultado: "ok" } });
  });
  it("si el correo falla, el cambio de estado queda y se audita el error", async () => {
    const { deps, st } = escenario({ correoFalla: true });
    const r = await cambiarEstadoEnvioConAviso(deps)(3, 1, { estado: "despachado" });
    expect(r).toMatchObject({ estado: "despachado", correoComprador: "error" });
    expect(st.envios[0]!.estado).toBe("despachado");
    expect(st.auditoria.at(-1)).toMatchObject({ datosDespues: { resultado: "error", error: "SMTP caido" } });
  });
  it("sin servicio de correo no hace nada; nunca lanza aunque el repositorio falle", async () => {
    const { deps } = escenario();
    expect(await notificarEstadoEnvio({ ...deps, servicioCorreo: undefined })(1, "despachado")).toBe("omitido");
    const roto = { ...deps, ordenRepository: { ...deps.ordenRepository, buscarEnvio: async () => { throw new Error("x"); }, registrarAuditoria: async () => { throw new Error("y"); } } };
    expect(await notificarEstadoEnvio(roto as never)(1, "entregado")).toBe("error");
  });
});

describe("historial", () => {
  it("traduce las operaciones conocidas y omite el resto", () => {
    const ev = (datosDespues: unknown) => ({ creadoEn: new Date(), usuarioNombre: null, datosAntes: null, datosDespues });
    expect(eventoHistorial(ev({ operacion: "cambiar_estado_envio", estado: "listo_retiro" }))).toMatchObject({ tipo: "estado", texto: "Listo para retiro" });
    expect(eventoHistorial(ev({ operacion: "anular_lineas", lineas: [{}, {}], motivo: "producto_danado", monto: 5000 }))?.texto).toBe(
      "Anulaste 2 productos (Producto dañado) · se devuelven $5.000"
    );
    expect(eventoHistorial(ev({ operacion: "crear_envio_courier", courier: "Starken", codigoSeguimiento: "S-1" }))?.texto).toContain("código S-1");
    expect(eventoHistorial(ev({ operacion: "correo_estado_envio", estado: "entregado", resultado: "error" }))?.texto).toContain("No pudimos");
    expect(eventoHistorial(ev({ operacion: "recalcular_estado_orden" }))).toBeNull();
  });
});
