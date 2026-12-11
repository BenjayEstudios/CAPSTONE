#!/usr/bin/env node
// Genera los SVG y PNG del logo de Cotizapp (docs/diseno/logo/).
//
// La geometría se midió sobre la hoja original generada por IA
// (cotizapp-logo-hoja.png, 1536x1024, logo horizontal arriba a la derecha) y
// se expresa en píxeles de esa hoja; P() la traslada para que el isotipo parta
// en (0,0). El texto "Cotizapp" se pasa a trazados con Outfit SemiBold
// (fuente/Outfit-SemiBold.ttf, licencia OFL).
//
// Uso (las dependencias no son del monorepo; se instalan en una carpeta aparte):
//   mkdir /tmp/logo && cd /tmp/logo && npm init -y && npm i opentype.js @resvg/resvg-js png-to-ico
//   NODE_PATH=/tmp/logo/node_modules node docs/diseno/logo/fuente/generar-logo.cjs docs/diseno/logo
"use strict";
const fs = require("fs");
const path = require("path");
const opentype = require("opentype.js");
const { Resvg } = require("@resvg/resvg-js");
const pngToIco = require("png-to-ico").default;

const SALIDA = path.resolve(process.argv[2] || path.join(__dirname, ".."));
const FUENTE = path.join(__dirname, "Outfit-SemiBold.ttf");

// ---------------------------------------------------------------- paleta
const COL = {
  petroleo: "#0B3C5D",
  turquesaClaro: "#1FA6A0", // check, "app" y tercera línea, como en la hoja
  aqua: "#9BE7DB",
  arena: "#F6D29A", // arena más oscura que #F2E3C6 para que se lea sobre blanco
  blanco: "#FFFFFF",
};

// ------------------------------------------------------------- geometría
const OX = 563, OY = 132.5; // esquina superior izquierda del isotipo en la hoja
const ANCHO_ISO = 249, ALTO = 227; // caja del isotipo
const ANCHO_LOGO = 884; // isotipo + texto
const r2 = (n) => +n.toFixed(2);
const P = (x, y) => [r2(x - OX), r2(y - OY)];

const G = {
  // C: círculo exterior (cx, cy, ro) e interior desplazado (icx, icy, ri): la C es
  // más gruesa a la izquierda que abajo. Remates cortados en oblicuo desde el
  // ángulo angO (exterior) al angI (interior), con esquinas de radio rr.
  c: { cx: 725, cy: 227, ro: 94.5, icx: 729, icy: 229.5, ri: 58, angO: 38, angI: 55, rr: 9 },
  check: { ancho: 27, puntos: [[722, 226], [748.5, 252.5], [799.5, 201.5]] },
  ruedas: { r: 15.5, centros: [[691.5, 344], [754, 344]] },
  // Líneas de velocidad: píldoras de alto 22 recortadas a la derecha por un
  // círculo concéntrico a la C (radio 108), así quedan a 13,5 de su borde.
  lineas: {
    alto: 22,
    radioCorte: 108,
    items: [
      { y: 199, xIzq: 563, color: "arena" },
      { y: 237, xIzq: 571, color: "aqua" },
      { y: 274, xIzq: 594, color: "linea3" },
    ],
  },
};

