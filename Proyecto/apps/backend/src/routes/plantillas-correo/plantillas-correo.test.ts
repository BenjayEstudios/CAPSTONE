import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import Fastify from "fastify";
import jwt from "jsonwebtoken";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import type { DatosPlantillaCorreo, PlantillaCorreo, RegistroAuditoria } from "@cotizapp/domain";

// Rutas de plantillas de correo (KAN-234) con el repositorio en memoria, y el
// ServicioCorreo real de lib/mail.ts (consola a un directorio temporal +
// MAIL_REDIRIGIR_A + plantillas), para ver de punta a punta que un correo del
// sistema sale con la plantilla editada y redirigido.
const SECRET = "secreto-solo-para-test";
let app: FastifyInstance;
const salida = mkdtempSync(path.join(tmpdir(), "kan234-correo-"));

const usuarios: Record<number, Record<string, string>> = {
  1: { cambiar_permisos: "total" },
  2: { crear_producto: "total" },
  3: { cambiar_permisos: "parcial" }
};
const filas = new Map<string, PlantillaCorreo>();
const auditoria: RegistroAuditoria[] = [];

vi.mock("@cotizapp/infrastructure", async (orig) => ({
  ...(await orig<typeof import("@cotizapp/infrastructure")>()),
  DrizzleUsuarioRepository: class {
    async buscarPorId(id: number) {
      const p = usuarios[id];
      return p ? { usuario: { id, estado: "activo" }, rol: { id, permisos: p }, organizacion: {} } : null;
    }
  },
  DrizzlePlantillaCorreoRepository: class {
    async listar() {
      return [...filas.values()];
    }
    async buscarPorClave(clave: string) {
      return filas.get(clave) ?? null;
    }
    async guardar(d: DatosPlantillaCorreo, usuarioId: number, a: Omit<RegistroAuditoria, "entidadId">) {
      const fila: PlantillaCorreo = { id: filas.get(d.clave)?.id ?? filas.size + 1, ...d, actualizadoPor: usuarioId, actualizadoPorNombre: "Admin", actualizadoEn: new Date() };
      filas.set(d.clave, fila);
      auditoria.push({ ...a, entidadId: fila.id });
      return fila;
    }
    async registrarAuditoria(a: RegistroAuditoria) {
      auditoria.push(a);
    }
  }
}));

const bearer = (sub: string) => ({ authorization: `Bearer ${jwt.sign({ sub, organizacionId: 1, rol: "x" }, SECRET)}` });

function correosEscritos(ext = ".txt"): string[] {
  return readdirSync(salida)
    .filter((f) => f.endsWith(ext))
    .sort()
    .map((f) => readFileSync(path.join(salida, f), "utf8"));
}

beforeAll(async () => {
  vi.stubEnv("JWT_SECRET", SECRET);
  const { plantillaCorreoRoutes } = await import("./index.js");
  const { errorHandler } = await import("../../lib/error-handler.js");
  const { crearServicioCorreo, marcaCorreo } = await import("../../lib/mail.js");
  app = Fastify();
  app.setErrorHandler(errorHandler);
  app.decorate(
    "servicioCorreo",
    crearServicioCorreo(
      {
        MAIL_DRIVER: "consola",
        MAIL_OUT_DIR: salida,
        SMTP_PORT: 587,
        MAIL_REDIRIGIR_A: ["demo@gmail.com"],
        ECOMMERCE_URL: "https://tienda.test/"
      } as Parameters<typeof crearServicioCorreo>[0],
      {} as never
    )
  );
  app.decorate("marcaCorreo", marcaCorreo({ ECOMMERCE_URL: "https://tienda.test/" }));
  plantillaCorreoRoutes.forEach((r) => app.route(r));
});
afterAll(() => rmSync(salida, { recursive: true, force: true }));
beforeEach(() => {
  filas.clear();
  auditoria.length = 0;
  for (const f of readdirSync(salida)) rmSync(path.join(salida, f));
});

