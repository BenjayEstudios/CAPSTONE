import { describe, expect, it } from "vitest";
import type { AlmacenArchivos, ProveedorDocumento, ProveedorRepository, RegistroAuditoria } from "@cotizapp/domain";
import { detectarFormatoDocumento, leerArchivoDocumento, misDocumentos, subirDocumento } from "./documentos-proveedor.use-cases.js";

const HOY = new Date("2026-11-20T15:00:00Z");
const doc = (id: number, tipo: ProveedorDocumento["tipo"], venceEn: string | null, revision: ProveedorDocumento["revisionEstado"] = "aprobado"): ProveedorDocumento => ({
  id, proveedorId: 2, tipo, url: `https://x/${id}.pdf`, venceEn, vigencia: "al_dia", revisionEstado: revision, motivoRechazo: revision === "rechazado" ? "Ilegible" : null, revisadoPor: null, revisadoEn: null
});
const PDF = new TextEncoder().encode("%PDF-1.7\n...");
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

function montar(docs: ProveedorDocumento[] = [], fallaRegistro = false) {
  const st = { creados: [] as unknown[], auditoria: [] as RegistroAuditoria[], guardados: [] as string[], eliminados: [] as string[] };
  const proveedorRepository = {
    listarDocumentos: async () => docs,
    buscarDocumento: async (id: number) => docs.find((d) => d.id === id) ?? null,
    crearDocumento: async (pid: number, d: { tipo: ProveedorDocumento["tipo"]; url: string; venceEn: string | null }, a: RegistroAuditoria) => {
      if (fallaRegistro) throw new Error("db caida");
      st.creados.push({ pid, ...d });
      st.auditoria.push(a);
      return { ...doc(99, d.tipo, d.venceEn, "pendiente"), url: d.url };
    }
  } as unknown as ProveedorRepository;
  const almacenArchivos: AlmacenArchivos = {
    guardar: async (_c, nombre) => (st.guardados.push(nombre), { url: `http://localhost/uploads/${nombre}`, clave: nombre }),
    eliminar: async (clave) => void st.eliminados.push(clave),
    leer: async (clave) => (clave.endsWith("borrado.pdf") ? null : PDF),
    claveDeUrl: (url) => (url.startsWith("http://localhost/uploads/") ? url.slice("http://localhost/uploads/".length) : null)
  };
  return { st, deps: { proveedorRepository, almacenArchivos, generarId: () => "abc", ahora: () => HOY } };
}