// La C se dibuja encogida en rr y con un trazo de 2*rr del mismo color y unión
// redonda: el resultado es la C completa con las esquinas de los remates
// redondeadas con radio rr.
function trazadoC(g) {
  const rad = (d) => (d * Math.PI) / 180;
  const ext = (r, a) => [g.cx + r * Math.cos(rad(a)), g.cy + r * Math.sin(rad(a))];
  const int = (r, a) => [g.icx + r * Math.cos(rad(a)), g.icy + r * Math.sin(rad(a))];
  const ro = g.ro - g.rr, ri = g.ri + g.rr;
  function remate(signo) { // +1 remate inferior, -1 superior (y crece hacia abajo)
    const po = ext(g.ro, signo * g.angO), pi = int(g.ri, signo * g.angI);
    const largo = Math.hypot(pi[0] - po[0], pi[1] - po[1]);
    const ux = (pi[0] - po[0]) / largo, uy = (pi[1] - po[1]) / largo;
    let nx = -uy, ny = ux; // normal del corte, apuntando al cuerpo de la C
    const medio = [(po[0] + pi[0]) / 2, (po[1] + pi[1]) / 2];
    const cuerpo = ext(80, signo * (g.angO + 25));
    if ((cuerpo[0] - medio[0]) * nx + (cuerpo[1] - medio[1]) * ny < 0) { nx = -nx; ny = -ny; }
    const q = [po[0] + nx * g.rr, po[1] + ny * g.rr];
    const corte = (cx, cy, R, cerca) => {
      const fx = q[0] - cx, fy = q[1] - cy;
      const b = fx * ux + fy * uy, c = fx * fx + fy * fy - R * R, d = Math.sqrt(b * b - c);
      const a1 = [q[0] + ux * (-b - d), q[1] + uy * (-b - d)];
      const a2 = [q[0] + ux * (-b + d), q[1] + uy * (-b + d)];
      const dist = (p) => Math.hypot(p[0] - cerca[0], p[1] - cerca[1]);
      return dist(a1) < dist(a2) ? a1 : a2;
    };
    return [corte(g.cx, g.cy, ro, po), corte(g.icx, g.icy, ri, pi)];
  }
  const [extAbajo, intAbajo] = remate(1);
  const [extArriba, intArriba] = remate(-1);
  const p = (a) => P(...a).join(" ");
  return `M${p(extArriba)}A${ro} ${ro} 0 1 0 ${p(extAbajo)}L${p(intAbajo)}A${ri} ${ri} 0 1 1 ${p(intArriba)}Z`;
}

function trazadoLinea(it) {
  const { cx, cy } = G.c, R = G.lineas.radioCorte, h = G.lineas.alto / 2;
  const yArr = it.y - h, yAba = it.y + h;
  const xArr = cx - Math.sqrt(R * R - (yArr - cy) ** 2);
  const xAba = cx - Math.sqrt(R * R - (yAba - cy) ** 2);
  const [a, b] = P(it.xIzq + h, yArr), [c, d] = P(xArr, yArr);
  const [e, f] = P(xAba, yAba), [g, i] = P(it.xIzq + h, yAba);
  return `M${a} ${b}L${c} ${d}A${R} ${R} 0 0 0 ${e} ${f}L${g} ${i}A${h} ${h} 0 0 1 ${a} ${b}Z`;
}

// paleta: { c, ruedas, check, arena, aqua, linea3 }
function isotipo(pal, { sinLineas = false, sinRuedas = false } = {}) {
  const out = [];
  if (!sinLineas) for (const it of G.lineas.items) out.push(`<path fill="${pal[it.color]}" d="${trazadoLinea(it)}"/>`);
  out.push(`<path fill="${pal.c}" stroke="${pal.c}" stroke-width="${2 * G.c.rr}" stroke-linejoin="round" d="${trazadoC(G.c)}"/>`);
  const check = "M" + G.check.puntos.map((p) => P(...p).join(" ")).join("L");
  out.push(`<path fill="none" stroke="${pal.check}" stroke-width="${G.check.ancho}" stroke-linecap="round" stroke-linejoin="round" d="${check}"/>`);
  if (!sinRuedas) for (const c of G.ruedas.centros) {
    const [x, y] = P(...c);
    out.push(`<circle fill="${pal.ruedas}" cx="${x}" cy="${y}" r="${G.ruedas.r}"/>`);
  }
  return out.join("\n  ");
}

