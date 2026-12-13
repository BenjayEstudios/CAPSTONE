# Diagramas de infraestructura de Cotizapp, estilo "arquitectura de referencia",
# con íconos propios en SVG (no usa íconos oficiales de ningún proveedor).
# Versión 12-12: íconos grandes y etiquetas de 1 a 3 palabras; el detalle va
# en el guion de la presentación y en docs/arquitectura/INFRA-OBJETIVO.md.
#   python3 generar.py [carpeta_salida]
# Escribe infra-actual-qa, infra-objetivo y cicd-flujo en .svg, .png (1920x1080)
# y @2x.png (3840x2160), estos últimos con Chrome headless.
import os, sys, subprocess, html

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
W, H = 1920, 1080
FONT = "Liberation Sans, Arial, Helvetica, sans-serif"
DO = "#0B3C5D"        # lo que corre en DigitalOcean (petróleo de la marca)
EXT = "#13807B"       # servicios externos (turquesa de la marca)
CI = "#5B6770"        # CI/CD
INK = "#0E2433"
MUT = "#4A5F6B"
TITLE = "#0B3C5D"
F_DO, F_EXT, F_CI = "#F1F7FA", "#EEF8F6", "#F5F6F7"
E = html.escape

# ---------------------------------------------------------------- íconos
# Glifos blancos dibujados en un cuadro de 100x100.
G = {
 'browser': '<rect x="14" y="22" width="72" height="56" rx="6" fill="none" stroke="#fff" stroke-width="6"/><line x1="14" y1="38" x2="86" y2="38" stroke="#fff" stroke-width="6"/><circle cx="24" cy="30" r="3" fill="#fff"/><circle cx="33" cy="30" r="3" fill="#fff"/>',
 'phone': '<rect x="32" y="14" width="36" height="72" rx="7" fill="none" stroke="#fff" stroke-width="6"/><circle cx="50" cy="75" r="4" fill="#fff"/><line x1="44" y1="22" x2="56" y2="22" stroke="#fff" stroke-width="4" stroke-linecap="round"/>',
 'dns': '<circle cx="50" cy="50" r="32" fill="none" stroke="#fff" stroke-width="6"/><ellipse cx="50" cy="50" rx="13" ry="32" fill="none" stroke="#fff" stroke-width="5"/><line x1="18" y1="50" x2="82" y2="50" stroke="#fff" stroke-width="5"/>',
 'cloud': '<path d="M28 72h46a16 16 0 0 0 0-32 22 22 0 0 0-42-6 15 15 0 0 0-4 38z" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>',
 'cloudshield': '<path d="M26 66h48a15 15 0 0 0 0-30 21 21 0 0 0-40-6 14 14 0 0 0-8 36z" fill="none" stroke="#fff" stroke-width="5.5" stroke-linejoin="round"/><path d="M50 44l12 5v8c0 8-6 13-12 16-6-3-12-8-12-16v-8z" fill="#fff"/>',
 'droplet': '<path d="M50 14C50 14 24 44 24 60a26 26 0 0 0 52 0C76 44 50 14 50 14z" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>',
 'gateway': '<circle cx="24" cy="50" r="8" fill="#fff"/><path d="M32 50h18M50 50l18-18M50 50l18 18M50 50h20" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="76" cy="28" r="7" fill="#fff"/><circle cx="76" cy="72" r="7" fill="#fff"/><circle cx="78" cy="50" r="7" fill="#fff"/>',
 'code': '<path d="M36 30L16 50l20 20M64 30l20 20-20 20M56 22L44 78" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
 'db': '<ellipse cx="50" cy="26" rx="28" ry="10" fill="none" stroke="#fff" stroke-width="6"/><path d="M22 26v48c0 6 12 10 28 10s28-4 28-10V26M22 50c0 6 12 10 28 10s28-4 28-10" fill="none" stroke="#fff" stroke-width="6"/>',
 'lock': '<rect x="24" y="44" width="52" height="40" rx="6" fill="#fff"/><path d="M34 44V34a16 16 0 0 1 32 0v10" fill="none" stroke="#fff" stroke-width="7"/>',
 'redis': '<path d="M50 18l32 12-32 12-32-12z" fill="#fff"/><path d="M18 46l32 12 32-12M18 62l32 12 32-12" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>',
 'clock': '<circle cx="50" cy="50" r="32" fill="none" stroke="#fff" stroke-width="6"/><path d="M50 30v22l14 10" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>',
 'card': '<rect x="14" y="26" width="72" height="48" rx="6" fill="none" stroke="#fff" stroke-width="6"/><line x1="14" y1="40" x2="86" y2="40" stroke="#fff" stroke-width="8"/><line x1="24" y1="62" x2="44" y2="62" stroke="#fff" stroke-width="5" stroke-linecap="round"/>',
 'wallet': '<rect x="16" y="28" width="68" height="48" rx="7" fill="none" stroke="#fff" stroke-width="6"/><path d="M84 44H64a8 8 0 0 0 0 16h20" fill="none" stroke="#fff" stroke-width="6"/><circle cx="66" cy="52" r="3" fill="#fff"/>',
 'mail': '<rect x="14" y="26" width="72" height="50" rx="5" fill="none" stroke="#fff" stroke-width="6"/><path d="M16 30l34 26 34-26" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>',
 'spark': '<path d="M50 14c3 18 10 26 28 30-18 4-25 12-28 30-3-18-10-26-28-30 18-4 25-12 28-30z" fill="#fff"/><path d="M78 66c1 6 3 9 9 10-6 1-8 4-9 10-1-6-3-9-9-10 6-1 8-4 9-10z" fill="#fff"/>',
 'branch': '<circle cx="32" cy="24" r="8" fill="none" stroke="#fff" stroke-width="6"/><circle cx="32" cy="76" r="8" fill="none" stroke="#fff" stroke-width="6"/><circle cx="68" cy="36" r="8" fill="none" stroke="#fff" stroke-width="6"/><path d="M32 32v36M68 44c0 16-36 12-36 24" fill="none" stroke="#fff" stroke-width="6"/>',
 'play': '<circle cx="50" cy="50" r="32" fill="none" stroke="#fff" stroke-width="6"/><path d="M42 34l22 16-22 16z" fill="#fff"/>',
 'check': '<circle cx="50" cy="50" r="32" fill="none" stroke="#fff" stroke-width="6"/><path d="M34 51l11 11 21-23" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
 'registry': '<path d="M50 14l34 14v44L50 86 16 72V28z" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d="M16 28l34 14 34-14M50 42v44" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>',
 'terminal': '<rect x="14" y="20" width="72" height="60" rx="6" fill="none" stroke="#fff" stroke-width="6"/><path d="M28 40l12 10-12 10M48 62h22" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>',
 'approve': '<path d="M50 14l30 12v22c0 18-13 30-30 38-17-8-30-20-30-38V26z" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d="M36 50l10 10 18-20" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
 'page': '<path d="M26 14h32l18 18v54H26z" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d="M58 14v18h18M36 52h28M36 66h28" fill="none" stroke="#fff" stroke-width="5"/>',
 'bucket': '<path d="M18 30h64l-8 52H26z" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><ellipse cx="50" cy="30" rx="32" ry="9" fill="none" stroke="#fff" stroke-width="6"/>',
 'stack': '<path d="M50 16l34 16-34 16-34-16z" fill="#fff"/><path d="M16 50l34 16 34-16M16 66l34 16 34-16" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>',
 'gear': '<circle cx="50" cy="50" r="13" fill="none" stroke="#fff" stroke-width="6"/><path d="M50 16v12M50 72v12M16 50h12M72 50h12M26 26l8 8M66 66l8 8M26 74l8-8M66 34l8-8" stroke="#fff" stroke-width="8" stroke-linecap="round"/>',
 'chart': '<path d="M16 82h68" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M22 66l18-20 14 12 26-30" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
 'pulse': '<path d="M12 52h20l8-20 14 40 10-28 6 8h18" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
 'logs': '<rect x="18" y="16" width="64" height="68" rx="6" fill="none" stroke="#fff" stroke-width="6"/><path d="M30 34h40M30 50h40M30 66h26" stroke="#fff" stroke-width="6" stroke-linecap="round"/>',
 'bug': '<ellipse cx="50" cy="56" rx="18" ry="24" fill="none" stroke="#fff" stroke-width="6"/><path d="M50 32v48M32 48H18M68 48h14M32 66H18M68 66h14M40 30l-8-10M60 30l8-10" stroke="#fff" stroke-width="6" stroke-linecap="round"/>',
 'key': '<circle cx="34" cy="50" r="14" fill="none" stroke="#fff" stroke-width="6"/><path d="M48 50h36M74 50v12M84 50v10" stroke="#fff" stroke-width="6" stroke-linecap="round"/>',
 'user': '<circle cx="50" cy="34" r="16" fill="none" stroke="#fff" stroke-width="6"/><path d="M20 84c0-18 13-28 30-28s30 10 30 28" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>',
 'container': '<rect x="16" y="30" width="68" height="44" rx="4" fill="none" stroke="#fff" stroke-width="6"/><path d="M30 30v44M43 30v44M57 30v44M70 30v44" stroke="#fff" stroke-width="4"/>',
 'server': '<rect x="18" y="18" width="64" height="26" rx="5" fill="none" stroke="#fff" stroke-width="6"/><rect x="18" y="56" width="64" height="26" rx="5" fill="none" stroke="#fff" stroke-width="6"/><circle cx="66" cy="31" r="4" fill="#fff"/><circle cx="66" cy="69" r="4" fill="#fff"/>',
 'backup': '<path d="M24 50a26 26 0 1 0 8-19" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M22 20v16h16" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M50 36v16l10 7" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>',
 'globe': '<circle cx="50" cy="50" r="32" fill="none" stroke="#fff" stroke-width="6"/><ellipse cx="50" cy="50" rx="13" ry="32" fill="none" stroke="#fff" stroke-width="5"/><line x1="18" y1="50" x2="82" y2="50" stroke="#fff" stroke-width="5"/>',
 'rollback': '<path d="M70 70a26 26 0 1 0-36 0" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M22 58l12 14 14-10" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>',
 'migrate': '<ellipse cx="40" cy="28" rx="22" ry="8" fill="none" stroke="#fff" stroke-width="5"/><path d="M18 28v40c0 5 10 8 22 8M62 28v18" fill="none" stroke="#fff" stroke-width="5"/><path d="M60 58v24M50 72l10 10 10-10" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>',
}

