import type { BloqueCorreo } from "@cotizapp/domain";

// Diseno comun de los correos de Cotizapp (2026-12-11). Funciones puras: sin
// I/O ni configuracion propia (la URL del logo y de la tienda llegan en
// MarcaCorreo desde el composition root).
//
// Criterios (los mismos que usan los correos HTML que se ven bien en Gmail,
// Outlook y Apple Mail):
// - layout con tablas (role="presentation"), estilos EN LINEA y ancho maximo
//   de 600 px; Outlook de escritorio no entiende max-width, asi que va dentro
//   de una tabla fija de 600 px en comentarios condicionales <!--[if mso]>;
// - sin JS ni CSS externo; el <style> del <head> solo agrega lo que no se
//   puede en linea (ajustes para celular) y nada depende de el;
// - preheader oculto: el texto que la bandeja muestra junto al asunto;
// - logo PNG en URL absoluta (los clientes de correo no muestran SVG de forma
//   confiable) con alt="Cotizapp" visible si las imagenes estan bloqueadas;
// - boton "a prueba de Outlook": celda con fondo (toda la celda es el boton)
//   y, para Outlook de escritorio, un v:roundrect VML;
// - esquema de color solo claro (color-scheme: light only): Apple Mail y
//   Outlook respetan los colores; Gmail, que invierte por su cuenta, deja el
//   encabezado petroleo y el logo para fondo oscuro legibles igual;
// - siempre con version de texto plano.

export const COLORES_CORREO = {
  petroleo: "#0B3C5D",
  turquesa: "#13807B",
  aqua: "#9BE7DB",
  arena: "#F2E3C6",
  arenaClara: "#FBF4E6",
  fondo: "#EAF4F3",
  superficie: "#F4FAF9",
  borde: "#C3E1DE",
  texto: "#0E2433",
  textoSuave: "#3E5A66",
  textoTenue: "#5B7F8A",
  blanco: "#FFFFFF"
} as const;

const C = COLORES_CORREO;

export const FUENTE_CORREO = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Helvetica,Arial,sans-serif";
export const FUENTE_MONO_CORREO = "ui-monospace,SFMono-Regular,Menlo,Consolas,'Courier New',monospace";
export const LEMA_COTIZAPP = "Un producto. Todos los distribuidores. Un solo carro.";

/** Lo que el diseno necesita saber del despliegue. */
export interface MarcaCorreo {
  /** URL de la tienda (ECOMMERCE_URL), sin barra final. */
  urlTienda: string;
  /** PNG del logo horizontal para fondo oscuro, en URL absoluta; null = logo de texto. */
  urlLogo: string | null;
}

/** Ancho del logo en el encabezado (el PNG se sirve al doble, para pantallas retina). */
export const ANCHO_LOGO_CORREO = 180;
const ALTO_LOGO_CORREO = 46; // 1200 x 308 escalado a 180 px

