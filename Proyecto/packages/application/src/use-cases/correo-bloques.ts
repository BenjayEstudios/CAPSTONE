import type { BloqueCorreo } from "@cotizapp/domain";
import {
  botonCorreo,
  COLORES_CORREO as C,
  datosDestacadosHtml,
  escaparHtml,
  FUENTE_CORREO,
  FUENTE_MONO_CORREO,
  recuadroHtml
} from "./correo-diseno.js";

// Bloques de los correos que arma el sistema con los datos del evento (las
// variables con `bloque: true` del catalogo): detalle de la compra, detalle
// de la orden del proveedor, datos de acceso y botones. Cada bloque trae su
// HTML (estilos en linea, valores escapados) y su version de texto plano.
// Tambien estan aca los datos de ejemplo de la vista previa del admin, para
// que la vista previa y el envio real usen el mismo codigo.

export const clp = (n: number) => `$${Math.round(n).toLocaleString("es-CL")}`;

const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString("es-CL")} ${n === 1 ? uno : varios}`;
const cajas = (n: number) => plural(n, "caja", "cajas");

export interface LineaCorreo {
  producto: string;
  formato: string | null;
  cajas: number;
  /** Precio de una caja. */
  precioCaja: number;
  total: number;
}

export interface EnvioCorreo {
  proveedor: string;
  modalidad: "despacho" | "retiro";
  /** "Despacho a <direccion>" o "Retiro en <punto>". */
  entrega: string;
  plazoHoras: number | null;
  lineas: LineaCorreo[];
  /** Suma de las lineas. */
  subtotal: number;
  /** Costo de despacho (null o 0 = sin costo). */
  despacho: number | null;
}

export interface DetalleCompraCorreo {
  folio: string;
  total: number;
  envios: EnvioCorreo[];
}

export interface DetalleVentaCorreo {
  folio: string;
  comprador: string;
  envio: EnvioCorreo;
  /** Porcentaje de comision ("5.00"); null = sin comision. */
  comisionPct: string | null;
  comision: number;
  /** Lo que recibe el proveedor: subtotal + despacho - comision. */
  neto: number;
}

const totalCajas = (lineas: LineaCorreo[]) => lineas.reduce((s, l) => s + l.cajas, 0);
const plazo = (horas: number | null) => (horas ? `Plazo: ${plural(horas, "hora", "horas")}` : "");

// ---------------------------------------------------------------------------
// Piezas

const p = (estilo: string, contenido: string) => `<p style="margin:0;font-family:${FUENTE_CORREO};${estilo}">${contenido}</p>`;

function filaLineaHtml(l: LineaCorreo, primera: boolean): string {
  const borde = primera ? "" : `border-top:1px solid ${C.borde};`;
  const detalle = [l.formato, `${cajas(l.cajas)} × ${clp(l.precioCaja)}`].filter(Boolean).join(" · ");
  return (
    `<tr>` +
    `<td style="padding:10px 0;${borde}vertical-align:top;">` +
    p(`font-size:15px;line-height:1.4;font-weight:700;color:${C.texto};`, escaparHtml(l.producto)) +
    p(`margin-top:2px;font-size:13px;line-height:1.4;color:${C.textoSuave};`, escaparHtml(detalle)) +
    `</td>` +
    `<td align="right" style="padding:10px 0 10px 12px;${borde}vertical-align:top;white-space:nowrap;">` +
    p(`font-size:15px;line-height:1.4;font-weight:700;color:${C.texto};`, escaparHtml(clp(l.total))) +
    `</td></tr>`
  );
}

function filaMontoHtml(etiqueta: string, valor: string, opciones: { fuerte?: boolean; borde?: boolean } = {}): string {
  const borde = opciones.borde ? `border-top:1px solid ${C.borde};` : "";
  const tam = opciones.fuerte ? "font-size:17px;font-weight:800;" : "font-size:14px;";
  const color = opciones.fuerte ? C.petroleo : C.textoSuave;
  return (
    `<tr>` +
    `<td style="padding:6px 0;${borde}">${p(`${tam}line-height:1.4;color:${color};`, escaparHtml(etiqueta))}</td>` +
    `<td align="right" style="padding:6px 0 6px 12px;${borde}white-space:nowrap;">${p(`${tam}line-height:1.4;color:${color};`, escaparHtml(valor))}</td>` +
    `</tr>`
  );
}

const tabla = (filas: string, estilo = "") =>
  `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;${estilo}">${filas}</table>`;

