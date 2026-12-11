import { describe, expect, it } from "vitest";
import { bloqueDatosAcceso, bloqueDetalleVenta, clp } from "./correo-bloques.js";
import { botonCorreo, COLORES_CORREO, escaparHtml, estilizarCuerpo, LEMA_COTIZAPP, marcoCorreoHtml, pieTextoCorreo } from "./correo-diseno.js";

const marca = { urlTienda: "https://cotizapp.duckdns.org", urlLogo: "https://cotizapp.duckdns.org/marca/logo-correo.png" };
const marco = (cambios: Partial<Parameters<typeof marcoCorreoHtml>[0]> = {}) =>
  marcoCorreoHtml({ asunto: "Asunto <1>", preheader: "Resumen corto", motivo: "Recibes esto por algo.", cuerpoHtml: "<p>Cuerpo</p>", marca, ...cambios });

describe("marco de los correos", () => {
  it("documento completo: tablas de presentacion, 600 px, Outlook, solo claro y sin JS ni CSS externo", () => {
    const html = marco();
    expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(html).toContain('role="presentation"');
    expect(html).toContain("max-width:600px");
    expect(html).toContain('<!--[if mso]><table role="presentation" width="600"');
    expect(html).toContain('<meta name="color-scheme" content="light only">');
    expect(html).toContain("<title>Asunto &lt;1&gt;</title>");
    expect(html).not.toMatch(/<script|<link\s|@import|javascript:/i);
  });

  it("identidad: fondo, encabezado petroleo con el logo PNG y alt, pie con lema, tienda y motivo", () => {
    const html = marco();
    expect(html).toContain(`background-color:${COLORES_CORREO.fondo}`);
    expect(html).toContain(`bgcolor="${COLORES_CORREO.petroleo}"`);
    expect(html).toContain('src="https://cotizapp.duckdns.org/marca/logo-correo.png"');
    expect(html).toContain('alt="Cotizapp"');
    expect(html).toContain(LEMA_COTIZAPP);
    expect(html).toContain('href="https://cotizapp.duckdns.org"');
    expect(html).toContain("cotizapp.duckdns.org</a>");
    expect(html).toContain("Recibes esto por algo.");
  });

  it("sin URL de logo usa el logo de texto", () => {
    const html = marco({ marca: { ...marca, urlLogo: null } });
    expect(html).not.toContain("<img");
    expect(html).toContain(`Cotiz<span style="color:${COLORES_CORREO.aqua};">app</span>`);
  });

  it("preheader oculto y escapado; vacio no deja el div", () => {
    const html = marco({ preheader: "Pago de <b>$1</b>" });
    expect(html).toMatch(/<div style="display:none;[^"]*mso-hide:all;[^"]*">Pago de &lt;b&gt;\$1&lt;\/b&gt;/);
    expect(marco({ preheader: "  " })).not.toContain("mso-hide:all");
  });

  it("pie de texto plano con lema, tienda y motivo", () => {
    expect(pieTextoCorreo(marca, "Motivo.")).toBe(
      `\n\n--\nCotizapp · ${LEMA_COTIZAPP}\nhttps://cotizapp.duckdns.org\nMotivo. Este es un mensaje automático de Cotizapp.`
    );
  });
});

describe("estilos en linea del cuerpo editable", () => {
  it("agrega estilo a las etiquetas simples y respeta las que ya traen uno", () => {
    const html = estilizarCuerpo('<h1>T</h1><p>a <a href="x">b</a></p><p style="color:red">c</p><ul><li>d</li></ul><hr><br>');
    expect(html).toContain('<h1 class="cz-h1" style="margin:0 0 16px;');
    expect(html).toMatch(/<p style="margin:0 0 16px;[^"]*">a <a href="x" style="color:#13807B;/);
    expect(html).toContain('<p style="color:red">c</p>');
    expect(html).toMatch(/<ul style="[^"]+"><li style="margin:0 0 6px;">d<\/li><\/ul>/);
    expect(html).toMatch(/<hr style="[^"]+">/);
    expect(html).toContain("<br>");
  });

  it("no toca etiquetas parecidas (pre, span, table)", () => {
    expect(estilizarCuerpo("<pre>x</pre><span>y</span><table></table>")).toBe("<pre>x</pre><span>y</span><table></table>");
  });
});

describe("bloques", () => {
  it("boton a prueba de Outlook (VML + celda con fondo), escapado y con su texto", () => {
    const b = botonCorreo("Ver <pedido>", 'https://x.cl/?a=1&b="2"', { enlaceAlternativo: true });
    expect(b.html).toContain("<v:roundrect");
    expect(b.html).toContain(`bgcolor="${COLORES_CORREO.turquesa}"`);
    expect(b.html).toContain('href="https://x.cl/?a=1&amp;b=&quot;2&quot;"');
    expect(b.html).toContain("Ver &lt;pedido&gt;");
    expect(b.html).toContain("Si el botón no funciona");
    expect(b.texto).toBe('Ver <pedido>: https://x.cl/?a=1&b="2"');
    expect(botonCorreo("X", "")).toEqual({ html: "", texto: "" });
  });

  it("todo <p> y <a> de los bloques trae estilo (estilizarCuerpo no los cambia)", () => {
    const b = bloqueDetalleVenta({
      folio: "CM-1",
      comprador: "El Fogon",
      envio: { proveedor: "P", modalidad: "despacho", entrega: "Despacho a X", plazoHoras: 24, lineas: [{ producto: "A", formato: "1 kg", cajas: 2, precioCaja: 1000, total: 2000 }], subtotal: 2000, despacho: 500 },
      comisionPct: "5.00",
      comision: 100,
      neto: 2400
    });
    expect(estilizarCuerpo(b.html)).toBe(b.html);
    expect(b.html).toContain("$2.400");
    expect(b.texto).toContain("Recibes: $2.400");
    expect(b.texto).toContain("- A (1 kg): 2 cajas × $1.000 = $2.000");
    expect(b.texto).toContain("Comisión Cotizapp (5 %): -$100");
  });

  it("datos de acceso: la clave va destacada y escapada", () => {
    const b = bloqueDatosAcceso({ email: "u@x.cl", claveTemporal: "a<b>&c" });
    expect(b.html).toContain("a&lt;b&gt;&amp;c");
    expect(b.texto).toBe("Usuario: u@x.cl\nClave temporal: a<b>&c");
  });

  it("clp y escaparHtml", () => {
    expect(clp(84990)).toBe("$84.990");
    expect(escaparHtml(`<a href='x'>&</a>`)).toBe("&lt;a href=&#39;x&#39;&gt;&amp;&lt;/a&gt;");
  });
});
