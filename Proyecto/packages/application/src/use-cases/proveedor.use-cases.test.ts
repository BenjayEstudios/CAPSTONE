import { describe, expect, it } from "vitest";
import type {
  CorreoSaliente,
  ModeracionCaso,
  ModeracionRepository,
  Proveedor,
  ProveedorDocumento,
  ProveedorDocumentoTipo,
  ProveedorRepository,
  RegistroAuditoria
} from "@cotizapp/domain";
import { NOTA_CIERRE_ALTA, aprobarProveedor, rechazarProveedor, suspenderProveedor } from "./cambiar-estado-proveedor.use-case.js";
import { obtenerProveedor } from "./obtener-proveedor.use-case.js";
import { revisarDocumentoProveedor } from "./revisar-documento-proveedor.use-case.js";

const prov = (id: number, estado: Proveedor["estado"] = "en_revision"): Proveedor => ({
  id, tipo: "proveedor", razonSocial: `P${id}`, rut: `${id}-1`, nombreFantasia: null, giro: null, emailContacto: null,
  telefono: null, direccionId: null, estado, comisionPct: null, plazoEstandarHoras: null, plazoFueraRegionHoras: null,
  horaCorte: null, despachoGratisDesde: null, ofreceDespacho: null, ofreceRetiro: null, entregasATiempoPct: null,
  banco: null, cuentaBancaria: null, tipoCuentaBancaria: null, creadaEn: new Date()
});
const doc = (
  id: number,
  proveedorId: number,
  tipo: ProveedorDocumentoTipo,
  revisionEstado: ProveedorDocumento["revisionEstado"] = "pendiente"
): ProveedorDocumento => ({
  id, proveedorId, tipo, url: "u", venceEn: null, vigencia: "al_dia", revisionEstado, motivoRechazo: null, revisadoPor: null, revisadoEn: null
});

function repoEnMemoria(provs: Proveedor[], docs: ProveedorDocumento[]) {
  const auditoria: RegistroAuditoria[] = [];
  const repo: ProveedorRepository & { auditoria: RegistroAuditoria[]; docs: ProveedorDocumento[] } = {
    auditoria,
    docs,
    listar: async () => ({ items: [], total: 0 }),
    buscarPorId: async (id) => provs.find((p) => p.id === id) ?? null,
    listarDocumentos: async (pid) => docs.filter((d) => d.proveedorId === pid),
    buscarDocumento: async (id) => docs.find((d) => d.id === id) ?? null,
    revisarDocumento: async (id, r, a) => {
      const d = docs.find((x) => x.id === id)!;
      Object.assign(d, { revisionEstado: r.revisionEstado, motivoRechazo: r.motivoRechazo, revisadoEn: r.revisadoEn });
      auditoria.push(a);
      return d;
    },
    cambiarEstado: async (id, estado, comision, a) => {
      const p = provs.find((x) => x.id === id)!;
      p.estado = estado;
      if (comision !== undefined) p.comisionPct = comision;
      auditoria.push(a);
      return p;
    }
  };
  return repo;
}
const tres = (pid: number, rev: ProveedorDocumento["revisionEstado"] = "aprobado") => [
  doc(pid * 10 + 1, pid, "inicio_actividades", rev),
  doc(pid * 10 + 2, pid, "resolucion_sanitaria", rev),
  doc(pid * 10 + 3, pid, "vigencia", rev)
];