def icon(cx, cy, kind, color, s=96, dashed=False):
    x, y = cx - s / 2, cy - s / 2
    borde = f' stroke="{color}" stroke-width="3" stroke-dasharray="7 5" fill-opacity="0.45"' if dashed else ''
    return (f'<g><rect x="{x}" y="{y}" width="{s}" height="{s}" rx="{s * 0.22}" fill="{color}"{borde}/>'
            f'<g transform="translate({x},{y}) scale({s / 100})">{G[kind]}</g></g>')

def text(x, y, t, size=22, weight='normal', color=INK, anchor='middle'):
    return f'<text x="{x}" y="{y}" font-family="{FONT}" font-size="{size}" font-weight="{weight}" fill="{color}" text-anchor="{anchor}">{E(t)}</text>'

def node(cx, cy, kind, color, label, sub='', s=96, dashed=False):
    """Ícono con una etiqueta corta debajo y, si hace falta, una segunda línea."""
    out = icon(cx, cy, kind, color, s, dashed)
    out += text(cx, cy + s / 2 + 36, label, 30, 'bold')
    if sub:
        out += text(cx, cy + s / 2 + 64, sub, 23, color=MUT)
    return out

def node_side(cx, cy, kind, color, label, sub='', s=72, dashed=False):
    out = icon(cx, cy, kind, color, s, dashed)
    x = cx + s / 2 + 18
    out += text(x, cy + (-2 if sub else 10), label, 29, 'bold', anchor='start')
    if sub:
        out += text(x, cy + 27, sub, 22, color=MUT, anchor='start')
    return out