const despachoTexto = (e: EnvioCorreo) =>
  e.modalidad === "retiro" ? "Retiro: sin costo" : e.despacho ? `Despacho: ${clp(e.despacho)}` : "Despacho: sin costo";

/** Tarjeta de un envio: proveedor, entrega, lineas y montos. */
function tarjetaEnvioHtml(e: EnvioCorreo): string {
  const lineas = e.lineas.map((l, i) => filaLineaHtml(l, i === 0)).join("");
  const montos =
    filaMontoHtml(`Productos (${cajas(totalCajas(e.lineas))})`, clp(e.subtotal), { borde: true }) +
    filaMontoHtml(e.modalidad === "retiro" ? "Retiro" : "Despacho", e.modalidad === "retiro" || !e.despacho ? "Sin costo" : clp(e.despacho));
  return (
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 16px;border:1px solid ${C.borde};border-radius:12px;border-collapse:separate;">` +
    `<tr><td style="padding:14px 16px;background-color:${C.superficie};border-bottom:1px solid ${C.borde};border-radius:12px 12px 0 0;">` +
    p(`font-size:16px;line-height:1.35;font-weight:800;color:${C.petroleo};`, escaparHtml(e.proveedor)) +
    p(`margin-top:3px;font-size:13px;line-height:1.45;color:${C.textoSuave};`, escaparHtml(e.entrega)) +
    (e.plazoHoras ? p(`margin-top:2px;font-size:13px;line-height:1.45;color:${C.textoSuave};`, escaparHtml(plazo(e.plazoHoras))) : "") +
    `</td></tr>` +
    `<tr><td style="padding:4px 16px 10px;">${tabla(lineas)}${tabla(montos)}</td></tr>` +
    `</table>`
  );
}

function lineasTexto(lineas: LineaCorreo[]): string {
  return lineas
    .map((l) => `- ${l.producto}${l.formato ? ` (${l.formato})` : ""}: ${cajas(l.cajas)} × ${clp(l.precioCaja)} = ${clp(l.total)}`)
    .join("\n");
}

// ---------------------------------------------------------------------------
// Bloques por correo

/** Confirmacion de compra: folio, total y lo comprado a cada distribuidor. */
export function bloqueDetalleCompra(d: DetalleCompraCorreo): BloqueCorreo {
  const distribuidores = d.envios.length;
  const datos = datosDestacadosHtml([
    { etiqueta: "Folio", valor: d.folio },
    { etiqueta: "Distribuidores", valor: distribuidores ? String(distribuidores) : "" },
    { etiqueta: "Total pagado", valor: clp(d.total), destacado: true }
  ]);
  const html =
    datos +
    (distribuidores
      ? p(
          `margin:4px 0 10px;font-size:11px;line-height:1.4;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${C.textoSuave};`,
          "Tu compra por distribuidor"
        ) +
        d.envios.map(tarjetaEnvioHtml).join("") +
        tabla(filaMontoHtml("Total pagado", clp(d.total), { fuerte: true }), "margin:0 0 24px;")
      : "");
  const texto = [
    `Folio: ${d.folio}\nTotal pagado: ${clp(d.total)}`,
    ...d.envios.map(
      (e) =>
        `${e.proveedor}\n${[e.entrega, plazo(e.plazoHoras)].filter(Boolean).join(" · ")}\n${lineasTexto(e.lineas)}\n` +
        `Productos: ${clp(e.subtotal)} · ${despachoTexto(e)}`
    )
  ].join("\n\n");
  return { html, texto };
}