describe("aprobarProveedor", () => {
  it("409 REQUISITOS_INCOMPLETOS con la lista de faltantes", async () => {
    const r = repoEnMemoria([prov(1)], [doc(11, 1, "inicio_actividades", "aprobado"), doc(12, 1, "vigencia", "pendiente")]);
    const uc = aprobarProveedor({ proveedorRepository: r });
    await expect(uc(1, {}, 9)).rejects.toMatchObject({ statusCode: 409, code: "REQUISITOS_INCOMPLETOS" });
    await expect(uc(1, {}, 9)).rejects.toThrow("Faltan documentos aprobados: Resolución sanitaria, Certificado de vigencia");
  });
  it("el documento mas reciente de cada tipo es el que cuenta", async () => {
    const r = repoEnMemoria([prov(1)], [...tres(1), doc(99, 1, "vigencia", "rechazado")]);
    await expect(aprobarProveedor({ proveedorRepository: r })(1, {}, 9)).rejects.toMatchObject({ code: "REQUISITOS_INCOMPLETOS" });
  });
  it("activa, guarda comision opcional y audita", async () => {
    const r = repoEnMemoria([prov(1)], tres(1));
    const res = await aprobarProveedor({ proveedorRepository: r })(1, { comisionPct: 8.5 }, 9);
    expect(res).toMatchObject({ estado: "activa", comisionPct: 8.5 });
    expect(r.auditoria[0]).toMatchObject({ usuarioId: 9, entidad: "organizacion", accion: "aprobar", datosAntes: { estado: "en_revision" } });
  });
  it("comision fuera de rango -> 400; suspendida -> activa permitido", async () => {
    const r = repoEnMemoria([prov(1, "suspendida")], tres(1));
    const uc = aprobarProveedor({ proveedorRepository: r });
    await expect(uc(1, { comisionPct: 101 }, 9)).rejects.toMatchObject({ statusCode: 400 });
    expect((await uc(1, undefined, 9)).estado).toBe("activa");
  });
  it("activa -> aprobar es TRANSICION_INVALIDA; no-proveedor -> 404", async () => {
    const r = repoEnMemoria([prov(1, "activa")], tres(1));
    const uc = aprobarProveedor({ proveedorRepository: r });
    await expect(uc(1, {}, 9)).rejects.toMatchObject({ statusCode: 409, code: "TRANSICION_INVALIDA" });
    await expect(uc(2, {}, 9)).rejects.toMatchObject({ statusCode: 404, code: "PROVEEDOR_NO_ENCONTRADO" });
  });
});

describe("rechazar / suspender", () => {
  it("exigen motivo", async () => {
    const r = repoEnMemoria([prov(1)], []);
    await expect(rechazarProveedor({ proveedorRepository: r })(1, {}, 9)).rejects.toMatchObject({ code: "VALIDACION" });
    await expect(suspenderProveedor({ proveedorRepository: r })(1, { motivo: " " }, 9)).rejects.toMatchObject({ code: "VALIDACION" });
  });
  it("rechazar solo desde en_revision, deja suspendida y audita con motivo", async () => {
    const r = repoEnMemoria([prov(1), prov(2, "activa")], []);
    const uc = rechazarProveedor({ proveedorRepository: r });
    expect((await uc(1, { motivo: "Docs ilegibles" }, 9)).estado).toBe("suspendida");
    expect(r.auditoria[0].datosDespues).toMatchObject({ operacion: "rechazar_proveedor", motivo: "Docs ilegibles" });
    await expect(uc(2, { motivo: "x" }, 9)).rejects.toMatchObject({ code: "TRANSICION_INVALIDA" });
  });
  it("suspender: activa -> suspendida con accion suspender; suspendida no se puede suspender", async () => {
    const r = repoEnMemoria([prov(1, "activa"), prov(2, "suspendida")], []);
    const uc = suspenderProveedor({ proveedorRepository: r });
    await uc(1, { motivo: "Reclamos" }, 9);
    expect(r.auditoria[0]).toMatchObject({ accion: "suspender" });
    await expect(uc(2, { motivo: "x" }, 9)).rejects.toMatchObject({ code: "TRANSICION_INVALIDA" });
  });
});

// Repositorio de moderacion minimo: solo lo que usa la aprobacion (KAN-217).
function moderacionEnMemoria(casos: ModeracionCaso[], opciones: { fallarAlCambiar?: boolean } = {}) {
  const auditoria: RegistroAuditoria[] = [];
  const noUsado = async (): Promise<never> => {
    throw new Error("no usado");
  };
  const repo: ModeracionRepository & { casos: ModeracionCaso[]; auditoria: RegistroAuditoria[] } = {
    casos,
    auditoria,
    listar: noUsado,
    buscarPorId: async (id) => casos.find((c) => c.id === id) ?? null,
    buscarAbierto: async (t, e, eid) =>
      casos.find((c) => c.tipo === t && c.entidad === e && c.entidadId === eid && c.estado === "abierto") ?? null,
    historial: noUsado,
    resolverEntidad: noUsado,
    usuariosInternos: noUsado,
    crear: noUsado,
    cambiar: async (id, cambio, a) => {
      if (opciones.fallarAlCambiar) throw new Error("base caida");
      const c = casos.find((x) => x.id === id);
      if (!c || c.estado !== "abierto") return null;
      if (cambio.estado) c.estado = cambio.estado;
      if (cambio.resueltoEn !== undefined) c.resueltoEn = cambio.resueltoEn;
      auditoria.push(a);
      return c;
    }
  };
  return repo;
}
const casoAlta = (id: number, entidadId: number, estado: ModeracionCaso["estado"] = "abierto", tipo: ModeracionCaso["tipo"] = "alta_proveedor"): ModeracionCaso => ({
  id, tipo, entidad: "organizacion", entidadId, detalle: null, estado, asignadoA: null, creadoEn: new Date(), resueltoEn: null
});