def box(x, y, w, h, title, color, dashed=False, fill='none'):
    dash = ' stroke-dasharray="10 7"' if dashed else ''
    return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="16" fill="{fill}" stroke="{color}" stroke-width="2.4"{dash}/>'
            + text(x + 20, y + 36, title, 26, 'bold', color, 'start'))

def arrow(pts, color=INK, dashed=False):
    d = 'M' + ' L'.join(f'{x},{y}' for x, y in pts)
    dash = ' stroke-dasharray="9 7"' if dashed else ''
    return f'<path d="{d}" fill="none" stroke="{color}" stroke-width="3.2"{dash} marker-end="url(#f-{color[1:]})"/>'

def svg(body, title, sub):
    markers = ''.join(
        f'<marker id="f-{c[1:]}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="{c}"/></marker>'
        for c in (INK, DO, EXT, CI, MUT))
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">'
            f'<defs>{markers}</defs><rect width="{W}" height="{H}" fill="#fff"/>'
            + text(48, 70, title, 48, 'bold', TITLE, 'start') + text(48, 112, sub, 28, color=MUT, anchor='start')
            + body + '</svg>')

def externos(x, y, w, h, items, s=72):
    out = box(x, y, w, h, 'Servicios externos', EXT, fill=F_EXT)
    paso = (h - 60) / len(items)
    for i, (k, t, sub, dashed) in enumerate(items):
        out += node_side(x + 30 + s / 2, y + 60 + paso * (i + .5), k, EXT, t, sub, s, dashed)
    return out

