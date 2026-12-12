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
  plantillaEstadoPedido,
  plantillaInvitacionUsuario,
  plantillaNominaLiquidaciones,
  plantillaSolicitudAnticipoAdmin,
  plantillaAnticipoResuelto,
  plantillaRevisionDocumento,
  plantillaProductosAnulados,
  plantillaNuevaOrdenProveedor,
  plantillaRecuperacionContrasena
} from "./correos.js";
import { bloquesDeEjemplo } from "./correo-bloques.js";
import { escaparHtml, type MarcaCorreo } from "./correo-diseno.js";
import {
  actualizarPlantillaCorreo,
  componerCorreo,
  conPlantillasCorreo,
  enviarPruebaPlantillaCorreo,
  htmlATexto,
  listarPlantillasCorreo,
  obtenerPlantillaCorreo,
  renderizarPlantillaCorreo,
  restaurarPlantillaCorreo,
  variablesUsadas,
  vistaPreviaPlantillaCorreo
} from "./plantillas-correo.use-cases.js";

const marca: MarcaCorreo = { urlTienda: "https://tienda.test", urlLogo: "https://tienda.test/marca/logo-correo.png" };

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

  it("el contenido por defecto de cada plantilla reproduce el correo del codigo (con y sin detalle)", () => {
    const envio = {
      proveedor: "Los Andes",
      modalidad: "despacho" as const,
      entrega: "Despacho a Calle 1, Santiago",
      plazoHoras: 48,
      lineas: [{ producto: "Arroz", formato: "Bolsa 1 kg", cajas: 2, precioCaja: 500, total: 1000 }],
      subtotal: 1000,
      despacho: 0
    };
    const correos = [
      plantillaConfirmacionCompra({ para: "a@x.cl", nombre: "Ana", folio: "CM-1", total: "$1.000" }),
      plantillaConfirmacionCompra({
        para: "a@x.cl",
        nombre: "Ana",
        folio: "CM-1",
        total: "$1.000",
        urlPedido: "https://x.cl/pedidos/1",
        detalle: { folio: "CM-1", total: 1000, envios: [envio] }
      }),
      plantillaNuevaOrdenProveedor({ para: "p@x.cl", nombreProveedor: "Los Andes", folio: "CM-1", urlOrden: "https://x.cl/proveedor/ventas" }),
      plantillaNuevaOrdenProveedor({
        para: "p@x.cl",
        nombreProveedor: "Los Andes",
        folio: "CM-1",
        urlOrden: "https://x.cl/proveedor/ventas",
        detalle: { folio: "CM-1", comprador: "El Fogon", envio, comisionPct: "5.00", comision: 50, neto: 950 }
      }),
      plantillaRecuperacionContrasena({ para: "a@x.cl", nombre: "Ana", urlRecuperacion: "https://x.cl/r?t=1", minutosVigencia: 30 }),
      plantillaInvitacionUsuario({ para: "u@x.cl", nombre: "Pedro", claveTemporal: "Cl4ve!", urlPanel: "https://admin.x.cl" }),
      // 2026-12-12: revision de un documento (rechazado y aprobado, con y sin boton) y nomina de liquidaciones (con y sin aviso).
      plantillaRevisionDocumento({ para: "p@x.cl", nombreProveedor: "Los Andes", documento: "Inicio de actividades", aprobado: false, motivo: "Ilegible", urlDocumentos: "https://x.cl/proveedor/documentos" }),
      plantillaRevisionDocumento({ para: "p@x.cl", nombreProveedor: "Los Andes", documento: "Resolución sanitaria", aprobado: true, motivo: null }),
      plantillaNominaLiquidaciones({
        para: "banco@x.cl",
        corrida: 3,
        tipo: "semanal",
        periodo: "09-11-2026 al 15-11-2026",
        cantidad: 2,
        total: 123456,
        aviso: "",
        adjunto: { nombre: "n.xlsx", tipo: "application/octet-stream", contenido: new Uint8Array([1]) }
      }),
      plantillaNominaLiquidaciones({
        para: "banco@x.cl",
        corrida: 4,
        tipo: "anticipada",
        periodo: "09-11-2026 al 12-12-2026",
        cantidad: 1,
        total: 472479,
        aviso: "Depósito anticipado pedido por Los Andes.",
        adjunto: { nombre: "n.xlsx", tipo: "application/octet-stream", contenido: new Uint8Array([1]) },
        urlLiquidaciones: "https://admin.x.cl/liquidaciones"
      }),
      // Solicitud de deposito anticipado (al admin) y su resolucion (al proveedor), con y sin boton.
      plantillaSolicitudAnticipoAdmin({ para: "admin@x.cl", solicitud: 4, proveedor: "Los Andes", cantidad: 2, bruto: 141800, comisionAnticipo: 3000, neto: 128254, urlLiquidaciones: "https://admin.x.cl/liquidaciones" }),
      plantillaSolicitudAnticipoAdmin({ para: "admin@x.cl", solicitud: 5, proveedor: "Los Andes", cantidad: 1, bruto: 1000, comisionAnticipo: 3000, neto: 0 }),
      plantillaAnticipoResuelto({ para: "p@x.cl", nombreProveedor: "Los Andes", aprobado: true, motivo: null, cantidad: 2, neto: 128254, urlLiquidaciones: "https://x.cl/proveedor/liquidaciones" }),
      plantillaAnticipoResuelto({ para: "p@x.cl", nombreProveedor: "Los Andes", aprobado: false, motivo: "Reclamo abierto", cantidad: 2, neto: 128254 }),
      plantillaEstadoPedido({ para: "a@x.cl", nombre: "Ana", folio: "CM-1", urlPedido: "https://x.cl/pedidos/1", detalle: { estado: "despachado", envio, codigoSeguimiento: "STK-1" } }),
      plantillaEstadoPedido({ para: "a@x.cl", nombre: "Ana", folio: "CM-1", detalle: { estado: "entregado", envio } }),
      plantillaProductosAnulados({
        para: "a@x.cl",
        nombre: "Ana",
        folio: "CM-1",
        motivo: "sin stock",
        urlPedido: "https://x.cl/pedidos/1",
        detalle: { proveedor: "Los Andes", lineas: envio.lineas, despachoDevuelto: 990, total: 1990 }
      })
    ];
    expect([...new Set(correos.map((c) => c.plantilla?.clave))].sort()).toEqual(CATALOGO_PLANTILLAS_CORREO.map((p) => p.clave).sort());
    for (const c of correos) {
      const d = plantillaCorreoPorDefecto(c.plantilla!.clave)!;
      const r = renderizarPlantillaCorreo(d, c.plantilla!.variables, c.plantilla!.bloques);
      expect(r.asunto).toBe(c.asunto);
      expect(r.texto).toBe(c.texto);
      // Cada bloque que el correo entrega esta declarado como bloque en el catalogo.
      const bloques = d.variables.filter((v) => v.bloque).map((v) => v.nombre);
      expect(Object.keys(c.plantilla!.bloques ?? {}).sort()).toEqual([...bloques].sort());
      // Toda variable usada en el contenido por defecto esta declarada.
      const declaradas = d.variables.map((v) => v.nombre);
      for (const v of variablesUsadas(d.asunto + d.cuerpoHtml + d.cuerpoTexto)) expect(declaradas).toContain(v);
    }
  });
});