export function escaparHtml(valor: string): string {
  return valor
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ---------------------------------------------------------------------------
// Estilos en linea del cuerpo editable

/**
 * Estilo en linea de las etiquetas simples que el admin escribe en el cuerpo
 * (h1, h2, h3, p, ul, ol, li, blockquote, hr, a). Solo a las que no traen
 * `style`: los bloques del sistema siempre traen el suyo y quedan igual.
 */
const ESTILOS_ETIQUETA: Record<string, string> = {
  h1: `margin:0 0 16px;font-family:${FUENTE_CORREO};font-size:26px;line-height:1.25;font-weight:800;color:${C.petroleo};`,
  h2: `margin:24px 0 12px;font-family:${FUENTE_CORREO};font-size:19px;line-height:1.3;font-weight:700;color:${C.petroleo};`,
  h3: `margin:20px 0 8px;font-family:${FUENTE_CORREO};font-size:16px;line-height:1.35;font-weight:700;color:${C.petroleo};`,
  p: `margin:0 0 16px;font-family:${FUENTE_CORREO};font-size:16px;line-height:1.6;color:${C.texto};`,
  ul: `margin:0 0 16px;padding-left:22px;font-family:${FUENTE_CORREO};font-size:16px;line-height:1.6;color:${C.texto};`,
  ol: `margin:0 0 16px;padding-left:22px;font-family:${FUENTE_CORREO};font-size:16px;line-height:1.6;color:${C.texto};`,
  li: "margin:0 0 6px;",
  blockquote: `margin:0 0 16px;padding:12px 16px;background-color:${C.arenaClara};border-left:4px solid ${C.arena};font-family:${FUENTE_CORREO};font-size:15px;line-height:1.55;color:${C.texto};`,
  hr: `border:0;border-top:1px solid ${C.borde};margin:24px 0;`,
  a: `color:${C.turquesa};font-weight:700;text-decoration:underline;`
};

const CLASE_ETIQUETA: Record<string, string> = { h1: "cz-h1" };

/** Agrega estilos en linea a las etiquetas simples sin `style` del cuerpo editable. */
export function estilizarCuerpo(html: string): string {
  return html.replace(/<(h1|h2|h3|p|ul|ol|li|blockquote|hr|a)(\s[^>]*)?>/gi, (completo, etiqueta: string, attrs: string | undefined) => {
    const nombre = etiqueta.toLowerCase();
    const a = attrs ?? "";
    if (/\sstyle\s*=/i.test(a)) return completo;
    const cierre = a.trimEnd().endsWith("/") ? " /" : "";
    const resto = cierre ? a.trimEnd().slice(0, -1) : a;
    const clase = CLASE_ETIQUETA[nombre] && !/\sclass\s*=/i.test(resto) ? ` class="${CLASE_ETIQUETA[nombre]}"` : "";
    return `<${etiqueta}${resto}${clase} style="${ESTILOS_ETIQUETA[nombre]}"${cierre}>`;
  });
}

// ---------------------------------------------------------------------------
// Piezas reutilizables de los bloques

/** Boton principal turquesa "a prueba de Outlook". url vacia = bloque vacio. */
export function botonCorreo(texto: string, url: string | null | undefined, opciones: { enlaceAlternativo?: boolean } = {}): BloqueCorreo {
  const u = (url ?? "").trim();
  if (!u) return { html: "", texto: "" };
  const href = escaparHtml(u);
  const t = escaparHtml(texto);
  const anchoVml = Math.max(220, texto.length * 10 + 64);
  const boton =
    `<table role="presentation" class="cz-boton" cellspacing="0" cellpadding="0" border="0" style="margin:8px 0 24px;border-collapse:separate;">` +
    `<tr><td align="center" bgcolor="${C.turquesa}" style="border-radius:10px;background-color:${C.turquesa};">` +
    `<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${href}" ` +
    `style="height:50px;v-text-anchor:middle;width:${anchoVml}px;" arcsize="20%" stroke="f" fillcolor="${C.turquesa}"><w:anchorlock/>` +
    `<center style="color:#FFFFFF;font-family:Arial,sans-serif;font-size:16px;font-weight:bold;">${t}</center></v:roundrect><![endif]-->` +
    `<!--[if !mso]><!--><a href="${href}" target="_blank" rel="noopener" style="display:inline-block;padding:15px 30px;font-family:${FUENTE_CORREO};` +
    `font-size:16px;font-weight:700;line-height:20px;color:#FFFFFF;text-decoration:none;border-radius:10px;background-color:${C.turquesa};` +
    `mso-padding-alt:0;">${t}</a><!--<![endif]-->` +
    `</td></tr></table>`;
  const alternativo = opciones.enlaceAlternativo
    ? `<p style="margin:-12px 0 24px;font-family:${FUENTE_CORREO};font-size:13px;line-height:1.5;color:${C.textoSuave};">` +
      `Si el botón no funciona, copia este enlace en tu navegador:<br><a href="${href}" style="color:${C.turquesa};word-break:break-all;">${href}</a></p>`
    : "";
  return { html: boton + alternativo, texto: `${texto}: ${u}` };
}

export interface DatoDestacado {
  etiqueta: string;
  valor: string;
  /** Fondo arena: el dato que mas importa (total, lo que recibe). */
  destacado?: boolean;
}

/** Fila de datos clave (folio, total...) en tarjetas; en celular se apilan. */
export function datosDestacadosHtml(datos: DatoDestacado[]): string {
  const visibles = datos.filter((d) => d.valor.trim());
  if (!visibles.length) return "";
  const ancho = Math.floor(100 / visibles.length);
  const celdas = visibles
    .map((d, i) => {
      const fondo = d.destacado ? C.arena : C.superficie;
      const borde = d.destacado ? C.arena : C.borde;
      const separador = i < visibles.length - 1 ? `<td class="cz-apila" style="width:8px;font-size:0;line-height:0;">&nbsp;</td>` : "";
      return (
        `<td class="cz-apila cz-dato" width="${ancho}%" style="width:${ancho}%;padding:12px 14px;background-color:${fondo};border:1px solid ${borde};border-radius:12px;vertical-align:top;">` +
        `<p style="margin:0;font-family:${FUENTE_CORREO};font-size:11px;line-height:1.4;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${C.textoSuave};">${escaparHtml(d.etiqueta)}</p>` +
        `<p style="margin:4px 0 0;font-family:${FUENTE_CORREO};font-size:19px;line-height:1.3;font-weight:800;color:${C.petroleo};">${escaparHtml(d.valor)}</p>` +
        `</td>${separador}`
      );
    })
    .join("");
  return (
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:8px 0 20px;border-collapse:separate;">` +
    `<tr>${celdas}</tr></table>`
  );
}

/** Recuadro con borde izquierdo de color (entrega, aviso). `html` ya escapado. */
export function recuadroHtml(titulo: string, html: string, tono: "aqua" | "arena" = "aqua"): string {
  const borde = tono === "aqua" ? C.aqua : C.arena;
  const fondo = tono === "aqua" ? C.superficie : C.arenaClara;
  return (
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px;border-collapse:separate;">` +
    `<tr><td style="padding:14px 16px;background-color:${fondo};border-left:4px solid ${borde};border-radius:8px;">` +
    `<p style="margin:0 0 4px;font-family:${FUENTE_CORREO};font-size:11px;line-height:1.4;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${C.textoSuave};">${escaparHtml(titulo)}</p>` +
    html +
    `</td></tr></table>`
  );
}

// ---------------------------------------------------------------------------
// Marco completo

const ESTILOS_HEAD =
  "<style>" +
  ":root{color-scheme:light only;supported-color-schemes:light only}" +
  "body{margin:0;padding:0;width:100%!important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}" +
  "table{border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt}" +
  "img{border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic}" +
  `a{color:${C.turquesa}}` +
  "@media only screen and (max-width:620px){" +
  ".cz-fondo{padding:0!important}" +
  ".cz-tarjeta{border-radius:0!important;border-left:0!important;border-right:0!important}" +
  ".cz-px{padding-left:20px!important;padding-right:20px!important}" +
  ".cz-h1{font-size:23px!important}" +
  ".cz-apila{display:block!important;width:auto!important}" +
  ".cz-dato{margin-bottom:8px!important}" +
  ".cz-boton{width:100%!important}" +
  ".cz-boton a{display:block!important;text-align:center!important}" +
  ".cz-oculta-movil{display:none!important}" +
  "}" +
  "</style>";

// Relleno tras el preheader para que la bandeja no muestre el resto del cuerpo.
const RELLENO_PREHEADER = "&#847;&zwnj;&nbsp;".repeat(60);

function encabezadoHtml(marca: MarcaCorreo): string {
  const tienda = escaparHtml(marca.urlTienda);
  const logo = marca.urlLogo
    ? `<img src="${escaparHtml(marca.urlLogo)}" width="${ANCHO_LOGO_CORREO}" height="${ALTO_LOGO_CORREO}" alt="Cotizapp" ` +
      `style="display:block;width:${ANCHO_LOGO_CORREO}px;max-width:${ANCHO_LOGO_CORREO}px;height:auto;border:0;outline:none;` +
      `font-family:${FUENTE_CORREO};font-size:26px;line-height:${ALTO_LOGO_CORREO}px;font-weight:800;color:#FFFFFF;">`
    : `<span style="font-family:${FUENTE_CORREO};font-size:26px;line-height:${ALTO_LOGO_CORREO}px;font-weight:800;color:#FFFFFF;">` +
      `Cotiz<span style="color:${C.aqua};">app</span></span>`;
  return (
    `<tr><td class="cz-px" bgcolor="${C.petroleo}" style="background-color:${C.petroleo};padding:22px 32px;">` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>` +
    `<td style="vertical-align:middle;"><a href="${tienda}" target="_blank" rel="noopener" style="text-decoration:none;color:#FFFFFF;">${logo}</a></td>` +
    `<td class="cz-oculta-movil" align="right" style="vertical-align:middle;font-family:${FUENTE_CORREO};font-size:12px;line-height:1.4;` +
    `font-weight:600;letter-spacing:0.04em;color:${C.aqua};">Compras de alimentos<br>para tu negocio</td>` +
    `</tr></table></td></tr>` +
    // Franja con los colores de las lineas de velocidad del logo.
    `<tr><td style="font-size:0;line-height:0;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>` +
    `<td width="20%" height="4" bgcolor="${C.arena}" style="height:4px;background-color:${C.arena};font-size:0;line-height:0;">&nbsp;</td>` +
    `<td width="30%" height="4" bgcolor="${C.aqua}" style="height:4px;background-color:${C.aqua};font-size:0;line-height:0;">&nbsp;</td>` +
    `<td width="50%" height="4" bgcolor="${C.turquesa}" style="height:4px;background-color:${C.turquesa};font-size:0;line-height:0;">&nbsp;</td>` +
    `</tr></table></td></tr>`
  );
}

function dominio(url: string): string {
  return url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/[/?#].*$/, "");
}

function pieHtml(marca: MarcaCorreo, motivo: string): string {
  const tienda = escaparHtml(marca.urlTienda);
  return (
    `<tr><td class="cz-px" bgcolor="${C.superficie}" style="background-color:${C.superficie};padding:24px 32px 28px;border-top:1px solid ${C.borde};` +
    `font-family:${FUENTE_CORREO};font-size:13px;line-height:1.6;color:${C.textoSuave};">` +
    `<p style="margin:0;font-family:${FUENTE_CORREO};font-size:15px;line-height:1.4;font-weight:800;color:${C.petroleo};">Cotiz<span style="color:${C.turquesa};">app</span></p>` +
    `<p style="margin:2px 0 12px;font-family:${FUENTE_CORREO};font-size:13px;line-height:1.5;color:${C.textoSuave};">${escaparHtml(LEMA_COTIZAPP)}</p>` +
    `<p style="margin:0 0 14px;font-family:${FUENTE_CORREO};font-size:13px;line-height:1.5;">` +
    `<a href="${tienda}" target="_blank" rel="noopener" style="color:${C.turquesa};font-weight:700;text-decoration:none;">Ir a la tienda · ${escaparHtml(dominio(marca.urlTienda))}</a></p>` +
    `<p style="margin:0;font-family:${FUENTE_CORREO};font-size:12px;line-height:1.55;color:${C.textoTenue};">${escaparHtml(motivo)} Este es un mensaje automático de Cotizapp.</p>` +
    `</td></tr>`
  );
}

export interface MarcoCorreoCotizapp {
  /** Asunto ya renderizado (va en <title>). */
  asunto: string;
  /** Texto plano: se escapa. */
  preheader: string;
  /** Texto plano: se escapa. */
  motivo: string;
  /** Cuerpo HTML ya renderizado y estilizado. */
  cuerpoHtml: string;
  marca: MarcaCorreo;
}

/** Documento HTML completo del correo con el marco de Cotizapp. */
export function marcoCorreoHtml(m: MarcoCorreoCotizapp): string {
  const preheader = m.preheader.trim()
    ? `<div style="display:none;max-height:0;max-width:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${C.fondo};opacity:0;">` +
      `${escaparHtml(m.preheader.trim())}${RELLENO_PREHEADER}</div>`
    : "";
  return `<!DOCTYPE html>
<html lang="es" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${escaparHtml(m.asunto)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
${ESTILOS_HEAD}
</head>
<body style="margin:0;padding:0;background-color:${C.fondo};">
${preheader}
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${C.fondo}" style="background-color:${C.fondo};">
<tr><td class="cz-fondo" align="center" style="padding:32px 12px;">
<!--[if mso]><table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" align="center"><tr><td><![endif]-->
<table role="presentation" class="cz-tarjeta" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#FFFFFF" style="max-width:600px;background-color:#FFFFFF;border:1px solid ${C.borde};border-radius:16px;border-collapse:separate;overflow:hidden;">
${encabezadoHtml(m.marca)}
<tr><td class="cz-px" style="padding:32px 32px 12px;font-family:${FUENTE_CORREO};font-size:16px;line-height:1.6;color:${C.texto};">
${m.cuerpoHtml}
</td></tr>
${pieHtml(m.marca, m.motivo)}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;
}

/** Pie de la version de texto plano. */
export function pieTextoCorreo(marca: MarcaCorreo, motivo: string): string {
  return `\n\n--\nCotizapp · ${LEMA_COTIZAPP}\n${marca.urlTienda}\n${motivo} Este es un mensaje automático de Cotizapp.`;
}
