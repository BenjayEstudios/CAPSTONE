import { describe, expect, it } from "vitest";
import {
  CATALOGO_PLANTILLAS_CORREO,
  plantillaCorreoPorDefecto,
  type CorreoSaliente,
  type DatosPlantillaCorreo,
  type PlantillaCorreo,
  type PlantillaCorreoRepository,
  type RegistroAuditoria
} from "@cotizapp/domain";
import {
  plantillaConfirmacionCompra,
  plantillaInvitacionUsuario,
  plantillaNuevaOrdenProveedor,
  plantillaRecuperacionContrasena
} from "./correos.js";
import {
  actualizarPlantillaCorreo,
  conPlantillasCorreo,
  enviarPruebaPlantillaCorreo,
  escaparHtml,
  htmlATexto,
  listarPlantillasCorreo,
  obtenerPlantillaCorreo,
  renderizarPlantillaCorreo,
  restaurarPlantillaCorreo,
  variablesUsadas,
  vistaPreviaPlantillaCorreo
} from "./plantillas-correo.use-cases.js";

class RepoMemoria implements PlantillaCorreoRepository {
  filas = new Map<string, PlantillaCorreo>();
  auditoria: RegistroAuditoria[] = [];
  falla = false;
  private sig = 1;

  async listar() {
    return [...this.filas.values()];
  }
  async buscarPorClave(clave: string) {
    if (this.falla) throw new Error("base caida");
    return this.filas.get(clave) ?? null;
  }
  async guardar(d: DatosPlantillaCorreo, usuarioId: number, a: Omit<RegistroAuditoria, "entidadId">) {
    const id = this.filas.get(d.clave)?.id ?? this.sig++;
    const fila: PlantillaCorreo = { id, ...d, actualizadoPor: usuarioId, actualizadoPorNombre: "Admin", actualizadoEn: new Date() };
    this.filas.set(d.clave, fila);
    this.auditoria.push({ ...a, entidadId: id });
    return fila;
  }
  async registrarAuditoria(a: RegistroAuditoria) {
    this.auditoria.push(a);
  }
}

function fila(clave: string, cambios: Partial<PlantillaCorreo> = {}): PlantillaCorreo {
  const d = plantillaCorreoPorDefecto(clave)!;
  return {
    id: 1,
    clave,
    nombre: d.nombre,
    descripcion: d.descripcion,
    asunto: d.asunto,
    cuerpoHtml: d.cuerpoHtml,
    cuerpoTexto: d.cuerpoTexto,
    activa: true,
    variables: d.variables,
    actualizadoPor: null,
    actualizadoPorNombre: null,
    actualizadoEn: new Date(),
    ...cambios
  };
}

function transporte() {
  const enviados: CorreoSaliente[] = [];
  return { enviados, servicio: { enviar: async (c: CorreoSaliente) => void enviados.push(c) } };
}

