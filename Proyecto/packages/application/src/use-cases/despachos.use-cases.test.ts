import { describe, expect, it } from "vitest";
import type {
  DatosEnvioCourier,
  DespachoRepository,
  EnvioCourierRegistrado,
  LugarCourier,
  Orden,
  OrdenEnvio,
  OrdenRepository,
  PlanCambioEnvio,
  RegistroAuditoria,
  ServicioCourier,
  SolicitudCotizacionCourier,
  SolicitudEnvioCourier,
  UsuarioRepository
} from "@cotizapp/domain";
import { cambiarEstadoEnvioConCourier, cotizarDespacho, crearEnvioCourier, seguimientoEnvio } from "./despachos.use-cases.js";

// Courier preparado via Envíame (KAN-215), con un courier y repositorios en memoria.
const falla = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as { statusCode: number; code: string });

const lugar = (comunaId: number, comuna: string, regionCodigo = "13"): LugarCourier => ({ comunaId, comuna, comunaCodigo: `${regionCodigo}${comunaId}`, regionCodigo });
const QUILICURA = lugar(21, "Quilicura");
const NUNOA = lugar(20, "Ñuñoa");

function courierFalso(opciones: { falla?: boolean } = {}) {
  const st = { cotizaciones: [] as SolicitudCotizacionCourier[], envios: [] as SolicitudEnvioCourier[] };
  const courier: ServicioCourier = {
    nombre: "falso",
    async cotizar(s) {
      st.cotizaciones.push(s);
      if (opciones.falla) throw new Error("courier caido");
      return { courier: "FALSO", servicio: "normal", tarifa: 3990, plazoHoras: 48 };
    },
    async crearEnvio(s) {
      if (opciones.falla) throw new Error("courier caido");
      st.envios.push(s);
      return { courier: "FALSO", codigoSeguimiento: `TRK-${st.envios.length}`, idExterno: `ID-${st.envios.length}`, etiquetaUrl: null };
    },
    async seguimiento(id) {
      if (opciones.falla) throw new Error("courier caido");
      return { estado: "en_transito", detalle: `En transito ${id}`, actualizadoEn: new Date("2026-12-08T15:00:00Z") };
    }
  };
  return { st, courier };
}

function despachoFalso(datos: Partial<DatosEnvioCourier> = {}) {
  const st = { registros: [] as RegistroAuditoria[] };
  const base: DatosEnvioCourier = {
    envioId: 1, ordenId: 100, ordenCodigo: "CM-90100", proveedorId: 2, modalidad: "despacho", origen: QUILICURA, destino: NUNOA,
    destinatario: { nombre: "El Fogón", email: "compras@elfogon.test", telefono: null, direccion: "Av. Irarrázaval 3450", referencia: null },
    cajas: 3, subtotal: 5000, ...datos
  };
  const repo: DespachoRepository = {
    comuna: async (id) => (id === 20 ? NUNOA : null),
    origenProveedor: async (id) => (id === 2 ? QUILICURA : null),
    datosEnvio: async (id) => (id === base.envioId ? base : null),
    envioCourier: async (id): Promise<EnvioCourierRegistrado | null> => {
      const r = [...st.registros].reverse().find((x) => x.entidadId === id);
      const d = r?.datosDespues as { courier: string; codigoSeguimiento: string; idExterno: string; etiquetaUrl: string | null } | undefined;
      return d ? { envioId: id, courier: d.courier, codigoSeguimiento: d.codigoSeguimiento, idExterno: d.idExterno, etiquetaUrl: d.etiquetaUrl, creadoEn: new Date() } : null;
    },
    registrarEnvioCourier: async (r) => void st.registros.push(r)
  };
  return { st, repo };
}

describe("cotizarDespacho (KAN-215)", () => {
  it("cotiza desde la bodega del proveedor; sin peso, 10 kg por bulto", async () => {
    const { st, courier } = courierFalso();
    const r = await cotizarDespacho({ despachoRepository: despachoFalso().repo, courier })({ comunaDestino: "20", proveedorId: "2", bultos: "3" });
    expect(r).toEqual({
      referencial: true, integracion: "falso", courier: "FALSO", servicio: "normal", tarifa: 3990, plazoHoras: 48, proveedorId: 2,
      origen: { comunaId: 21, comuna: "Quilicura" }, destino: { comunaId: 20, comuna: "Ñuñoa" }, bultos: 3, pesoKg: 30
    });
    expect(st.cotizaciones[0]).toEqual({ origen: QUILICURA, destino: NUNOA, bultos: 3, pesoKg: 30 });
  });
  it("errores: validacion (400), proveedor sin bodega o comuna inexistente (404), courier caido (502)", async () => {
    const deps = { despachoRepository: despachoFalso().repo, courier: courierFalso().courier };
    expect(await falla(cotizarDespacho(deps)({ comunaDestino: "x", proveedorId: 2 }))).toMatchObject({ statusCode: 400 });
    expect(await falla(cotizarDespacho(deps)({ comunaDestino: 20, proveedorId: 2, bultos: 0 }))).toMatchObject({ statusCode: 400 });
    expect(await falla(cotizarDespacho(deps)({ comunaDestino: 20, proveedorId: 9 }))).toMatchObject({ code: "PROVEEDOR_SIN_ORIGEN" });
    expect(await falla(cotizarDespacho(deps)({ comunaDestino: 99, proveedorId: 2 }))).toMatchObject({ code: "COMUNA_NO_ENCONTRADA" });
    const caido = { ...deps, courier: courierFalso({ falla: true }).courier };
    expect(await falla(cotizarDespacho(caido)({ comunaDestino: 20, proveedorId: 2 }))).toMatchObject({ statusCode: 502, code: "COURIER_NO_DISPONIBLE" });
  });
});