describe("aprobarProveedor cierra el caso alta_proveedor (KAN-217)", () => {
  const ahora = new Date("2026-12-08T12:00:00Z");
  it("resuelve el caso abierto con nota y auditoria a nombre de quien aprueba", async () => {
    const r = repoEnMemoria([prov(1)], tres(1));
    const m = moderacionEnMemoria([casoAlta(7, 1)]);
    const res = await aprobarProveedor({ proveedorRepository: r, moderacionRepository: m, ahora: () => ahora })(1, {}, 9);
    expect(res.estado).toBe("activa");
    expect(m.casos[0]).toMatchObject({ estado: "resuelto", resueltoEn: ahora });
    expect(m.auditoria).toHaveLength(1);
    expect(m.auditoria[0]).toMatchObject({
      usuarioId: 9,
      entidad: "moderacion_caso",
      entidadId: 7,
      accion: "editar",
      datosAntes: { estado: "abierto" },
      datosDespues: { operacion: "resolver_caso", estado: "resuelto", nota: NOTA_CIERRE_ALTA }
    });
  });
  it("no toca casos de otro tipo, de otra organizacion ni ya cerrados", async () => {
    const r = repoEnMemoria([prov(1)], tres(1));
    const m = moderacionEnMemoria([casoAlta(1, 2), casoAlta(2, 1, "descartado"), casoAlta(3, 1, "abierto", "reembolso")]);
    await aprobarProveedor({ proveedorRepository: r, moderacionRepository: m })(1, {}, 9);
    expect(m.casos.map((c) => c.estado)).toEqual(["abierto", "descartado", "abierto"]);
    expect(m.auditoria).toHaveLength(0);
  });
  it("sin caso abierto aprueba igual", async () => {
    const r = repoEnMemoria([prov(1, "suspendida")], tres(1));
    const res = await aprobarProveedor({ proveedorRepository: r, moderacionRepository: moderacionEnMemoria([]) })(1, {}, 9);
    expect(res.estado).toBe("activa");
  });
  it("si la aprobacion falla, el caso sigue abierto", async () => {
    const r = repoEnMemoria([prov(1)], []);
    const m = moderacionEnMemoria([casoAlta(7, 1)]);
    await expect(aprobarProveedor({ proveedorRepository: r, moderacionRepository: m })(1, {}, 9)).rejects.toMatchObject({ code: "REQUISITOS_INCOMPLETOS" });
    expect(m.casos[0].estado).toBe("abierto");
  });
  it("si cerrar el caso falla, la aprobacion se mantiene y se registra el error", async () => {
    const r = repoEnMemoria([prov(1)], tres(1));
    const m = moderacionEnMemoria([casoAlta(7, 1)], { fallarAlCambiar: true });
    const errores: string[] = [];
    const res = await aprobarProveedor({ proveedorRepository: r, moderacionRepository: m, log: (msg) => errores.push(msg) })(1, {}, 9);
    expect(res.estado).toBe("activa");
    expect(errores).toEqual(["No se pudo cerrar el caso de alta del proveedor 1"]);
  });
  it("rechazar y suspender no tocan la moderacion", async () => {
    const r = repoEnMemoria([prov(1), prov(2, "activa")], []);
    await rechazarProveedor({ proveedorRepository: r })(1, { motivo: "Docs ilegibles" }, 9);
    await suspenderProveedor({ proveedorRepository: r })(2, { motivo: "Reclamos" }, 9);
    expect(r.auditoria.map((a) => a.datosDespues)).toMatchObject([{ operacion: "rechazar_proveedor" }, { operacion: "suspender_proveedor" }]);
  });
});