/** Aviso de venta al proveedor: que preparar, entrega y cuanto recibe. */
export function bloqueDetalleVenta(d: DetalleVentaCorreo): BloqueCorreo {
  const e = d.envio;
  const datos = datosDestacadosHtml([
    { etiqueta: "Folio", valor: d.folio },
    { etiqueta: "A preparar", valor: cajas(totalCajas(e.lineas)) },
    { etiqueta: "Recibes", valor: clp(d.neto), destacado: true }
  ]);
  const titulo = (t: string) =>
    p(`margin:4px 0 6px;font-size:11px;line-height:1.4;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${C.textoSuave};`, t);
  const lineas = tabla(e.lineas.map((l, i) => filaLineaHtml(l, i === 0)).join(""), "margin:0 0 16px;");
  const entrega = recuadroHtml(
    "Entrega",
    p(`font-size:15px;line-height:1.5;font-weight:700;color:${C.texto};`, escaparHtml(e.entrega)) +
      p(
        `margin-top:3px;font-size:13px;line-height:1.5;color:${C.textoSuave};`,
        escaparHtml([`Cliente: ${d.comprador}`, plazo(e.plazoHoras)].filter(Boolean).join(" · "))
      )
  );
  const comision = d.comisionPct && Number(d.comisionPct) > 0 ? `Comisión Cotizapp (${Number(d.comisionPct).toLocaleString("es-CL")} %)` : "Comisión Cotizapp";
  const desglose = tabla(
    filaMontoHtml(`Productos (${cajas(totalCajas(e.lineas))})`, clp(e.subtotal)) +
      filaMontoHtml(e.modalidad === "retiro" ? "Retiro" : "Despacho", e.modalidad === "retiro" || !e.despacho ? "Sin costo" : clp(e.despacho)) +
      filaMontoHtml(comision, d.comision ? `− ${clp(d.comision)}` : clp(0)) +
      filaMontoHtml("Recibes", clp(d.neto), { fuerte: true, borde: true }),
    "margin:0 0 24px;"
  );
  const html = datos + titulo("Qué preparar") + lineas + entrega + titulo("Cuánto recibes") + desglose;
  const texto =
    `Folio: ${d.folio}\nCliente: ${d.comprador}\n\nQué preparar (${cajas(totalCajas(e.lineas))}):\n${lineasTexto(e.lineas)}\n\n` +
    `Entrega: ${[e.entrega, plazo(e.plazoHoras)].filter(Boolean).join(" · ")}\n\n` +
    `Productos: ${clp(e.subtotal)}\n${despachoTexto(e)}\n${comision}: ${d.comision ? `-${clp(d.comision)}` : clp(0)}\nRecibes: ${clp(d.neto)}`;
  return { html, texto };
}

/** Invitacion: usuario y clave temporal destacados (la clave solo va en el cuerpo, nunca en el preheader). */
export function bloqueDatosAcceso(d: { email: string; claveTemporal: string }): BloqueCorreo {
  const fila = (etiqueta: string, valor: string, mono: boolean, primera: boolean) =>
    `<tr><td style="padding:12px 16px;${primera ? "" : `border-top:1px solid ${C.arena};`}">` +
    p(`font-size:11px;line-height:1.4;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${C.textoSuave};`, etiqueta) +
    `<p style="margin:4px 0 0;font-family:${mono ? FUENTE_MONO_CORREO : FUENTE_CORREO};font-size:${mono ? "20px" : "16px"};line-height:1.4;` +
    `font-weight:700;color:${C.petroleo};${mono ? "letter-spacing:0.06em;" : ""}word-break:break-all;">${escaparHtml(valor)}</p></td></tr>`;
  const html =
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:4px 0 20px;background-color:${C.arenaClara};` +
    `border:1px solid ${C.arena};border-radius:12px;border-collapse:separate;">` +
    fila("Usuario", d.email, false, true) +
    fila("Clave temporal", d.claveTemporal, true, false) +
    `</table>`;
  return { html, texto: `Usuario: ${d.email}\nClave temporal: ${d.claveTemporal}` };
}

// ---------------------------------------------------------------------------
// Avisos al comprador por envio (2026-12-12)

/** Estado del envio en el correo (los de orden_envio). */
export type EstadoEnvioCorreo = "por_despachar" | "en_preparacion" | "listo_retiro" | "despachado" | "entregado" | "cancelado";

/** Texto del estado para el comprador ("en preparación", "despachado"...). */
export const TEXTO_ESTADO_ENVIO_CORREO: Record<EstadoEnvioCorreo, string> = {
  por_despachar: "por preparar",
  en_preparacion: "en preparación",
  listo_retiro: "listo para retiro",
  despachado: "despachado",
  entregado: "entregado",
  cancelado: "cancelado"
};