// ----------------------------------------------------------------- texto
// Layout a mano (glifo por carácter + kerning): opentype.js no soporta una de
// las sustituciones GSUB de Outfit.
const fuente = opentype.parse(fs.readFileSync(FUENTE).buffer);
function componer(texto, x, y, tam, tracking) {
  const s = tam / fuente.unitsPerEm, glifos = [];
  let previo = null;
  for (const ch of texto) {
    const g = fuente.charToGlyph(ch);
    if (previo) x += fuente.getKerningValue(previo, g) * s;
    glifos.push(g.getPath(x, y, tam));
    x += g.advanceWidth * s + tracking * tam;
    previo = g;
  }
  return glifos;
}
function caja(trazados) {
  const b = { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity };
  for (const t of trazados) {
    const q = t.getBoundingBox();
    b.x1 = Math.min(b.x1, q.x1); b.y1 = Math.min(b.y1, q.y1);
    b.x2 = Math.max(b.x2, q.x2); b.y2 = Math.max(b.y2, q.y2);
  }
  return b;
}
// En la hoja: la "C" va de y=184 a 293 (109 px) y parte en x=850; la palabra mide 597 px.
function texto(colorCotiz, colorApp) {
  const C = caja(componer("C", 0, 0, 1000, 0));
  const tam = (1000 * 109) / (C.y2 - C.y1);
  let tracking = 0;
  for (let k = 0; k < 30; k++) {
    const b = caja(componer("Cotizapp", 0, 0, tam, tracking));
    tracking += (597 - (b.x2 - b.x1)) / 7 / tam;
  }
  const c0 = caja(componer("Cotizapp", 0, 0, tam, tracking).slice(0, 1));
  const g = componer("Cotizapp", 850 - c0.x1 - OX, 184 - c0.y1 - OY, tam, tracking);
  const d1 = g.slice(0, 5).map((t) => t.toPathData(2)).join("");
  const d2 = g.slice(5).map((t) => t.toPathData(2)).join("");
  return `<path fill="${colorCotiz}" d="${d1}"/>\n  <path fill="${colorApp}" d="${d2}"/>`;
}