describe("revisarDocumentoProveedor", () => {
  it("rechazar exige motivo (1-240)", async () => {
    const r = repoEnMemoria([prov(1)], tres(1, "pendiente"));
    const uc = revisarDocumentoProveedor({ proveedorRepository: r });
    await expect(uc(1, 11, { decision: "rechazado" }, 9)).rejects.toMatchObject({ code: "VALIDACION" });
    await expect(uc(1, 11, { decision: "rechazado", motivo: "x".repeat(241) }, 9)).rejects.toMatchObject({ code: "VALIDACION" });
  });
  it("rechaza con motivo y aprueba, ambos auditados", async () => {
    const r = repoEnMemoria([prov(1)], tres(1, "pendiente"));
    const uc = revisarDocumentoProveedor({ proveedorRepository: r });
    await uc(1, 11, { decision: "rechazado", motivo: "Borroso" }, 9);
    expect(r.docs[0]).toMatchObject({ revisionEstado: "rechazado", motivoRechazo: "Borroso" });
    await uc(1, 11, { decision: "aprobado", motivo: "ignorado" }, 9);
    expect(r.docs[0]).toMatchObject({ revisionEstado: "aprobado", motivoRechazo: null });
    expect(r.auditoria.map((a) => a.accion)).toEqual(["editar", "aprobar"]);
  });
  it("2026-12-12: avisa al proveedor por correo con el resultado de CADA documento (rechazo con motivo, aprobacion)", async () => {
    const r = repoEnMemoria([{ ...prov(1), emailContacto: "ventas@p1.test", nombreFantasia: "Los Andes" }], tres(1, "pendiente"));
    const enviados: CorreoSaliente[] = [];
    const uc = revisarDocumentoProveedor({
      proveedorRepository: r,
      servicioCorreo: { enviar: async (c) => void enviados.push(c) },
      urlEcommerce: "https://tienda.test/"
    });
    await uc(1, 11, { decision: "rechazado", motivo: "No se lee el RUT" }, 9);
    await uc(1, 12, { decision: "aprobado" }, 9);
    expect(enviados.map((c) => [c.para, c.asunto, c.plantilla?.clave])).toEqual([
      ["ventas@p1.test", "Tu Inicio de actividades: rechazado", "revision_documento_proveedor"],
      ["ventas@p1.test", "Tu Resolución sanitaria: aprobado", "revision_documento_proveedor"]
    ]);
    expect(enviados[0]!.plantilla!.variables).toMatchObject({ nombre_proveedor: "Los Andes", motivo_rechazo: "No se lee el RUT", url_documentos: "https://tienda.test/proveedor/documentos" });
    expect(enviados[0]!.texto).toContain("Motivo del rechazo: No se lee el RUT");
    expect(enviados[1]!.plantilla!.variables.motivo_rechazo).toBe("");
  });
  it("si el correo falla (o no hay email de contacto) la revision igual queda", async () => {
    const r = repoEnMemoria([{ ...prov(1), emailContacto: "ventas@p1.test" }], tres(1, "pendiente"));
    const logs: string[] = [];
    const uc = revisarDocumentoProveedor({
      proveedorRepository: r,
      servicioCorreo: { enviar: async () => { throw new Error("smtp caido"); } },
      log: (m) => logs.push(m)
    });
    await expect(uc(1, 11, { decision: "rechazado", motivo: "Vencido" }, 9)).resolves.toMatchObject({ revisionEstado: "rechazado" });
    expect(logs[0]).toContain("documento 11");
    const sinEmail = repoEnMemoria([prov(1)], tres(1, "pendiente"));
    const nada: CorreoSaliente[] = [];
    await revisarDocumentoProveedor({ proveedorRepository: sinEmail, servicioCorreo: { enviar: async (c) => void nada.push(c) } })(1, 11, { decision: "aprobado" }, 9);
    expect(nada).toHaveLength(0);
  });
  it("documento de otro proveedor -> 404", async () => {
    const r = repoEnMemoria([prov(1), prov(2)], [...tres(1), ...tres(2)]);
    await expect(revisarDocumentoProveedor({ proveedorRepository: r })(1, 21, { decision: "aprobado" }, 9)).rejects.toMatchObject({
      statusCode: 404,
      code: "DOCUMENTO_NO_ENCONTRADO"
    });
  });
});

describe("obtenerProveedor", () => {
  it("resume requisitos", async () => {
    const r = repoEnMemoria([prov(1)], [doc(11, 1, "inicio_actividades", "aprobado")]);
    const res = await obtenerProveedor({ proveedorRepository: r })(1);
    expect(res.requisitos).toEqual({ documentosFaltantes: ["resolucion_sanitaria", "vigencia"], puedeAprobar: false });
  });
});