/** Que significa el estado para el comprador. */
export function mensajeEstadoEnvio(estado: EstadoEnvioCorreo, modalidad: "despacho" | "retiro"): string {
  switch (estado) {
    case "por_despachar":
      return "El distribuidor recibió tu pedido y pronto empezará a prepararlo.";
    case "en_preparacion":
      return "El distribuidor ya está preparando tus productos.";
    case "despachado":
      return "Tus productos van en camino a la dirección de entrega.";
    case "listo_retiro":
      return "Tus productos están listos: puedes retirarlos en el punto del distribuidor.";
    case "entregado":
      return modalidad === "retiro"
        ? "Retiraste tus productos. Cuéntanos cómo te fue: califica al distribuidor desde Mis pedidos."
        : "Tus productos fueron entregados. Cuéntanos cómo te fue: califica al distribuidor desde Mis pedidos.";
    case "cancelado":
      return "El distribuidor canceló su parte del pedido.";
  }
}

export interface EstadoEnvioDetalleCorreo {
  estado: EstadoEnvioCorreo;
  envio: EnvioCorreo;
  /** Codigo del courier si el envio salio por courier (KAN-215). */
  codigoSeguimiento?: string | null;
}

/** Pasos del avance segun la modalidad: el actual y los anteriores quedan marcados. */
function pasosEnvio(estado: EstadoEnvioCorreo, modalidad: "despacho" | "retiro") {
  const salida = modalidad === "retiro" ? "listo_retiro" : "despachado";
  const pasos: Array<{ estado: EstadoEnvioCorreo; texto: string }> = [
    { estado: "en_preparacion", texto: "En preparación" },
    { estado: salida, texto: modalidad === "retiro" ? "Listo para retiro" : "Despachado" },
    { estado: "entregado", texto: "Entregado" }
  ];
  const orden: EstadoEnvioCorreo[] = ["por_despachar", "en_preparacion", salida, "entregado"];
  const actual = orden.indexOf(estado);
  return pasos.map((paso) => ({ ...paso, hecho: actual >= orden.indexOf(paso.estado), actual: paso.estado === estado }));
}

/** Cambio de estado: avance del envio, entrega y productos del distribuidor. */
export function bloqueEstadoEnvio(d: EstadoEnvioDetalleCorreo): BloqueCorreo {
  const e = d.envio;
  const pasos = d.estado === "cancelado" ? [] : pasosEnvio(d.estado, e.modalidad);
  const celdas = pasos
    .map((paso, i) => {
      const fondo = paso.actual ? C.turquesa : paso.hecho ? C.superficie : C.blanco;
      const color = paso.actual ? C.blanco : paso.hecho ? C.petroleo : C.textoTenue;
      const borde = paso.actual ? C.turquesa : C.borde;
      const marca = paso.hecho ? "✓ " : "";
      const separador = i < pasos.length - 1 ? `<td class="cz-apila" style="width:6px;font-size:0;line-height:0;">&nbsp;</td>` : "";
      return (
        `<td class="cz-apila" align="center" style="padding:10px 8px;background-color:${fondo};border:1px solid ${borde};border-radius:10px;vertical-align:middle;">` +
        p(`font-size:13px;line-height:1.3;font-weight:700;color:${color};`, escaparHtml(marca + paso.texto)) +
        `</td>` +
        separador
      );
    })
    .join("");
  const avance = celdas
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:4px 0 16px;border-collapse:separate;"><tr>${celdas}</tr></table>`
    : "";
  const seguimiento = d.codigoSeguimiento
    ? recuadroHtml("Seguimiento", p(`font-size:15px;line-height:1.5;font-weight:700;color:${C.texto};`, escaparHtml(`Código del courier: ${d.codigoSeguimiento}`)))
    : "";
  const html = avance + seguimiento + tarjetaEnvioHtml(e);
  const textoPasos = pasos.length ? pasos.map((paso) => `${paso.hecho ? "[x]" : "[ ]"} ${paso.texto}`).join("  ") : "";
  const texto = [
    textoPasos,
    d.codigoSeguimiento ? `Código del courier: ${d.codigoSeguimiento}` : "",
    `${e.proveedor}\n${[e.entrega, plazo(e.plazoHoras)].filter(Boolean).join(" · ")}\n${lineasTexto(e.lineas)}`
  ]
    .filter(Boolean)
    .join("\n\n");
  return { html, texto };
}

export interface AnulacionCorreo {
  proveedor: string;
  lineas: LineaCorreo[];
  /** Costo de despacho devuelto (cuando se anula todo lo del distribuidor); 0 o null = no. */
  despachoDevuelto: number | null;
  /** Total que se devuelve: lineas + despacho devuelto. */
  total: number;
}