describe("conPlantillasCorreo", () => {
  const correo = () => plantillaConfirmacionCompra({ para: "ana@x.cl", nombre: "Ana", folio: "CM-7", total: "$5.000" });

  it("con plantilla activa arma asunto, HTML con el diseno y texto con ella", async () => {
    const repo = new RepoMemoria();
    repo.filas.set("confirmacion_compra", fila("confirmacion_compra", { asunto: "Gracias {{nombre}}: orden {{folio}}", cuerpoTexto: null }));
    const t = transporte();
    await conPlantillasCorreo({ servicioCorreo: t.servicio, plantillaCorreoRepository: repo, marca }).enviar(correo());
    expect(t.enviados).toHaveLength(1);
    expect(t.enviados[0]).toMatchObject({ para: "ana@x.cl", asunto: "Gracias Ana: orden CM-7" });
    const html = t.enviados[0]!.html!;
    expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(html).toContain(">CM-7</strong>");
    expect(html).toContain('src="https://tienda.test/marca/logo-correo.png"');
    expect(t.enviados[0]!.texto).toContain("Total pagado: $5.000");
    expect(t.enviados[0]!.texto).toContain("Un producto. Todos los distribuidores. Un solo carro.");
    expect(t.enviados[0]).not.toHaveProperty("plantilla");
  });

  it("sin fila, inactiva o con la base caida envia el contenido por defecto, con el diseno", async () => {
    const d = plantillaCorreoPorDefecto("confirmacion_compra")!;
    for (const preparar of [
      (r: RepoMemoria) => void r,
      (r: RepoMemoria) => void r.filas.set("confirmacion_compra", fila("confirmacion_compra", { asunto: "NO", activa: false })),
      (r: RepoMemoria) => void (r.falla = true)
    ]) {
      const repo = new RepoMemoria();
      preparar(repo);
      const t = transporte();
      const logs: string[] = [];
      await conPlantillasCorreo({ servicioCorreo: t.servicio, plantillaCorreoRepository: repo, marca, log: (m) => logs.push(m) }).enviar(correo());
      expect(t.enviados).toHaveLength(1);
      expect(t.enviados[0]!.asunto).toBe(d.asunto.replace("{{folio}}", "CM-7"));
      expect(t.enviados[0]!.html).toContain("¡Gracias por tu compra, Ana!");
      expect(t.enviados[0]!.texto.startsWith(correo().texto)).toBe(true);
      expect(logs.length).toBe(repo.falla ? 1 : 0);
    }
  });

  it("un correo sin plantilla pasa tal cual y los errores del transporte se propagan", async () => {
    const repo = new RepoMemoria();
    const t = transporte();
    await conPlantillasCorreo({ servicioCorreo: t.servicio, plantillaCorreoRepository: repo, marca }).enviar({ para: "a@x.cl", asunto: "A", texto: "B" });
    expect(t.enviados).toEqual([{ para: "a@x.cl", asunto: "A", texto: "B" }]);
    const caido = { enviar: async () => Promise.reject(new Error("smtp caido")) };
    await expect(conPlantillasCorreo({ servicioCorreo: caido, plantillaCorreoRepository: repo, marca }).enviar(correo())).rejects.toThrow("smtp caido");
  });

  it("los valores van escapados tambien dentro de los bloques y el diseno", async () => {
    const t = transporte();
    const malo = '<img src=x onerror="alert(1)">';
    await conPlantillasCorreo({ servicioCorreo: t.servicio, plantillaCorreoRepository: new RepoMemoria(), marca }).enviar(
      plantillaConfirmacionCompra({
        para: "a@x.cl",
        nombre: malo,
        folio: "CM-1",
        total: "$1",
        urlPedido: 'https://x.cl/"><script>',
        detalle: {
          folio: "CM-1",
          total: 1,
          envios: [{ proveedor: malo, modalidad: "retiro", entrega: malo, plazoHoras: null, lineas: [{ producto: malo, formato: null, cajas: 1, precioCaja: 1, total: 1 }], subtotal: 1, despacho: null }]
        }
      })
    );
    const html = t.enviados[0]!.html!;
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    // El texto plano no se escapa: es texto.
    expect(t.enviados[0]!.texto).toContain(malo);
  });

  it("si el render fallara, sale el texto del codigo", async () => {
    const t = transporte();
    const logs: string[] = [];
    const c = correo();
    const roto = { ...c, plantilla: { ...c.plantilla!, variables: null as unknown as Record<string, string> } };
    await conPlantillasCorreo({ servicioCorreo: t.servicio, plantillaCorreoRepository: new RepoMemoria(), marca, log: (m) => logs.push(m) }).enviar(roto);
    const { plantilla: _p, ...respaldo } = c;
    expect(t.enviados).toEqual([respaldo]);
    expect(logs).toHaveLength(1);
  });
});