def carril_ci(y, pasos, titulo, color=CI, fill=F_CI, x0=40, w=1450):
    """Fila de íconos unidos por flechas dentro de una caja."""
    out = box(x0, y, w, 215, titulo, color, fill=fill)
    xs = [x0 + 110 + i * (w - 220) / (len(pasos) - 1) for i in range(len(pasos))]
    cy = y + 105
    for i, (x, (k, t, c)) in enumerate(zip(xs, pasos)):
        out += node(x, cy, k, c, t, s=80)
        if i:
            out += arrow([(xs[i - 1] + 52, cy), (x - 52, cy)], c)
    return out, xs, cy

# ---------------------------------------------------------------- 1. actual
def actual():
    b = ''
    b += box(40, 160, 220, 560, 'Usuarios', INK)
    b += node(150, 300, 'browser', INK, 'Web')
    b += node(150, 540, 'phone', INK, 'App Android')
    b += node(375, 420, 'lock', EXT, 'HTTPS', "Let's Encrypt", s=84)
    b += box(480, 160, 1000, 560, 'DigitalOcean · 1 servidor', DO, fill=F_DO)
    b += box(510, 215, 940, 300, 'Docker', MUT, dashed=True, fill='#fff')
    b += node(640, 350, 'gateway', DO, 'nginx', 'webs y proxy')
    b += node(900, 350, 'code', DO, 'API', 'Fastify')
    b += node(1160, 350, 'db', DO, 'MySQL', 'red interna')
    b += node(1370, 350, 'redis', DO, 'Redis', 'opcional', s=80, dashed=True)
    b += node_side(560, 610, 'backup', DO, 'Respaldo', 'diario', s=70)
    b += node_side(860, 610, 'pulse', DO, 'Vigilancia', 'cada 5 min', s=70)
    b += node_side(1160, 610, 'clock', DO, 'Tareas', 'en la API', s=70)
    b += externos(1530, 160, 350, 560, [('card', 'Webpay', 'pago', False), ('mail', 'Brevo', 'correo', False),
                                         ('spark', 'Claude', 'IA', False), ('wallet', 'PayPal', 'implementado', True)])
    b += arrow([(205, 320), (325, 400)], INK) + arrow([(205, 520), (325, 440)], INK)
    b += arrow([(420, 400), (585, 360)], EXT)
    b += arrow([(690, 350), (845, 350)], DO) + arrow([(950, 350), (1105, 350)], DO)
    b += arrow([(950, 320), (1010, 250), (1300, 250), (1335, 305)], DO, dashed=True)
    b += arrow([(950, 400), (1000, 495), (1530, 495)], EXT)
    c, xs, cy = carril_ci(780, [('branch', 'GitHub', CI), ('check', 'Pruebas', CI), ('registry', 'Imágenes', CI), ('terminal', 'Deploy', CI)],
                          'CI/CD · GitHub Actions')
    b += c
    b += arrow([(xs[-1], cy - 42), (xs[-1], 728)], CI)
    return svg(b, 'Infraestructura actual (QA)', 'Un servidor con Docker · ~US$7 al mes · deploy automático')