describe("crearEnvioCourier (KAN-215)", () => {
  it("crea el envio con la referencia del envio y lo guarda en auditoria; la segunda vez no lo vuelve a crear", async () => {
    const { st: c, courier } = courierFalso();
    const { st, repo } = despachoFalso();
    const crear = crearEnvioCourier({ despachoRepository: repo, courier });
    expect(await crear(7, 1)).toEqual({ integracion: "falso", courier: "FALSO", codigoSeguimiento: "TRK-1", etiquetaUrl: null });
    expect(c.envios[0]).toMatchObject({ referencia: "CM-90100-E1", origen: QUILICURA, destino: NUNOA, bultos: 3, pesoKg: 30, valorDeclarado: 5000, descripcion: "Pedido CM-90100: 3 cajas de insumos" });
    expect(st.registros[0]).toMatchObject({
      usuarioId: 7, entidad: "orden_envio", entidadId: 1, accion: "editar",
      datosDespues: { operacion: "crear_envio_courier", ordenId: 100, integracion: "falso", courier: "FALSO", codigoSeguimiento: "TRK-1", idExterno: "ID-1" }
    });
    expect((await crear(7, 1))?.codigoSeguimiento).toBe("TRK-1");
    expect(c.envios).toHaveLength(1);
  });
  it("retiro, envio inexistente o sin direccion: null sin llamar al courier", async () => {
    const { st: c, courier } = courierFalso();
    expect(await crearEnvioCourier({ despachoRepository: despachoFalso({ modalidad: "retiro" }).repo, courier })(7, 1)).toBeNull();
    expect(await crearEnvioCourier({ despachoRepository: despachoFalso().repo, courier })(7, 2)).toBeNull();
    const logs: string[] = [];
    expect(await crearEnvioCourier({ despachoRepository: despachoFalso({ origen: null }).repo, courier, log: (m) => logs.push(m) })(7, 1)).toBeNull();
    expect(c.envios).toHaveLength(0);
    expect(logs).toHaveLength(1);
  });
});

// Orden y envio en memoria para el cambio de estado y el seguimiento.
const envio = (estado: OrdenEnvio["estado"], modalidad: OrdenEnvio["modalidad"] = "despacho"): OrdenEnvio => ({
  id: 1, ordenId: 100, proveedorId: 2, modalidad, puntoRetiroId: null, direccionEntregaId: 1, plazoHoras: 48, costoDespacho: 1000,
  subtotal: 5000, comisionPct: "10.00", comisionMonto: 500, estado, liquidacionId: null, montoBrutoLiquidado: null,
  comisionLiquidada: null, montoNetoLiquidado: null, actualizadoEn: new Date()
});
function ordenesFalsas(e: OrdenEnvio) {
  const orden = {
    id: 100, codigo: "CM-90100", usuarioId: 5, organizacionId: 4, direccionEntregaId: 1, subtotal: 5000, costoDespachoTotal: 1000,
    comisionTotal: 500, total: 6000, requiereFactura: false, estado: "pagada", medioPago: null, estadoPago: "pagado",
    referenciaPasarela: null, creadaEn: new Date(), pagadoEn: new Date()
  } as Orden;
  const ordenRepository = {
    buscarEnvio: async (id: number) => (id === e.id ? e : null),
    buscarPorId: async (id: number, a: { tipo: string; usuarioId?: number; proveedorId?: number }) => {
      if (id !== 100 || (a.tipo === "cliente" && a.usuarioId !== 5)) return null;
      const envios = a.tipo === "proveedor" && a.proveedorId !== e.proveedorId ? [] : [{ ...e, proveedorNombre: "P2", lineas: [] }];
      return envios.length ? { orden, envios, clienteNombre: "C", organizacionNombre: "O", direccionEntrega: null } : null;
    },
    cambiarEstadoEnvio: async (_id: number, planificar: (c: unknown) => Promise<PlanCambioEnvio>) => {
      const plan = await planificar({ envio: e, orden, hermanos: [e], entregadosProveedor: async () => [] });
      e.estado = plan.estadoEnvio;
    }
  } as unknown as OrdenRepository;
  const usuarios: Record<number, unknown> = {
    3: { usuario: { id: 3, estado: "activo", organizacionId: 2 }, rol: { codigo: "proveedor", permisos: { ver_ordenes_propias: "total" } }, organizacion: { id: 2, tipo: "proveedor", estado: "activa" } },
    5: { usuario: { id: 5, estado: "activo", organizacionId: 4 }, rol: { codigo: "comprador", permisos: { ver_ordenes_propias: "total" } }, organizacion: { id: 4, tipo: "cliente", estado: "activa" } },
    6: { usuario: { id: 6, estado: "activo", organizacionId: 8 }, rol: { codigo: "comprador", permisos: { ver_ordenes_propias: "total" } }, organizacion: { id: 8, tipo: "cliente", estado: "activa" } }
  };
  const usuarioRepository = { buscarPorId: async (id: number) => usuarios[id] ?? null } as unknown as UsuarioRepository;
  return { ordenRepository, usuarioRepository };
}