describe("render de plantillas", () => {
  it("reemplaza variables; en el HTML escapa, en asunto y texto no", () => {
    const r = renderizarPlantillaCorreo(
      { asunto: "Hola {{nombre}}", cuerpoHtml: "<p>{{ nombre }} &mdash; {{folio}}</p>", cuerpoTexto: "Hola {{nombre}}, folio {{folio}}" },
      { nombre: "Ana <script>alert(1)</script> & \"Cia\"", folio: "CM-1" }
    );
    expect(r.asunto).toBe('Hola Ana <script>alert(1)</script> & "Cia"');
    expect(r.html).toBe("<p>Ana &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;Cia&quot; &mdash; CM-1</p>");
    expect(r.texto).toBe('Hola Ana <script>alert(1)</script> & "Cia", folio CM-1');
  });

  it("una variable sin valor queda vacia y el asunto queda en una linea", () => {
    const r = renderizarPlantillaCorreo({ asunto: "A {{x}}\r\nBcc: otro@x.cl", cuerpoHtml: "<p>[{{nada}}]</p>", cuerpoTexto: null }, { x: "1" });
    expect(r.asunto).toBe("A 1 Bcc: otro@x.cl");
    expect(r.html).toBe("<p>[]</p>");
  });

  it("sin texto alternativo lo deriva del HTML (enlaces, saltos y entidades)", () => {
    const r = renderizarPlantillaCorreo(
      { asunto: "x", cuerpoHtml: '<p>Hola {{n}},</p>\n<p>Ve a <a href="{{u}}">tu panel</a><br>o <a href="{{u}}">{{u}}</a></p>', cuerpoTexto: null },
      { n: "A&B", u: "https://x.cl/?a=1&b=2" }
    );
    expect(r.texto).toBe("Hola A&B,\n\nVe a tu panel (https://x.cl/?a=1&b=2)\no https://x.cl/?a=1&b=2");
    expect(htmlATexto("<ul><li>uno</li><li>dos</li></ul>")).toBe("- uno\n\n- dos");
  });

  it("escaparHtml y variablesUsadas", () => {
    expect(escaparHtml(`<a href='x'>&</a>`)).toBe("&lt;a href=&#39;x&#39;&gt;&amp;&lt;/a&gt;");
    expect(variablesUsadas("{{a}} {{ b }} {{a}} {c}")).toEqual(["a", "b"]);
  });

  it("el contenido por defecto de cada plantilla reproduce el correo del codigo", () => {
    const correos = [
      plantillaConfirmacionCompra({ para: "a@x.cl", nombre: "Ana", folio: "CM-1", total: "$1.000" }),
      plantillaNuevaOrdenProveedor({ para: "p@x.cl", nombreProveedor: "Los Andes", folio: "CM-1", urlOrden: "https://x.cl/proveedor/ventas" }),
      plantillaRecuperacionContrasena({ para: "a@x.cl", nombre: "Ana", urlRecuperacion: "https://x.cl/r?t=1" }),
      plantillaInvitacionUsuario({ para: "u@x.cl", nombre: "Pedro", claveTemporal: "Cl4ve!", urlPanel: "https://admin.x.cl" })
    ];
    expect(correos.map((c) => c.plantilla?.clave).sort()).toEqual(CATALOGO_PLANTILLAS_CORREO.map((p) => p.clave).sort());
    for (const c of correos) {
      const d = plantillaCorreoPorDefecto(c.plantilla!.clave)!;
      const r = renderizarPlantillaCorreo(d, c.plantilla!.variables);
      expect(r.asunto).toBe(c.asunto);
      expect(r.texto).toBe(c.texto);
      // Toda variable usada en el contenido por defecto esta declarada.
      const declaradas = d.variables.map((v) => v.nombre);
      for (const v of variablesUsadas(d.asunto + d.cuerpoHtml + d.cuerpoTexto)) expect(declaradas).toContain(v);
    }
  });
});