describe("componerCorreo", () => {
  it("bloques: tal cual en el HTML, su texto en el texto plano, vacios en el asunto", () => {
    const r = componerCorreo({
      contenido: { asunto: "A {{b}} {{x}}", cuerpoHtml: "<p>{{x}}</p>\n{{b}}", cuerpoTexto: "{{x}}\n\n{{b}}\n\n{{vacio}}\n\nFin" },
      definicion: { preheader: "Pre {{x}}", motivo: "Motivo de {{x}}." },
      variables: { x: "<X>" },
      bloques: { b: { html: '<table data-b="1"><tr><td>B</td></tr></table>', texto: "Texto B" }, vacio: { html: "", texto: "" } },
      marca
    });
    expect(r.asunto).toBe("A <X>");
    expect(r.html).toContain('<table data-b="1">');
    expect(r.html).toContain("&lt;X&gt;</p>");
    expect(r.html).toContain("Pre &lt;X&gt;");
    expect(r.html).toContain("Motivo de &lt;X&gt;.");
    expect(r.texto).toMatch(/^<X>\n\nTexto B\n\nFin\n\n--\nCotizapp/);
    expect(r.texto).toContain("https://tienda.test");
  });

  it("sin texto alternativo, el texto sale del HTML con la version de texto de los bloques", () => {
    const r = renderizarPlantillaCorreo(
      { asunto: "x", cuerpoHtml: "<h1>Hola</h1>\n{{b}}\n<p>Chao</p>", cuerpoTexto: null },
      {},
      { b: { html: "<table><tr><td>no esto</td></tr></table>", texto: "Ver: https://x.cl" } }
    );
    expect(r.texto).toBe("Hola\n\nVer: https://x.cl\n\nChao");
  });

  it("la vista previa de cada plantilla trae el marco completo y sus bloques de ejemplo", () => {
    for (const d of CATALOGO_PLANTILLAS_CORREO) {
      const bloques = bloquesDeEjemplo(d.clave);
      expect(Object.keys(bloques).sort()).toEqual(d.variables.filter((v) => v.bloque).map((v) => v.nombre).sort());
      for (const b of Object.values(bloques)) {
        expect(b.html.length).toBeGreaterThan(0);
        expect(b.texto.length).toBeGreaterThan(0);
      }
    }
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
    expect(compra.variables.map((v) => v.nombre)).toEqual(["nombre", "folio", "total", "url_pedido", "detalle_compra", "boton_pedido"]);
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
    const r = await vistaPreviaPlantillaCorreo({ plantillaCorreoRepository: repo, marca })("confirmacion_compra", {
      asunto: "Compra {{folio}} de {{nombre}} {{otra}}"
    });
    expect(r.asunto).toBe("Compra CM-10042 de Camila Rojas");
    expect(r.html).toContain("$84.990");
    expect(r.html).toMatch(/^<!DOCTYPE html>/);
    expect(r.html).toContain("Distribuidora Los Andes");
    expect(r.html).toContain("Ver mi pedido");
    expect(r.html).toContain("Recibimos tu pago de $84.990");
    expect(r.texto).toContain("Aceite vegetal maravilla (Bidón 5 L): 3 cajas × $18.990 = $56.970");
    expect(r.variablesDesconocidas).toEqual(["otra"]);
    expect(repo.filas.size).toBe(0);
  });

  it("correo de prueba: sale con [Prueba] y queda auditado; si el SMTP falla responde 502 y tambien audita", async () => {
    const repo = new RepoMemoria();
    const t = transporte();
    const r = await enviarPruebaPlantillaCorreo({ plantillaCorreoRepository: repo, servicioCorreo: t.servicio, marca })(
      "nueva_orden_proveedor",
      { para: "demo@gmail.com" },
      1
    );
    expect(r).toEqual({ enviado: true, para: "demo@gmail.com", destinatarios: ["demo@gmail.com"], asunto: "[Prueba] Nueva orden CM-10042" });
    expect(t.enviados[0]!.html).toContain("Distribuidora Los Andes");
    expect(t.enviados[0]!.html).toContain("Ver la orden en mi panel");
    expect(t.enviados[0]!.html).toContain("$68.893");
    expect(repo.auditoria.at(-1)).toMatchObject({ entidad: "correo_prueba", accion: "crear", datosDespues: { para: "demo@gmail.com", enviado: true } });

    await expect(
      enviarPruebaPlantillaCorreo({ plantillaCorreoRepository: repo, servicioCorreo: t.servicio, marca })("nueva_orden_proveedor", { para: "no-es-correo" }, 1)
    ).rejects.toMatchObject({ statusCode: 400 });

    const caido = { enviar: async () => Promise.reject(new Error("535 Authentication failed")) };
    await expect(
      enviarPruebaPlantillaCorreo({ plantillaCorreoRepository: repo, servicioCorreo: caido, marca })("nueva_orden_proveedor", { para: "demo@gmail.com" }, 1)
    ).rejects.toMatchObject({ statusCode: 502, code: "CORREO_NO_ENVIADO" });
    expect(repo.auditoria.at(-1)).toMatchObject({ datosDespues: { enviado: false, error: "535 Authentication failed" } });
  });

  it("correo de prueba a varios destinatarios: un envio con todos, sin duplicados, auditado con la lista", async () => {
    const repo = new RepoMemoria();
    const t = transporte();
    const enviar = enviarPruebaPlantillaCorreo({ plantillaCorreoRepository: repo, servicioCorreo: t.servicio, marca });
    // Tres, separados por coma y con un duplicado.
    const r = await enviar("recuperacion_clave", { para: "a@x.cl, b@y.cl, A@x.cl, c@z.cl" }, 1);
    expect(r).toEqual({
      enviado: true,
      para: "a@x.cl, b@y.cl, c@z.cl",
      destinatarios: ["a@x.cl", "b@y.cl", "c@z.cl"],
      asunto: "[Prueba] Recupera tu contraseña de Cotizapp"
    });
    expect(t.enviados).toHaveLength(1);
    expect(t.enviados[0]!.para).toBe("a@x.cl, b@y.cl, c@z.cl");
    expect(repo.auditoria.at(-1)).toMatchObject({
      entidad: "correo_prueba",
      datosDespues: { para: "a@x.cl, b@y.cl, c@z.cl", destinatarios: ["a@x.cl", "b@y.cl", "c@z.cl"], enviado: true }
    });
    // Como lista tambien.
    await enviar("recuperacion_clave", { para: ["a@x.cl", "b@y.cl"] }, 1);
    expect(t.enviados.at(-1)!.para).toBe("a@x.cl, b@y.cl");

    // Uno invalido: 400 con el correo nombrado, sin enviar ni auditar.
    const antes = { enviados: t.enviados.length, auditoria: repo.auditoria.length };
    await expect(enviar("recuperacion_clave", { para: "a@x.cl, malo" }, 1)).rejects.toMatchObject({
      statusCode: 400,
      code: "VALIDACION",
      message: "para: Correo invalido: malo"
    });
    // Mas de 5 distintos: 400.
    await expect(enviar("recuperacion_clave", { para: "a@x.cl,b@x.cl,c@x.cl,d@x.cl,e@x.cl,f@x.cl" }, 1)).rejects.toMatchObject({
      statusCode: 400,
      message: "para: Maximo 5 correos distintos (vienen 6)"
    });
    expect(t.enviados).toHaveLength(antes.enviados);
    expect(repo.auditoria).toHaveLength(antes.auditoria);
  });
});
