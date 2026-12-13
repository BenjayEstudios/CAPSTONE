import { describe, expect, it } from "vitest";
import { CATALOGO_PLANTILLAS_CORREO, LARGO_MAXIMO_ASUNTO, LARGO_MAXIMO_CUERPO } from "./plantilla-correo.dto.js";

// Contrato del catalogo de correos (KAN-234 + diseno del 2026-12-11).
const usadas = (texto: string) => [...texto.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)].map((m) => m[1] as string);

describe("CATALOGO_PLANTILLAS_CORREO", () => {
  it("claves unicas: las cuatro de siempre y las del 2026-12-12 (documentos, nomina, estado y anulacion), en el mismo orden", () => {
    expect(CATALOGO_PLANTILLAS_CORREO.map((p) => p.clave)).toEqual([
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
  });

  it("toda variable usada esta declarada y toda variable declarada tiene descripcion y ejemplo", () => {
    for (const p of CATALOGO_PLANTILLAS_CORREO) {
      const declaradas = new Set(p.variables.map((v) => v.nombre));
      expect(declaradas.size).toBe(p.variables.length);
      for (const n of usadas(p.asunto + p.cuerpoHtml + p.cuerpoTexto + p.preheader + p.motivo)) expect(declaradas, `${p.clave}: ${n}`).toContain(n);
      for (const v of p.variables) {
        expect(v.descripcion.trim(), `${p.clave}.${v.nombre}`).not.toBe("");
        expect(v.ejemplo.trim(), `${p.clave}.${v.nombre}`).not.toBe("");
      }
    }
  });

  it("las variables de antes siguen (retrocompatible con las plantillas ya guardadas)", () => {
    const nombres = (clave: string) => CATALOGO_PLANTILLAS_CORREO.find((p) => p.clave === clave)!.variables.map((v) => v.nombre);
    expect(nombres("confirmacion_compra")).toEqual(expect.arrayContaining(["nombre", "folio", "total"]));
    expect(nombres("nueva_orden_proveedor")).toEqual(expect.arrayContaining(["nombre_proveedor", "folio", "url_orden"]));
    expect(nombres("recuperacion_clave")).toEqual(expect.arrayContaining(["nombre", "url_recuperacion"]));
    expect(nombres("invitacion_usuario")).toEqual(expect.arrayContaining(["nombre", "email", "clave_temporal", "url_panel"]));
  });

  it("los bloques van en el cuerpo, en su propia linea, y nunca en asunto, preheader ni motivo", () => {
    for (const p of CATALOGO_PLANTILLAS_CORREO) {
      const bloques = p.variables.filter((v) => v.bloque).map((v) => v.nombre);
      expect(bloques.length, p.clave).toBeGreaterThan(0);
      for (const b of bloques) {
        expect(p.cuerpoHtml).toMatch(new RegExp(`(^|\\n)\\{\\{${b}\\}\\}(\\n|$)`));
        expect(p.cuerpoTexto).toContain(`{{${b}}}`);
        expect(usadas(p.asunto + p.preheader + p.motivo)).not.toContain(b);
      }
    }
  });

  it("la clave temporal nunca va en el asunto ni en el preheader (se ven en la bandeja)", () => {
    for (const p of CATALOGO_PLANTILLAS_CORREO) {
      expect(usadas(p.asunto + p.preheader)).not.toContain("clave_temporal");
      expect(usadas(p.asunto + p.preheader)).not.toContain("datos_acceso");
    }
  });

  it("caben en los largos que acepta el editor y el cuerpo HTML es parcial (sin marco)", () => {
    for (const p of CATALOGO_PLANTILLAS_CORREO) {
      expect(p.asunto.length).toBeLessThanOrEqual(LARGO_MAXIMO_ASUNTO);
      expect(p.cuerpoHtml.length).toBeLessThanOrEqual(LARGO_MAXIMO_CUERPO);
      expect(p.cuerpoHtml).not.toMatch(/<(html|body|head|style|script)\b/i);
      expect(p.preheader.trim()).not.toBe("");
      expect(p.motivo).toMatch(/^Recibes este correo porque/);
    }
  });
});