describe("conPlantillasCorreo", () => {
  const correo = () => plantillaConfirmacionCompra({ para: "ana@x.cl", nombre: "Ana", folio: "CM-7", total: "$5.000" });

  it("con plantilla activa arma asunto, HTML y texto con ella", async () => {
    const repo = new RepoMemoria();
    repo.filas.set("confirmacion_compra", fila("confirmacion_compra", { asunto: "Gracias {{nombre}}: orden {{folio}}", cuerpoTexto: null }));
    const t = transporte();
    await conPlantillasCorreo({ servicioCorreo: t.servicio, plantillaCorreoRepository: repo }).enviar(correo());
    expect(t.enviados).toHaveLength(1);
    expect(t.enviados[0]).toMatchObject({ para: "ana@x.cl", asunto: "Gracias Ana: orden CM-7" });
    expect(t.enviados[0]!.html).toContain("<strong>CM-7</strong>");
    expect(t.enviados[0]!.texto).toContain("Total: $5.000");
    expect(t.enviados[0]).not.toHaveProperty("plantilla");
  });

  it("sin plantilla, inactiva o con la base caida envia el texto del codigo", async () => {
    const original = correo();
    const { plantilla: _p, ...respaldo } = original;
    for (const preparar of [
      (r: RepoMemoria) => void r,
      (r: RepoMemoria) => void r.filas.set("confirmacion_compra", fila("confirmacion_compra", { asunto: "NO", activa: false })),
      (r: RepoMemoria) => void (r.falla = true)
    ]) {
      const repo = new RepoMemoria();
      preparar(repo);
      const t = transporte();
      const logs: string[] = [];
      await conPlantillasCorreo({ servicioCorreo: t.servicio, plantillaCorreoRepository: repo, log: (m) => logs.push(m) }).enviar(correo());
      expect(t.enviados).toEqual([respaldo]);
      expect(logs.length).toBe(repo.falla ? 1 : 0);
    }
  });

  it("un correo sin plantilla pasa tal cual y los errores del transporte se propagan", async () => {
    const repo = new RepoMemoria();
    const t = transporte();
    await conPlantillasCorreo({ servicioCorreo: t.servicio, plantillaCorreoRepository: repo }).enviar({ para: "a@x.cl", asunto: "A", texto: "B" });
    expect(t.enviados).toEqual([{ para: "a@x.cl", asunto: "A", texto: "B" }]);
    const caido = { enviar: async () => Promise.reject(new Error("smtp caido")) };
    await expect(conPlantillasCorreo({ servicioCorreo: caido, plantillaCorreoRepository: repo }).enviar(correo())).rejects.toThrow("smtp caido");
  });
});