describe("rutas de plantillas de correo", () => {
  it("sin token 401; sin cambiar_permisos en total 403 (todas las rutas)", async () => {
    expect((await app.inject({ method: "GET", url: "/plantillas-correo" })).statusCode).toBe(401);
    const rutas: Array<["GET" | "PUT" | "POST", string]> = [
      ["GET", "/plantillas-correo"],
      ["GET", "/plantillas-correo/confirmacion_compra"],
      ["PUT", "/plantillas-correo/confirmacion_compra"],
      ["POST", "/plantillas-correo/confirmacion_compra/restaurar"],
      ["POST", "/plantillas-correo/confirmacion_compra/vista-previa"],
      ["POST", "/plantillas-correo/confirmacion_compra/prueba"]
    ];
    for (const [method, url] of rutas) {
      for (const sub of ["2", "3"]) {
        expect((await app.inject({ method, url, headers: bearer(sub), payload: {} })).statusCode, `${method} ${url} con ${sub}`).toBe(403);
      }
    }
    expect(auditoria).toHaveLength(0);
  });

  it("lista el catalogo y devuelve 404 para una clave que no es del sistema", async () => {
    const r = await app.inject({ method: "GET", url: "/plantillas-correo", headers: bearer("1") });
    expect(r.statusCode).toBe(200);
    expect(r.json().plantillas.map((p: { clave: string }) => p.clave)).toEqual([
      "confirmacion_compra",
      "nueva_orden_proveedor",
      "recuperacion_clave",
      "invitacion_usuario",
      "revision_documento_proveedor",
      "nomina_liquidaciones",
      "solicitud_anticipo_admin",
      "anticipo_resuelto",
      "estado_pedido",
      "productos_anulados"
    ]);
    const no = await app.inject({ method: "GET", url: "/plantillas-correo/no_existe", headers: bearer("1") });
    expect(no.statusCode).toBe(404);
    expect(no.json().error.code).toBe("PLANTILLA_NO_ENCONTRADA");
    expect((await app.inject({ method: "GET", url: "/plantillas-correo/Mala-Clave", headers: bearer("1") })).statusCode).toBe(400);
  });

  it("guardar audita y el siguiente correo de compra sale con el asunto nuevo, redirigido", async () => {
    const actual = (await app.inject({ method: "GET", url: "/plantillas-correo/confirmacion_compra", headers: bearer("1") })).json();
    const put = await app.inject({
      method: "PUT",
      url: "/plantillas-correo/confirmacion_compra",
      headers: bearer("1"),
      payload: { asunto: "Pedido {{folio}} confirmado", cuerpoHtml: actual.cuerpoHtml, cuerpoTexto: actual.cuerpoTexto }
    });
    expect(put.statusCode).toBe(200);
    expect(put.json()).toMatchObject({ cambiado: true, plantilla: { asunto: "Pedido {{folio}} confirmado", modificada: true } });
    expect(auditoria).toEqual([expect.objectContaining({ entidad: "plantilla_correo", accion: "crear", usuarioId: 1 })]);

    const { plantillaConfirmacionCompra } = await import("@cotizapp/application");
    await app.servicioCorreo.enviar(
      plantillaConfirmacionCompra({ para: "compras@elfogon.test", nombre: "El <b>Fogon</b>", folio: "CM-10099", total: "$12.000" })
    );
    const [txt] = correosEscritos();
    expect(txt).toContain("Para: demo@gmail.com");
    expect(txt).toContain("Asunto: [para: compras@elfogon.test] Pedido CM-10099 confirmado");
    expect(txt).toContain("Total pagado: $12.000");
    expect(txt).toContain("Un producto. Todos los distribuidores. Un solo carro.");
    // El HTML sale con el diseno, el logo servido por la tienda y el nombre escapado.
    const [html] = correosEscritos(".html");
    expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(html).toContain('src="https://tienda.test/marca/logo-correo.png"');
    expect(html).toContain("El &lt;b&gt;Fogon&lt;/b&gt;");
    expect(html).not.toContain("<b>Fogon</b>");
  });

  it("variable desconocida 400 y validacion 400", async () => {
    const r = await app.inject({
      method: "PUT",
      url: "/plantillas-correo/nueva_orden_proveedor",
      headers: bearer("1"),
      payload: { asunto: "Venta {{rut}}", cuerpoHtml: "<p>x</p>" }
    });
    expect(r.statusCode).toBe(400);
    expect(r.json().error.code).toBe("VARIABLE_DESCONOCIDA");
    const v = await app.inject({ method: "PUT", url: "/plantillas-correo/nueva_orden_proveedor", headers: bearer("1"), payload: { asunto: "" } });
    expect(v.statusCode).toBe(400);
  });

  it("vista previa y correo de prueba (redirigido y auditado); restaurar", async () => {
    const vp = await app.inject({
      method: "POST",
      url: "/plantillas-correo/recuperacion_clave/vista-previa",
      headers: bearer("1"),
      payload: { asunto: "Hola {{nombre}}" }
    });
    expect(vp.statusCode).toBe(200);
    expect(vp.json()).toMatchObject({ asunto: "Hola Camila Rojas", variablesDesconocidas: [] });
    expect(vp.json().html).toContain("https://cotizapp.duckdns.org/restablecer-clave?token=ejemplo");
    expect(vp.json().html).toMatch(/^<!DOCTYPE html>/);
    expect(vp.json().html).toContain("Crear contraseña nueva");
    expect(vp.json().html).toContain('href="https://tienda.test"');
    expect(vp.json().texto).toContain("vence en 30 minutos");

    const pr = await app.inject({ method: "POST", url: "/plantillas-correo/recuperacion_clave/prueba", headers: bearer("1"), payload: { para: "yo@gmail.com" } });
    expect(pr.statusCode).toBe(200);
    expect(pr.json()).toEqual({
      enviado: true,
      para: "yo@gmail.com",
      destinatarios: ["yo@gmail.com"],
      asunto: "[Prueba] Recupera tu contraseña de Cotizapp"
    });
    expect(correosEscritos()[0]).toContain("Para: demo@gmail.com\nAsunto: [para: yo@gmail.com] [Prueba] Recupera tu contraseña de Cotizapp");
    // La prueba sale con el diseno completo, igual que un correo real.
    expect(correosEscritos(".html")[0]).toContain("Crear contraseña nueva");
    expect(correosEscritos(".html")[0]).toContain('alt="Cotizapp"');
    expect(auditoria.at(-1)).toMatchObject({ entidad: "correo_prueba", datosDespues: { enviado: true, para: "yo@gmail.com" } });

    const mala = await app.inject({ method: "POST", url: "/plantillas-correo/recuperacion_clave/prueba", headers: bearer("1"), payload: { para: "x" } });
    expect(mala.statusCode).toBe(400);

    // Varios destinatarios (2026-12-11): uno, tres, con duplicado, invalido y mas de 5.
    for (const f of readdirSync(salida)) rmSync(path.join(salida, f));
    const varios = await app.inject({
      method: "POST",
      url: "/plantillas-correo/recuperacion_clave/prueba",
      headers: bearer("1"),
      payload: { para: ["ana@x.cl", "beto@y.cl, ana@x.cl", "caro@z.cl"] }
    });
    expect(varios.statusCode).toBe(200);
    expect(varios.json()).toMatchObject({ para: "ana@x.cl, beto@y.cl, caro@z.cl", destinatarios: ["ana@x.cl", "beto@y.cl", "caro@z.cl"] });
    // Un solo correo (redirigido), con los tres destinatarios pedidos en el asunto.
    expect(correosEscritos()).toHaveLength(1);
    expect(correosEscritos()[0]).toContain("Asunto: [para: ana@x.cl, beto@y.cl, caro@z.cl] [Prueba]");
    expect(auditoria.at(-1)).toMatchObject({ datosDespues: { destinatarios: ["ana@x.cl", "beto@y.cl", "caro@z.cl"], enviado: true } });
    const invalido = await app.inject({ method: "POST", url: "/plantillas-correo/recuperacion_clave/prueba", headers: bearer("1"), payload: { para: "ana@x.cl, ana" } });
    expect(invalido.statusCode).toBe(400);
    expect(invalido.json().error.message).toBe("para: Correo invalido: ana");
    const seis = await app.inject({
      method: "POST",
      url: "/plantillas-correo/recuperacion_clave/prueba",
      headers: bearer("1"),
      payload: { para: "a@x.cl,b@x.cl,c@x.cl,d@x.cl,e@x.cl,f@x.cl" }
    });
    expect(seis.statusCode).toBe(400);
    expect(seis.json().error.message).toContain("Maximo 5 correos");

    const rs = await app.inject({ method: "POST", url: "/plantillas-correo/recuperacion_clave/restaurar", headers: bearer("1") });
    expect(rs.statusCode).toBe(200);
    expect(rs.json().plantilla).toMatchObject({ guardada: true, modificada: false });
  });
});

describe("MAIL_REDIRIGIR_A con varias casillas (lib/mail.ts)", () => {
  it("un correo del sistema sale UNA vez hacia las tres casillas, con el destinatario original en el asunto", async () => {
    const { crearServicioCorreo } = await import("../../lib/mail.js");
    const dir = mkdtempSync(path.join(tmpdir(), "correo-varias-"));
    try {
      const servicio = crearServicioCorreo({
        MAIL_DRIVER: "consola",
        MAIL_OUT_DIR: dir,
        SMTP_PORT: 587,
        MAIL_REDIRIGIR_A: ["a@x.cl", "b@y.cl", "c@z.cl"]
      } as Parameters<typeof crearServicioCorreo>[0]);
      await servicio.enviar({ para: "compras@elfogon.test", asunto: "Confirmacion de compra CM-1", texto: "hola" });
      const txt = readdirSync(dir).filter((f) => f.endsWith(".txt"));
      expect(txt).toHaveLength(1);
      expect(readFileSync(path.join(dir, txt[0]!), "utf8")).toContain(
        "Para: a@x.cl, b@y.cl, c@z.cl\nAsunto: [para: compras@elfogon.test] Confirmacion de compra CM-1"
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