/** Anulacion: productos anulados, despacho devuelto y total a devolver. */
export function bloqueDetalleAnulacion(d: AnulacionCorreo): BloqueCorreo {
  const lineas = tabla(d.lineas.map((l, i) => filaLineaHtml(l, i === 0)).join(""), "margin:0 0 8px;");
  const montos = tabla(
    (d.despachoDevuelto ? filaMontoHtml("Despacho devuelto", clp(d.despachoDevuelto), { borde: true }) : "") +
      filaMontoHtml("Total a devolver", clp(d.total), { fuerte: true, borde: !d.despachoDevuelto }),
    "margin:0 0 20px;"
  );
  const html =
    p(
      `margin:4px 0 6px;font-size:11px;line-height:1.4;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${C.textoSuave};`,
      escaparHtml(`Productos anulados por ${d.proveedor}`)
    ) +
    lineas +
    montos;
  const texto =
    `Productos anulados por ${d.proveedor}:\n${lineasTexto(d.lineas)}` +
    (d.despachoDevuelto ? `\nDespacho devuelto: ${clp(d.despachoDevuelto)}` : "") +
    `\nTotal a devolver: ${clp(d.total)}`;
  return { html, texto };
}

export const bloqueBotonPedido = (url: string | null | undefined) => botonCorreo("Ver mi pedido", url);
export const bloqueBotonOrden = (url: string | null | undefined) => botonCorreo("Ver la orden en mi panel", url);
export const bloqueBotonRecuperacion = (url: string | null | undefined) => botonCorreo("Crear contraseña nueva", url, { enlaceAlternativo: true });
export const bloqueBotonPanel = (url: string | null | undefined) => botonCorreo("Ingresar al panel", url);
export const bloqueBotonDocumentos = (url: string | null | undefined) => botonCorreo("Ver mis documentos", url);
export const bloqueBotonLiquidaciones = (url: string | null | undefined) => botonCorreo("Ver liquidaciones", url);

/**
 * Revision de un documento del proveedor (2026-12-12): si se rechazo, el
 * motivo y que hacer; si se aprobo, la confirmacion.
 */
export function bloqueDetalleRevision(d: { aprobado: boolean; motivo: string | null }): BloqueCorreo {
  if (d.aprobado) {
    const texto = "Documento aprobado. No tienes que hacer nada más con él.";
    return { html: recuadroHtml("Documento aprobado", p(`font-size:15px;line-height:1.6;color:${C.texto};`, escaparHtml(texto))), texto };
  }
  const motivo = d.motivo?.trim() || "Sin motivo indicado";
  const accion = "Sube una versión corregida desde tu panel: queda otra vez en revisión.";
  return {
    html: recuadroHtml(
      "Motivo del rechazo",
      p(`font-size:15px;line-height:1.6;font-weight:700;color:${C.petroleo};`, escaparHtml(motivo)) +
        p(`margin-top:8px;font-size:14px;line-height:1.6;color:${C.textoSuave};`, escaparHtml(accion)),
      "arena"
    ),
    texto: `Motivo del rechazo: ${motivo}\n${accion}`
  };
}

/**
 * Resolucion de una solicitud de deposito anticipado (2026-12-12): si se
 * aprobo, cuando llega la plata; si se rechazo, el motivo y que pasa con las
 * entregas.
 */
export function bloqueResolucionAnticipo(d: { aprobado: boolean; motivo: string | null; neto: number }): BloqueCorreo {
  if (d.aprobado) {
    const texto = `Cotizapp depositará ${clp(d.neto)} en tu cuenta en los próximos días hábiles. Lo verás como «Por pagar» en tu pestaña Liquidaciones hasta que se pague.`;
    return { html: recuadroHtml("Solicitud aprobada", p(`font-size:15px;line-height:1.6;color:${C.texto};`, escaparHtml(texto))), texto };
  }
  const motivo = d.motivo?.trim() || "Sin motivo indicado";
  const accion = "Tus entregas vuelven a la liquidación semanal del martes, sin comisión de anticipo. Puedes pedir un anticipo nuevo cuando quieras.";
  return {
    html: recuadroHtml(
      "Motivo del rechazo",
      p(`font-size:15px;line-height:1.6;font-weight:700;color:${C.petroleo};`, escaparHtml(motivo)) +
        p(`margin-top:8px;font-size:14px;line-height:1.6;color:${C.textoSuave};`, escaparHtml(accion)),
      "arena"
    ),
    texto: `Motivo del rechazo: ${motivo}\n${accion}`
  };
}