// -------------------------------------------------------------- variantes
const PAL = {
  color: { c: COL.petroleo, ruedas: COL.petroleo, check: COL.turquesaClaro, arena: COL.arena, aqua: COL.aqua, linea3: COL.turquesaClaro },
  blanco: { c: COL.blanco, ruedas: COL.blanco, check: COL.turquesaClaro, arena: COL.arena, aqua: COL.aqua, linea3: COL.turquesaClaro },
  mono: { c: COL.petroleo, ruedas: COL.petroleo, check: COL.petroleo, arena: COL.petroleo, aqua: COL.petroleo, linea3: COL.petroleo },
  siluetaBlanca: { c: COL.blanco, ruedas: COL.blanco, check: COL.blanco, arena: COL.blanco, aqua: COL.blanco, linea3: COL.blanco },
};
const f3 = (n) => +n.toFixed(3);
const svg = (w, h, cuerpo) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-labelledby="t">\n` +
  `  <title id="t">Cotizapp</title>\n  ${cuerpo}\n</svg>\n`;

// Caja de la tinta del isotipo según las piezas que lleva (sin líneas parte en la C).
function cajaIso({ sinLineas = false, sinRuedas = false } = {}) {
  return { x1: sinLineas ? 67.5 : 0, x2: ANCHO_ISO, y1: 0, y2: sinRuedas ? 189 : ALTO };
}
// Ícono: cuadrado petróleo (redondeado o a sangre) con el isotipo blanco centrado.
// escala = ancho de la tinta / lado del ícono (en la hoja, 0,74).
function icono({ redondeado = true, escala = 0.74, radio = 0.225, sinLineas = false, sinRuedas = false } = {}) {
  const L = 1024, b = cajaIso({ sinLineas, sinRuedas });
  const s = (L * escala) / (b.x2 - b.x1);
  const dx = (L - (b.x2 - b.x1) * s) / 2 - b.x1 * s, dy = (L - (b.y2 - b.y1) * s) / 2 - b.y1 * s;
  return svg(L, L,
    `<rect width="${L}" height="${L}"${redondeado ? ` rx="${f3(L * radio)}"` : ""} fill="${COL.petroleo}"/>\n` +
    `  <g transform="translate(${f3(dx)} ${f3(dy)}) scale(${f3(s)})">\n  ${isotipo(PAL.blanco, { sinLineas, sinRuedas })}\n  </g>`);
}
// Android adaptive icon: lienzo de 108 dp; lo que siempre se ve es el círculo
// central de 66 dp (66 %). La caja del isotipo se inscribe en ese círculo.
function adaptativo(pal) {
  const L = 1024, s = (L * 0.66) / Math.hypot(ANCHO_ISO, ALTO);
  const dx = (L - ANCHO_ISO * s) / 2, dy = (L - ALTO * s) / 2;
  return svg(L, L, `<g transform="translate(${f3(dx)} ${f3(dy)}) scale(${f3(s)})">\n  ${isotipo(pal)}\n  </g>`);
}

const archivos = {
  "isotipo.svg": svg(ANCHO_ISO, ALTO, isotipo(PAL.color)),
  "isotipo-blanco.svg": svg(ANCHO_ISO, ALTO, isotipo(PAL.blanco)),
  "logo-horizontal.svg": svg(ANCHO_LOGO, ALTO, isotipo(PAL.color) + "\n  " + texto(COL.petroleo, COL.turquesaClaro)),
  "logo-horizontal-fondo-oscuro.svg": svg(ANCHO_LOGO, ALTO, isotipo(PAL.blanco) + "\n  " + texto(COL.blanco, COL.turquesaClaro)),
  "logo-monocromo.svg": svg(ANCHO_LOGO, ALTO, isotipo(PAL.mono) + "\n  " + texto(COL.petroleo, COL.petroleo)),
  "icono-app.svg": icono(),
  "icono-app-cuadrado.svg": icono({ redondeado: false }),
  // Bajo 64 px las líneas de velocidad se empastan; bajo 24 px también las ruedas.
  "favicon.svg": icono({ sinLineas: true, escala: 0.66 }),
  "favicon-16.svg": icono({ sinLineas: true, sinRuedas: true, escala: 0.8, radio: 0.2 }),
  "android-adaptive-foreground.svg": adaptativo(PAL.blanco),
  "android-adaptive-monocromo.svg": adaptativo(PAL.siluetaBlanca),
};

fs.mkdirSync(path.join(SALIDA, "png"), { recursive: true });
for (const [nombre, contenido] of Object.entries(archivos)) fs.writeFileSync(path.join(SALIDA, nombre), contenido);

const png = (nombre, ancho) => new Resvg(archivos[nombre], { fitTo: { mode: "width", value: ancho } }).render().asPng();
const pngs = {
  "favicon-16.png": png("favicon-16.svg", 16),
  "favicon-32.png": png("favicon.svg", 32),
  "favicon-48.png": png("favicon.svg", 48),
  "apple-touch-icon.png": png("icono-app-cuadrado.svg", 180),
  "icono-app-192.png": png("icono-app.svg", 192),
  "icono-app-512.png": png("icono-app.svg", 512),
  "icono-app-1024.png": png("icono-app.svg", 1024),
  "icono-app-cuadrado-512.png": png("icono-app-cuadrado.svg", 512),
  "icono-app-cuadrado-1024.png": png("icono-app-cuadrado.svg", 1024),
  "android-adaptive-foreground-1024.png": png("android-adaptive-foreground.svg", 1024),
  "android-adaptive-monocromo-1024.png": png("android-adaptive-monocromo.svg", 1024),
  "isotipo-512.png": png("isotipo.svg", 512),
  "logo-horizontal-1200.png": png("logo-horizontal.svg", 1200),
  "logo-horizontal-fondo-oscuro-1200.png": png("logo-horizontal-fondo-oscuro.svg", 1200),
};
for (const [nombre, buf] of Object.entries(pngs)) fs.writeFileSync(path.join(SALIDA, "png", nombre), buf);

pngToIco([pngs["favicon-16.png"], pngs["favicon-32.png"], pngs["favicon-48.png"]]).then((ico) => {
  fs.writeFileSync(path.join(SALIDA, "png", "favicon.ico"), ico);
  console.log(`Listo: ${Object.keys(archivos).length} SVG y ${Object.keys(pngs).length + 1} PNG/ICO en ${SALIDA}`);
});