describe("cambiarEstadoEnvioConCourier (KAN-215)", () => {
  it("al pasar a despachado crea el envio en el courier y lo devuelve; otras transiciones responden igual que antes", async () => {
    const e = envio("por_despachar");
    const { st, courier } = courierFalso();
    const deps = { ...ordenesFalsas(e), despachoRepository: despachoFalso().repo, courier };
    const prep = await cambiarEstadoEnvioConCourier(deps)(3, 1, { estado: "en_preparacion" });
    expect(prep).not.toHaveProperty("envioCourier");
    const r = await cambiarEstadoEnvioConCourier(deps)(3, 1, { estado: "despachado" });
    expect(r).toMatchObject({ id: 1, estado: "despachado", envioCourier: { courier: "FALSO", codigoSeguimiento: "TRK-1" } });
    expect(st.envios).toHaveLength(1);
  });
  it("si el courier falla, el estado igual cambia y envioCourier es null; con crearAlDespachar=false no se llama", async () => {
    const e = envio("en_preparacion");
    const logs: string[] = [];
    const caido = { ...ordenesFalsas(e), despachoRepository: despachoFalso().repo, courier: courierFalso({ falla: true }).courier, log: (m: string) => logs.push(m) };
    expect(await cambiarEstadoEnvioConCourier(caido)(3, 1, { estado: "despachado" })).toMatchObject({ estado: "despachado", envioCourier: null });
    expect(e.estado).toBe("despachado");
    expect(logs).toEqual(["No se pudo crear el envio 1 en el courier"]);

    const e2 = envio("en_preparacion");
    const { st, courier } = courierFalso();
    const apagado = await cambiarEstadoEnvioConCourier({ ...ordenesFalsas(e2), despachoRepository: despachoFalso().repo, courier, crearAlDespachar: false })(3, 1, { estado: "despachado" });
    expect(apagado).not.toHaveProperty("envioCourier");
    expect(st.envios).toHaveLength(0);
  });
});

describe("seguimientoEnvio (KAN-215)", () => {
  it("comprador dueno y proveedor del envio ven el estado del courier; otro comprador, 404", async () => {
    const e = envio("despachado");
    const { courier } = courierFalso();
    const { repo } = despachoFalso();
    await crearEnvioCourier({ despachoRepository: repo, courier })(3, 1);
    const deps = { ...ordenesFalsas(e), despachoRepository: repo, courier };
    const r = await seguimientoEnvio(deps)(5, 1);
    expect(r).toMatchObject({ envioId: 1, ordenId: 100, courier: "FALSO", codigoSeguimiento: "TRK-1", estado: "en_transito", detalle: "En transito ID-1" });
    expect((await seguimientoEnvio(deps)(3, 1)).codigoSeguimiento).toBe("TRK-1");
    expect(await falla(seguimientoEnvio(deps)(6, 1))).toMatchObject({ statusCode: 404, code: "ENVIO_NO_ENCONTRADO" });
    expect(await falla(seguimientoEnvio(deps)(5, 2))).toMatchObject({ code: "ENVIO_NO_ENCONTRADO" });
  });
  it("sin envio de courier: 404 SIN_ENVIO_COURIER; courier caido: estado desconocido", async () => {
    const e = envio("despachado");
    const { repo } = despachoFalso();
    const sin = { ...ordenesFalsas(e), despachoRepository: repo, courier: courierFalso().courier };
    expect(await falla(seguimientoEnvio(sin)(5, 1))).toMatchObject({ code: "SIN_ENVIO_COURIER" });
    await crearEnvioCourier({ despachoRepository: repo, courier: courierFalso().courier })(3, 1);
    const caido = { ...sin, courier: courierFalso({ falla: true }).courier };
    expect(await seguimientoEnvio(caido)(5, 1)).toMatchObject({ codigoSeguimiento: "TRK-1", estado: "desconocido" });
  });
});