# ---------------------------------------------------------------- 2. objetivo
def objetivo():
    b = ''
    b += box(40, 160, 220, 560, 'Usuarios', INK)
    b += node(150, 300, 'browser', INK, 'Web')
    b += node(150, 540, 'phone', INK, 'App Android')
    b += node(375, 420, 'cloudshield', EXT, 'Cloudflare', 'WAF y TLS', s=84)
    b += box(480, 160, 1000, 560, 'DigitalOcean', DO, fill=F_DO)
    b += node(610, 300, 'globe', DO, 'Webs', 'con CDN', s=84)
    b += node(610, 560, 'bucket', DO, 'Spaces', 'archivos', s=84)
    b += box(735, 205, 300, 470, 'App Platform', DO, fill='#fff')
    for k in (2, 1):
        b += f'<rect x="{885 - 48 + 11 * k}" y="{320 - 48 - 11 * k}" width="96" height="96" rx="21" fill="{DO}" opacity="{0.3 if k == 2 else 0.55}"/>'
    b += node(885, 320, 'code', DO, 'API × N', 'autoescala')
    b += node(885, 540, 'gear', DO, 'Worker', 'colas', s=84)
    b += box(1070, 205, 380, 470, 'Red privada', DO, dashed=True, fill='#fff')
    b += node(1260, 320, 'db', DO, 'MySQL', 'administrado')
    b += node(1260, 540, 'redis', DO, 'Redis', 'administrado', s=84)
    b += externos(1530, 160, 350, 560, [('card', 'Webpay', 'pago', False), ('mail', 'Correo', 'dominio propio', False),
                                         ('spark', 'Claude', 'IA', False), ('pulse', 'Monitoreo', 'alertas y errores', False)])
    b += arrow([(205, 320), (325, 400)], INK) + arrow([(205, 520), (325, 440)], INK)
    b += arrow([(420, 400), (560, 320)], EXT) + arrow([(420, 445), (700, 445), (832, 352)], EXT)
    b += arrow([(940, 320), (1205, 320)], DO) + arrow([(940, 345), (1205, 530)], DO)
    b += arrow([(1205, 555), (935, 555)], DO)
    b += arrow([(985, 675), (985, 698), (1530, 698)], EXT)
    c, xs, cy = carril_ci(780, [('branch', 'GitHub', CI), ('check', 'Pruebas', CI), ('approve', 'Aprobación', CI), ('registry', 'Imagen', CI)],
                          'CI/CD · producción con aprobación manual')
    b += c
    b += arrow([(xs[-1], cy - 42), (xs[-1], 728)], CI)
    return svg(b, 'Infraestructura objetivo (producción)', 'Plan, no creado · ~US$70 a 150 al mes')

# ---------------------------------------------------------------- 3. CI/CD
def cicd():
    b = ''
    c, xs, cy = carril_ci(150, [('branch', 'Push o PR', CI), ('code', 'Tipos y lint', CI), ('check', 'Pruebas', CI),
                                 ('db', 'E2E con MySQL', CI), ('phone', 'Flutter', CI), ('approve', 'CI en verde', EXT)],
                          'En cada push y PR', x0=40, w=1840)
    b += c
    c, xs, cy = carril_ci(410, [('branch', 'Merge a dev', CI), ('registry', 'Imágenes', CI), ('terminal', 'SSH', DO),
                                 ('migrate', 'Migraciones', DO), ('check', 'Verificación', DO), ('globe', 'QA', EXT)],
                          'Merge a dev → QA en 2 a 5 minutos', color=DO, fill=F_DO, x0=40, w=1840)
    b += c
    c, xs, cy = carril_ci(670, [('rollback', 'SHA anterior', CI), ('terminal', 'Deploy', DO), ('check', 'Verificación', DO)],
                          'Rollback, sin build ni migraciones', x0=40, w=1100)
    b += c
    b += text(1510, 750, 'Si algo falla,', 32, 'bold', TITLE) + text(1510, 792, 'QA sigue con la', 28, color=MUT) + text(1510, 828, 'versión anterior', 28, color=MUT)
    return svg(b, 'CI/CD hoy', 'GitHub Actions · cada cambio se prueba antes de llegar a QA')

def render(nombre, contenido):
    ruta_svg = os.path.join(OUT, f'{nombre}.svg')
    open(ruta_svg, 'w').write(contenido)
    html_path = os.path.join(OUT, f'.{nombre}.html')
    open(html_path, 'w').write(f'<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{{margin:0;padding:0;background:#fff}}</style></head><body>{contenido}</body></html>')
    for escala, sufijo in ((1, ''), (2, '@2x')):
        subprocess.run(['google-chrome', '--headless=new', '--disable-gpu', '--hide-scrollbars', f'--force-device-scale-factor={escala}',
                        f'--window-size={W},{H}', f'--screenshot={os.path.join(OUT, nombre + sufijo + ".png")}', html_path],
                       check=True, capture_output=True)
    os.remove(html_path)
    print('ok', nombre)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    render('infra-actual-qa', actual())
    render('infra-objetivo', objetivo())
    render('cicd-flujo', cicd())
