import { randomBytes } from "node:crypto";
import type { FastifyReply } from "fastify";
import type { ResultadoRetorno } from "@cotizapp/application";

// Paginas HTML minimas del pago desde la app mobile (KAN-148):
// - el formulario que reenvia token_ws a Webpay (GET /pagos/webpay/ir);
// - la pagina de vuelta a la app despues del retorno de la pasarela.
// Todo valor que entra al HTML pasa por escaparHtml; el unico script es
// inline con nonce, y la politica de contenido bloquea todo lo demas.

/** Escapa texto para usarlo en el cuerpo o en un atributo entre comillas. */
export function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Literal de JS seguro dentro de <script>: JSON sin "<" (no puede cerrar el script). */
const literalJs = (valor: string) => JSON.stringify(valor).replace(/</g, "\\u003c");

/** Enlace profundo a la pantalla de resultado del pago de la orden. Lo arma el backend, nunca el cliente. */
export function enlaceAppPago(ordenId: number | null): string {
  return Number.isInteger(ordenId) && (ordenId as number) > 0
    ? `cotizapp://app/comprador/pedidos/${ordenId}/pago`
    : "cotizapp://app/comprador/pedidos";
}

const ESTILO =
  "body{font-family:system-ui,sans-serif;margin:0;padding:48px 24px;text-align:center;color:#12343b;background:#f4fbfb}" +
  "h1{font-size:22px;margin:0 0 12px}p{margin:0 0 24px;line-height:1.4}" +
  "a.boton,button{display:inline-block;padding:14px 24px;border-radius:10px;border:0;background:#0f7c86;color:#fff;" +
  "font-size:16px;text-decoration:none;cursor:pointer}";

function documento(titulo: string, cuerpo: string, script: string, nonce: string): string {
  return (
    "<!DOCTYPE html>\n" +
    '<html lang="es"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="referrer" content="no-referrer">' +
    `<title>${escaparHtml(titulo)}</title><style>${ESTILO}</style></head>` +
    `<body>${cuerpo}<script nonce="${nonce}">${script}</script></body></html>\n`
  );
}

function enviarHtml(reply: FastifyReply, status: number, html: string, nonce: string) {
  return reply
    .status(status)
    .header("Content-Type", "text/html; charset=utf-8")
    .header("Cache-Control", "no-store")
    .header("X-Content-Type-Options", "nosniff")
    .header("Referrer-Policy", "no-referrer")
    .header(
      "Content-Security-Policy",
      `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'`
    )
    .send(html);
}

const nuevoNonce = () => randomBytes(16).toString("base64");

/**
 * Formulario auto-enviado: POST de token_ws a `accion` (la URL de Webpay, o el
 * retorno con la pasarela simulada). Sin JavaScript queda el boton.
 */
export function responderFormularioPago(reply: FastifyReply, accion: string, token: string) {
  const nonce = nuevoNonce();
  const cuerpo =
    `<form id="pago" method="POST" action="${escaparHtml(accion)}">` +
    `<input type="hidden" name="token_ws" value="${escaparHtml(token)}">` +
    "<h1>Te llevamos a Webpay…</h1><p>Si no pasa nada en unos segundos, toca el botón.</p>" +
    '<button type="submit">Ir a pagar</button></form>';
  return enviarHtml(reply, 200, documento("Ir a pagar · Cotizapp", cuerpo, 'document.getElementById("pago").submit();', nonce), nonce);
}

/** Pagina de error del formulario (token invalido, pago ya procesado...), con vuelta a la app. */
export function responderErrorFormularioPago(reply: FastifyReply, status: number, mensaje: string) {
  const nonce = nuevoNonce();
  const enlace = enlaceAppPago(null);
  const cuerpo =
    "<h1>No pudimos abrir el pago</h1>" +
    `<p>${escaparHtml(mensaje)}. Vuelve a Cotizapp e inténtalo de nuevo.</p>` +
    `<a class="boton" href="${escaparHtml(enlace)}">Volver a Cotizapp</a>`;
  return enviarHtml(reply, status, documento("Pago · Cotizapp", cuerpo, "", nonce), nonce);
}

const TEXTOS: Record<ResultadoRetorno, { titulo: string; detalle: string }> = {
  aprobado: { titulo: "Pago aprobado", detalle: "Tu pago fue aprobado. Vuelve a Cotizapp para ver tu pedido." },
  rechazado: { titulo: "El pago no se completó", detalle: "La pasarela rechazó el pago. Puedes reintentarlo desde Cotizapp." },
  anulado: { titulo: "Pago anulado", detalle: "Anulaste el pago. Tu pedido sigue pendiente de pago en Cotizapp." },
  error: { titulo: "No pudimos confirmar el pago", detalle: "Vuelve a Cotizapp para revisar el estado de tu pedido." }
};

/**
 * Vuelta a la app despues del retorno de la pasarela: dice el resultado, trae
 * el boton "Volver a Cotizapp" al enlace profundo de la orden e intenta
 * abrirlo solo. El enlace lo arma enlaceAppPago con el id de la orden.
 */
export function responderVueltaApp(reply: FastifyReply, ordenId: number | null, resultado: ResultadoRetorno) {
  const nonce = nuevoNonce();
  const enlace = enlaceAppPago(ordenId);
  const t = TEXTOS[resultado] ?? TEXTOS.error;
  const cuerpo =
    `<h1>${escaparHtml(t.titulo)}</h1><p>${escaparHtml(t.detalle)}</p>` +
    `<a class="boton" id="volver" href="${escaparHtml(enlace)}">Volver a Cotizapp</a>`;
  return enviarHtml(reply, 200, documento(`${t.titulo} · Cotizapp`, cuerpo, `window.location.href = ${literalJs(enlace)};`, nonce), nonce);
}