describe("casos de uso del admin", () => {
  it("lista todo el catalogo: lo no guardado con el contenido por defecto", async () => {
    const repo = new RepoMemoria();
    repo.filas.set("nueva_orden_proveedor", fila("nueva_orden_proveedor", { id: 9, asunto: "Venta {{folio}}", activa: false }));
    const { plantillas } = await listarPlantillasCorreo({ plantillaCorreoRepository: repo })();
    expect(plantillas.map((p) => p.clave)).toEqual(CATALOGO_PLANTILLAS_CORREO.map((p) => p.clave));
    const venta = plantillas.find((p) => p.clave === "nueva_orden_proveedor")!;
    expect(venta).toMatchObject({ id: 9, guardada: true, modificada: true, activa: false, asunto: "Venta {{folio}}" });
    const compra = plantillas.find((p) => p.clave === "confirmacion_compra")!;
    expect(compra).toMatchObject({ id: null, guardada: false, modificada: false, activa: true });
    expect(compra.variables.map((v) => v.nombre)).toEqual(["nombre", "folio", "total"]);
  });

  it("una clave que no es del sistema es 404", async () => {
    await expect(obtenerPlantillaCorreo({ plantillaCorreoRepository: new RepoMemoria() })("no_existe")).rejects.toMatchObject({ statusCode: 404 });
  });

  it("guardar valida, rechaza variables que el evento no entrega y audita solo lo que cambia", async () => {
    const repo = new RepoMemoria();
    const caso = actualizarPlantillaCorreo({ plantillaCorreoRepository: repo });
    const d = plantillaCorreoPorDefecto("confirmacion_compra")!;

    await expect(caso("confirmacion_compra", { asunto: "", cuerpoHtml: "x" }, 1)).rejects.toMatchObject({ statusCode: 400, code: "VALIDACION" });
    await expect(caso("confirmacion_compra", { asunto: "Hola {{rut}}", cuerpoHtml: "x" }, 1)).rejects.toMatchObject({
      statusCode: 400,
      code: "VARIABLE_DESCONOCIDA"
    });

    const r1 = await caso("confirmacion_compra", { asunto: "Tu compra {{folio}} esta lista", cuerpoHtml: d.cuerpoHtml, cuerpoTexto: d.cuerpoTexto }, 1);
    expect(r1).toMatchObject({ cambiado: true, plantilla: { asunto: "Tu compra {{folio}} esta lista", guardada: true, modificada: true, activa: true } });
    expect(repo.auditoria.at(-1)).toMatchObject({
      entidad: "plantilla_correo",
      accion: "crear",
      usuarioId: 1,
      datosDespues: { clave: "confirmacion_compra", asunto: "Tu compra {{folio}} esta lista" }
    });

    const igual = await caso("confirmacion_compra", { asunto: "Tu compra {{folio}} esta lista", cuerpoHtml: d.cuerpoHtml, cuerpoTexto: d.cuerpoTexto }, 1);
    expect(igual.cambiado).toBe(false);
    expect(repo.auditoria).toHaveLength(1);

    await caso("confirmacion_compra", { asunto: "Tu compra {{folio}} esta lista", cuerpoHtml: d.cuerpoHtml, cuerpoTexto: d.cuerpoTexto, activa: false }, 1);
    expect(repo.auditoria.at(-1)).toMatchObject({
      accion: "editar",
      datosAntes: { activa: true },
      datosDespues: { clave: "confirmacion_compra", activa: false }
    });

    const rest = await restaurarPlantillaCorreo({ plantillaCorreoRepository: repo })("confirmacion_compra", 1);
    expect(rest.plantilla).toMatchObject({ asunto: d.asunto, modificada: false, activa: false });
    expect(repo.auditoria.at(-1)).toMatchObject({ accion: "editar", datosAntes: { asunto: "Tu compra {{folio}} esta lista" } });
  });

  it("vista previa con los datos de ejemplo y el borrador sin guardar", async () => {
    const repo = new RepoMemoria();
    const r = await vistaPreviaPlantillaCorreo({ plantillaCorreoRepository: repo })("confirmacion_compra", {
      asunto: "Compra {{folio}} de {{nombre}} {{otra}}"
    });
    expect(r.asunto).toBe("Compra CM-10042 de Camila Rojas");
    expect(r.html).toContain("$84.990");
    expect(r.variablesDesconocidas).toEqual(["otra"]);
    expect(repo.filas.size).toBe(0);
  });

  it("correo de prueba: sale con [Prueba] y queda auditado; si el SMTP falla responde 502 y tambien audita", async () => {
    const repo = new RepoMemoria();
    const t = transporte();
    const r = await enviarPruebaPlantillaCorreo({ plantillaCorreoRepository: repo, servicioCorreo: t.servicio })(
      "nueva_orden_proveedor",
      { para: "demo@gmail.com" },
      1
    );
    expect(r).toEqual({ enviado: true, para: "demo@gmail.com", asunto: "[Prueba] Nueva orden CM-10042" });
    expect(t.enviados[0]!.html).toContain("Distribuidora Los Andes");
    expect(repo.auditoria.at(-1)).toMatchObject({ entidad: "correo_prueba", accion: "crear", datosDespues: { para: "demo@gmail.com", enviado: true } });

    await expect(
      enviarPruebaPlantillaCorreo({ plantillaCorreoRepository: repo, servicioCorreo: t.servicio })("nueva_orden_proveedor", { para: "no-es-correo" }, 1)
    ).rejects.toMatchObject({ statusCode: 400 });

    const caido = { enviar: async () => Promise.reject(new Error("535 Authentication failed")) };
    await expect(
      enviarPruebaPlantillaCorreo({ plantillaCorreoRepository: repo, servicioCorreo: caido })("nueva_orden_proveedor", { para: "demo@gmail.com" }, 1)
    ).rejects.toMatchObject({ statusCode: 502, code: "CORREO_NO_ENVIADO" });
    expect(repo.auditoria.at(-1)).toMatchObject({ datosDespues: { enviado: false, error: "535 Authentication failed" } });
  });
});