describe("documentos del proveedor (KAN-110)", () => {
  it("un documento por tipo exigido: el ultimo subido, con vigencia calculada hoy y su revision; sin documento, falta", async () => {
    const { deps } = montar([
      doc(1, "resolucion_sanitaria", "2026-11-15"),
      doc(3, "resolucion_sanitaria", "2026-12-20", "pendiente"),
      doc(2, "inicio_actividades", null, "rechazado")
    ]);
    const { items } = await misDocumentos(deps)(2);
    expect(items.map((d) => [d.tipo, d.estado, d.actual?.id ?? null, d.anteriores])).toEqual([
      ["inicio_actividades", "al_dia", 2, 0],
      ["resolucion_sanitaria", "por_vencer", 3, 1],
      ["vigencia", "falta", null, 0]
    ]);
    expect(items[1]!.actual).toMatchObject({ venceEn: "2026-12-20", diasParaVencer: 30, revisionEstado: "pendiente" });
    expect(items[0]!.actual).toMatchObject({ revisionEstado: "rechazado", motivoRechazo: "Ilegible" });
    expect(items.map((d) => d.requiereVencimiento)).toEqual([false, true, true]);
  });

  it("2026-12-12: inicio de actividades reemplaza a la carpeta; revision por documento, textos de ayuda y resumen", async () => {
    const { deps } = montar([doc(1, "inicio_actividades", null, "rechazado"), doc(2, "resolucion_sanitaria", "2027-06-30", "aprobado")]);
    const r = await misDocumentos(deps)(2);
    expect(r.items.map((d) => [d.tipo, d.nombre, d.revision])).toEqual([
      ["inicio_actividades", "Inicio de actividades", "rechazado"],
      ["resolucion_sanitaria", "Resolución sanitaria", "aprobado"],
      ["vigencia", "Certificado de vigencia", "sin_subir"]
    ]);
    expect(r.items[0]!.descripcion).toContain("SII");
    expect(r.items[0]!.dondeObtener).toContain("sii.cl");
    expect(r.resumen).toEqual({ aprobados: 1, pendientes: 0, rechazados: 1, sinSubir: 1, completo: false });
    const todos = await misDocumentos(montar([doc(1, "inicio_actividades", null), doc(2, "resolucion_sanitaria", "2027-06-30"), doc(3, "vigencia", "2027-06-30")]).deps)(2);
    expect(todos.resumen.completo).toBe(true);
  });

  it("el tipo viejo carpeta_tributaria ya no se acepta", async () => {
    const { deps } = montar();
    await expect(subirDocumento(deps)(4, 2, { tipo: "carpeta_tributaria" }, PDF)).rejects.toMatchObject({ statusCode: 400, code: "VALIDACION" });
  });

  it("sube un PDF: nombre del servidor, revision pendiente, vigencia y auditoria", async () => {
    const { deps, st } = montar();
    const r = await subirDocumento(deps)(4, 2, { tipo: "vigencia", venceEn: "2027-01-10" }, PDF);
    expect(st.guardados).toEqual(["proveedores/2/documentos/vigencia-abc.pdf"]);
    expect(st.creados).toEqual([{ pid: 2, tipo: "vigencia", url: "http://localhost/uploads/proveedores/2/documentos/vigencia-abc.pdf", venceEn: "2027-01-10", vigencia: "al_dia" }]);
    expect(st.auditoria[0]).toMatchObject({ usuarioId: 4, entidad: "proveedor_documento", accion: "crear", datosDespues: { operacion: "subir_documento", tipo: "vigencia" } });
    expect(r).toMatchObject({ tipo: "vigencia", nombre: "Certificado de vigencia", revisionEstado: "pendiente", vigencia: "al_dia", diasParaVencer: 51 });
  });

  it("el inicio de actividades no exige vencimiento; acepta PNG", async () => {
    const { deps, st } = montar();
    await subirDocumento(deps)(4, 2, { tipo: "inicio_actividades" }, PNG);
    expect(st.guardados).toEqual(["proveedores/2/documentos/inicio_actividades-abc.png"]);
  });

  it("rechaza: sin vencimiento cuando se exige, ya vencido, vacio, muy grande, otro formato, sin proveedor", async () => {
    const { deps, st } = montar();
    await expect(subirDocumento(deps)(4, 2, { tipo: "resolucion_sanitaria" }, PDF)).rejects.toMatchObject({ statusCode: 400, code: "VENCIMIENTO_REQUERIDO" });
    await expect(subirDocumento(deps)(4, 2, { tipo: "vigencia", venceEn: "2026-11-19" }, PDF)).rejects.toMatchObject({ code: "DOCUMENTO_VENCIDO" });
    await expect(subirDocumento(deps)(4, 2, { tipo: "vigencia", venceEn: "2026-11-20" }, PDF)).resolves.toBeDefined();
    await expect(subirDocumento(deps)(4, 2, { tipo: "inicio_actividades" }, new Uint8Array())).rejects.toMatchObject({ code: "ARCHIVO_VACIO" });
    await expect(subirDocumento({ ...deps, tamanoMaximoBytes: 4 })(4, 2, { tipo: "inicio_actividades" }, PDF)).rejects.toMatchObject({ statusCode: 413 });
    await expect(subirDocumento(deps)(4, 2, { tipo: "inicio_actividades" }, new TextEncoder().encode("hola"))).rejects.toMatchObject({ code: "FORMATO_NO_SOPORTADO" });
    await expect(subirDocumento(deps)(4, 2, { tipo: "patente" }, PDF)).rejects.toMatchObject({ statusCode: 400 });
    await expect(subirDocumento(deps)(4, Number.NaN, { tipo: "inicio_actividades" }, PDF)).rejects.toMatchObject({ statusCode: 403 });
    expect(st.guardados).toHaveLength(1); // solo el valido llego al almacen
  });

  it("si falla el registro, borra el archivo guardado", async () => {
    const { deps, st } = montar([], true);
    await expect(subirDocumento(deps)(4, 2, { tipo: "inicio_actividades" }, PDF)).rejects.toThrow("db caida");
    expect(st.eliminados).toEqual(["proveedores/2/documentos/inicio_actividades-abc.pdf"]);
  });

  it("formato por firma binaria", () => {
    expect(detectarFormatoDocumento(PDF)?.ext).toBe("pdf");
    expect(detectarFormatoDocumento(PNG)?.ext).toBe("png");
    expect(detectarFormatoDocumento(new Uint8Array([0xff, 0xd8, 0xff, 0]))?.ext).toBe("jpg");
    expect(detectarFormatoDocumento(new TextEncoder().encode("PDF-%"))).toBeNull();
  });
});

describe("archivo de un documento (KAN-259)", () => {
  const conUrl = (id: number, url: string, proveedorId = 2): ProveedorDocumento => ({ ...doc(id, "resolucion_sanitaria", "2027-01-01"), id, url, proveedorId });
  const docs = [
    conUrl(1, "http://localhost/uploads/proveedores/2/documentos/resolucion_sanitaria-abc.pdf"),
    conUrl(2, "http://localhost/uploads/proveedores/3/documentos/vigencia-x.pdf", 3),
    conUrl(3, "https://storage.cotizapp.test/proveedores/2/vigencia.pdf"),
    conUrl(4, "http://localhost/uploads/productos/9/foto.pdf"),
    conUrl(5, "http://localhost/uploads/proveedores/2/documentos/borrado.pdf")
  ];

  it("el dueno recibe el contenido con mime por firma y un nombre armado por el servidor", async () => {
    const { deps } = montar(docs);
    const r = await leerArchivoDocumento(deps)(2, 1);
    expect(r.mime).toBe("application/pdf");
    expect(r.nombreArchivo).toBe("resolucion-sanitaria-1.pdf");
    expect([...r.contenido]).toEqual([...PDF]);
  });

  it("documento ajeno o inexistente: 404 DOCUMENTO_NO_ENCONTRADO (no revela si existe)", async () => {
    const { deps } = montar(docs);
    await expect(leerArchivoDocumento(deps)(2, 2)).rejects.toMatchObject({ statusCode: 404, code: "DOCUMENTO_NO_ENCONTRADO" });
    await expect(leerArchivoDocumento(deps)(2, 99)).rejects.toMatchObject({ statusCode: 404, code: "DOCUMENTO_NO_ENCONTRADO" });
    await expect(leerArchivoDocumento(deps)(2, Number.NaN)).rejects.toMatchObject({ statusCode: 404 });
    await expect(leerArchivoDocumento(deps)(Number.NaN, 1)).rejects.toMatchObject({ statusCode: 403 });
  });

  it("URL que no es del almacen, fuera de la carpeta del proveedor o archivo borrado: 404 ARCHIVO_NO_DISPONIBLE", async () => {
    const { deps } = montar(docs);
    for (const id of [3, 4, 5]) {
      await expect(leerArchivoDocumento(deps)(2, id)).rejects.toMatchObject({ statusCode: 404, code: "ARCHIVO_NO_DISPONIBLE" });
    }
  });
});