// ---------------------------------------------------------------------------
// Datos de ejemplo (vista previa y correo de prueba del admin). Cuadran con
// los ejemplos de las variables de texto del catalogo: folio CM-10042, total
// $84.990, el proveedor recibe $68.893 (comisión de 8 %).

const ENVIO_LOS_ANDES: EnvioCorreo = {
  proveedor: "Distribuidora Los Andes",
  modalidad: "despacho",
  entrega: "Despacho a Av. Providencia 1234, of. 5, Providencia, Región Metropolitana",
  plazoHoras: 48,
  lineas: [
    { producto: "Aceite vegetal maravilla", formato: "Bidón 5 L", cajas: 3, precioCaja: 18990, total: 56970 },
    { producto: "Arroz grado 1", formato: "Bolsa 1 kg", cajas: 1, precioCaja: 12490, total: 12490 }
  ],
  subtotal: 69460,
  despacho: 4990
};

const ENVIO_LACTEOS: EnvioCorreo = {
  proveedor: "Lácteos del Sur",
  modalidad: "retiro",
  entrega: "Retiro en Bodega Centro (San Diego 850, Santiago), lunes a viernes de 9:00 a 18:00",
  plazoHoras: 24,
  lineas: [{ producto: "Leche entera", formato: "Caja 1 L", cajas: 1, precioCaja: 10540, total: 10540 }],
  subtotal: 10540,
  despacho: null
};

export function bloquesDeEjemplo(clave: string): Record<string, BloqueCorreo> {
  switch (clave) {
    case "confirmacion_compra":
      return {
        detalle_compra: bloqueDetalleCompra({ folio: "CM-10042", total: 84990, envios: [ENVIO_LOS_ANDES, ENVIO_LACTEOS] }),
        boton_pedido: bloqueBotonPedido("https://cotizapp.duckdns.org/pedidos/42")
      };
    case "nueva_orden_proveedor":
      return {
        detalle_orden: bloqueDetalleVenta({
          folio: "CM-10042",
          comprador: "Restaurante El Fogón",
          envio: ENVIO_LOS_ANDES,
          comisionPct: "8.00",
          comision: 5557,
          neto: 68893
        }),
        boton_orden: bloqueBotonOrden("https://cotizapp.duckdns.org/proveedor/ventas")
      };
    case "recuperacion_clave":
      return { boton_recuperacion: bloqueBotonRecuperacion("https://cotizapp.duckdns.org/restablecer-clave?token=ejemplo") };
    case "estado_pedido":
      return {
        estado_envio: bloqueEstadoEnvio({ estado: "despachado", envio: ENVIO_LOS_ANDES, codigoSeguimiento: null }),
        boton_pedido: bloqueBotonPedido("https://cotizapp.duckdns.org/pedidos/42")
      };
    case "productos_anulados":
      return {
        detalle_anulacion: bloqueDetalleAnulacion({
          proveedor: "Distribuidora Los Andes",
          lineas: [ENVIO_LOS_ANDES.lineas[1]!],
          despachoDevuelto: null,
          total: 12490
        }),
        boton_pedido: bloqueBotonPedido("https://cotizapp.duckdns.org/pedidos/42")
      };
    case "invitacion_usuario":
      return {
        datos_acceso: bloqueDatosAcceso({ email: "pedro.soto@cotizapp.test", claveTemporal: "Ejemplo.Clave-123" }),
        boton_panel: bloqueBotonPanel("https://admin.cotizapp.duckdns.org")
      };
    case "revision_documento_proveedor":
      return {
        detalle_revision: bloqueDetalleRevision({ aprobado: false, motivo: "El documento no se lee completo" }),
        boton_documentos: bloqueBotonDocumentos("https://cotizapp.duckdns.org/proveedor/documentos")
      };
    case "nomina_liquidaciones":
    case "solicitud_anticipo_admin":
      return { boton_liquidaciones: bloqueBotonLiquidaciones("https://admin.cotizapp.duckdns.org/liquidaciones") };
    case "anticipo_resuelto":
      return {
        detalle_resolucion: bloqueResolucionAnticipo({ aprobado: false, motivo: "Hay un reclamo abierto por la orden CM-10009", neto: 128254 }),
        boton_liquidaciones: bloqueBotonLiquidaciones("https://cotizapp.duckdns.org/proveedor/liquidaciones")
      };
    default:
      return {};
  }
}
