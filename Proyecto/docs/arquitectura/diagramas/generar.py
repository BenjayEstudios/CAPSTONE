# Diagramas de infraestructura de Cotizapp, estilo "arquitectura de referencia",
# con íconos propios en SVG (no usa íconos oficiales de ningún proveedor).
#   python3 generar.py [carpeta_salida]
# Escribe infra-actual-qa, infra-objetivo y cicd-flujo en .svg, .png (1920x1080)
# y @2x.png (3840x2160), estos últimos con Chrome headless.
import os, sys, subprocess, html

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
W, H = 1920, 1080
FONT = "Liberation Sans, Arial, Helvetica, sans-serif"
DO = "#0069FF"        # servicios de DigitalOcean
EXT = "#0F766E"       # servicios externos
CI = "#5B6770"        # CI/CD
INK = "#0E2433"
MUT = "#4A5F6B"
TITLE = "#0B3C5D"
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
}

def icon(cx, cy, kind, color, s=76, dashed=False):
    x, y = cx - s / 2, cy - s / 2
    borde = f' stroke="{color}" stroke-width="3" stroke-dasharray="7 5" fill-opacity="0.55"' if dashed else ''
    return (f'<g><rect x="{x}" y="{y}" width="{s}" height="{s}" rx="{s * 0.2}" fill="{color}"{borde}/>'
            f'<g transform="translate({x},{y}) scale({s / 100})">{G[kind]}</g></g>')

def text(x, y, t, size=18, weight='normal', color=INK, anchor='middle'):
    return f'<text x="{x}" y="{y}" font-family="{FONT}" font-size="{size}" font-weight="{weight}" fill="{color}" text-anchor="{anchor}">{E(t)}</text>'

def node(cx, cy, kind, color, label, details=(), s=76, dashed=False):
    """Ícono con la etiqueta debajo y líneas de detalle más pequeñas."""
    out = icon(cx, cy, kind, color, s, dashed)
    y = cy + s / 2 + 25
    out += text(cx, y, label, 19, 'bold')
    for d in details:
        y += 20
        out += text(cx, y, d, 15, color=MUT)
    return out

def node_side(cx, cy, kind, color, label, details=(), s=56):
    """Ícono con la etiqueta a la derecha (listas verticales)."""
    out = icon(cx, cy, kind, color, s)
    x = cx + s / 2 + 14
    out += text(x, cy - 4 if details else cy + 6, label, 18, 'bold', anchor='start')
    for i, d in enumerate(details):
        out += text(x, cy + 17 + 18 * i, d, 15, color=MUT, anchor='start')
    return out

def box(x, y, w, h, title, color, dashed=False, fill='none', sub=''):
    dash = ' stroke-dasharray="9 6"' if dashed else ''
    out = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{fill}" stroke="{color}" stroke-width="2.2"{dash}/>'
    out += text(x + 16, y + 26, title, 17, 'bold', color, 'start')
    if sub:
        out += text(x + w - 16, y + 26, sub, 15, color=MUT, anchor='end')
    return out

def arrow(pts, color=INK, num=None, at=0.5, dashed=False, both=False, label=None, lpos=None):
    d = 'M' + ' L'.join(f'{x},{y}' for x, y in pts)
    dash = ' stroke-dasharray="8 6"' if dashed else ''
    mid = 'url(#f-' + color[1:] + ')'
    start = f' marker-start="{mid.replace("#f-", "#fi-")}"' if both else ''
    out = f'<path d="{d}" fill="none" stroke="{color}" stroke-width="2.6"{dash} marker-end="{mid}"{start}/>'
    if num is not None:
        # número sobre el segmento más largo, en la fracción "at"
        segs = list(zip(pts, pts[1:]))
        (x1, y1), (x2, y2) = max(segs, key=lambda s: abs(s[1][0] - s[0][0]) + abs(s[1][1] - s[0][1]))
        nx, ny = x1 + (x2 - x1) * at, y1 + (y2 - y1) * at
        out += badge(nx, ny, num)
    if label:
        lx, ly = lpos
        out += text(lx, ly, label, 15, color=MUT, anchor='middle')
    return out

def badge(x, y, n):
    return (f'<circle cx="{x}" cy="{y}" r="15" fill="{TITLE}" stroke="#fff" stroke-width="2"/>'
            + text(x, y + 6, str(n), 16, 'bold', '#fff'))

def legend(items, y0, cols=3, col_w=620, x0=40, step=23):
    out = ''
    filas = (len(items) + cols - 1) // cols
    for i, (n, t) in enumerate(items):
        c, r = divmod(i, filas)
        x, y = x0 + c * col_w, y0 + r * step
        if n is None:
            out += text(x, y, t, 15, color=MUT, anchor='start')
        else:
            out += f'<circle cx="{x + 11}" cy="{y - 5}" r="11" fill="{TITLE}"/>' + text(x + 11, y, str(n), 13, 'bold', '#fff')
            out += text(x + 30, y, t, 16, anchor='start')
    return out

def svg(body, title, sub):
    markers = ''.join(
        f'<marker id="f-{c[1:]}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="{c}"/></marker>'
        f'<marker id="fi-{c[1:]}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="{c}"/></marker>'
        for c in (INK, DO, EXT, CI, MUT))
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">'
            f'<defs>{markers}</defs><rect width="{W}" height="{H}" fill="#fff"/>'
            + text(40, 58, title, 36, 'bold', TITLE, 'start') + text(40, 90, sub, 18, color=MUT, anchor='start')
            + body + '</svg>')

# ---------------------------------------------------------------- 1. actual
def actual():
    b = ''
    # Usuarios
    b += box(30, 150, 200, 440, 'Usuarios', INK)
    b += node(130, 250, 'browser', INK, 'Navegador', ('ecommerce y admin',))
    b += node(130, 440, 'phone', INK, 'App Android', ('APK firmado',))
    # DuckDNS
    b += node(340, 330, 'dns', EXT, 'DuckDNS', ('cotizapp.duckdns.org', 'y admin.'))
    # DigitalOcean
    b += box(455, 120, 1035, 640, 'DigitalOcean · NYC1', DO, fill='#F5F9FF')
    b += box(475, 158, 995, 584, 'Droplet cotizapp-dev', DO, fill='#fff', sub='Ubuntu 24.04 · 1 vCPU · 1 GB · US$6/mes · ufw 22/80/443')
    b += box(495, 200, 955, 410, 'Docker Compose · infra/docker-compose.prod.yml', MUT, dashed=True)
    b += node(640, 310, 'gateway', DO, 'nginx 1.30', (':80 → :443 · TLS Let\'s Encrypt', 'sirve ecommerce y admin', 'proxy /api/ y /pagos/'))
    b += node(950, 310, 'code', DO, 'Backend', ('Fastify · Node 22 · :8000', 'planificador de tareas activo'))
    b += node(950, 525, 'db', DO, 'MySQL 8.4', ('volumen mysql-data · sin puerto',), s=64)
    b += node(640, 525, 'lock', DO, 'certbot', ('renueva cada 12 h',), s=64)
    b += node(1260, 525, 'redis', DO, 'Redis (opcional)', ('KAN-237 · apagado',), s=64, dashed=True)
    # cron
    b += box(495, 622, 955, 112, 'Cron del usuario deploy', MUT, dashed=True)
    b += icon(540, 690, 'clock', CI, 50)
    for i, t in enumerate(['respaldar.sh · diario 03:30 UTC (base, fotos y certificados; 7 días en el droplet)',
                           'vigilar.sh · cada 5 min (salud, contenedores, disco, RAM, certificado); sin webhook en QA',
                           'los jobs (webhooks, liquidaciones, vigencia, particiones) los corre el backend desde el 11-12']):
        b += text(580, 675 + i * 23, t, 16, anchor='start')
    # Externos
    b += box(1510, 120, 380, 640, 'Servicios externos', EXT, fill='#F3FAF9')
    b += node_side(1560, 215, 'card', EXT, 'Transbank Webpay Plus', ('ambiente de integración',))
    b += node_side(1560, 345, 'wallet', EXT, 'PayPal', ('implementado · no configurado en QA',))
    b += node_side(1560, 475, 'mail', EXT, 'Brevo SMTP', ('smtp-relay.brevo.com:2525',))
    b += node_side(1560, 605, 'spark', EXT, 'API de Anthropic', ('lista de precios con IA', 'se activa al cargar la clave'))
    # flechas del tráfico
    b += arrow([(170, 250), (300, 300)], INK, 1, at=0.45)
    b += arrow([(170, 440), (300, 360)], INK)
    b += arrow([(380, 310), (600, 310)], INK, 2, at=0.42)
    b += arrow([(680, 310), (910, 310)], DO, 3)
    b += arrow([(950, 420), (950, 491)], DO, 4, at=0.45)
    b += arrow([(990, 300), (1510, 300)], EXT, 5, at=0.62)
    b += arrow([(640, 491), (640, 446)], DO, 6, at=0.5)
    b += arrow([(988, 335), (1260, 335), (1260, 491)], DO, dashed=True)
    # CI/CD
    b += box(30, 775, 1460, 160, 'CI/CD · GitHub', CI, fill='#F6F7F8')
    b += node(130, 845, 'branch', CI, 'GitHub', ('push o PR',), s=60)
    b += node(400, 845, 'play', CI, 'Actions · CI', ('tipos · lint · pruebas · E2E',), s=60)
    b += node(690, 845, 'play', CI, 'Actions · Deploy dev', ('merge a dev · build por SHA',), s=60)
    b += node(980, 845, 'registry', CI, 'GHCR', ('backend y nginx :SHA',), s=60)
    b += node(1300, 845, 'terminal', CI, 'SSH · desplegar.sh', ('pull · migraciones · up · health-check',), s=60)
    b += arrow([(165, 845), (365, 845)], CI, 7)
    b += arrow([(435, 845), (655, 845)], CI, 8)
    b += arrow([(725, 845), (945, 845)], CI)
    b += arrow([(1015, 845), (1265, 845)], CI)
    b += arrow([(1300, 812), (1300, 742)], CI, 9)
    b += legend([
        (1, 'El usuario resuelve el dominio en DuckDNS'),
        (2, 'HTTPS al droplet; ufw solo abre 22, 80 y 443'),
        (3, 'nginx sirve las webs y pasa /api/ y /pagos/ al backend'),
        (4, 'El backend usa MySQL por la red interna de Docker'),
        (5, 'Webpay, correo por Brevo e IA (con clave), salientes'),
        (6, 'certbot renueva el certificado (Let\'s Encrypt)'),
        (7, 'Cada push a dev-* y cada PR corre el CI completo'),
        (8, 'Merge a dev: imágenes por SHA publicadas en GHCR'),
        (9, 'SSH: desplegar.sh baja las imágenes y las levanta'),
        (None, 'Línea punteada: Redis (KAN-237), apagado por defecto'),
        (None, 'Costo: ~US$7 al mes (droplet US$6 + IVA)'),
        (None, 'Estado de QA tras el deploy del 11-12-2026 (53049e9)'),
    ], 968)
    return svg(b, 'Cotizapp · Infraestructura actual (QA)', 'Ambiente de QA y desarrollo: un droplet con Docker Compose. Adecuado para validar el producto; no es producción.')

# ---------------------------------------------------------------- 2. objetivo
def objetivo():
    b = ''
    b += box(30, 150, 200, 440, 'Usuarios', INK)
    b += node(130, 250, 'browser', INK, 'Navegador', ('ecommerce y admin',))
    b += node(130, 440, 'phone', INK, 'App Android', ('misma API',))
    b += node(335, 330, 'cloudshield', EXT, 'Cloudflare', ('DNS · WAF · TLS', 'dominio propio'))
    b += box(440, 120, 1060, 640, 'DigitalOcean · NYC1', DO, fill='#F5F9FF')
    # Static Sites
    b += box(460, 395, 250, 215, 'Static Sites', DO, fill='#fff')
    b += node(585, 480, 'page', DO, 'ecommerce y admin', ('Angular compilado', 'con CDN'))
    # App Platform
    b += box(730, 160, 420, 440, 'App Platform', DO, fill='#fff')
    b += icon(1118, 186, 'key', DO, 30)
    b += text(1096, 192, 'secretos cifrados', 14, color=MUT, anchor='end')
    for k in (2, 1):
        b += f'<rect x="{870 - 38 + 10 * k}" y="{300 - 38 - 10 * k}" width="76" height="76" rx="15" fill="{DO}" opacity="{0.35 if k == 2 else 0.6}"/>'
    b += node(870, 300, 'code', DO, 'Backend · servicio web', ('imagen Docker de GHCR o DOCR', 'autoscaling: min 2 – max N'))
    b += node(870, 480, 'gear', DO, 'Worker', ('misma imagen, otro comando',), s=64)
    # VPC
    b += box(1170, 160, 310, 440, 'VPC privada', DO, dashed=True, fill='#fff')
    b += icon(1270, 290, 'db', DO, 64) + icon(1380, 290, 'db', DO, 64, dashed=True)
    b += arrow([(1302, 290), (1345, 290)], DO, dashed=True)
    b += text(1325, 349, 'MySQL administrado', 19, 'bold') + text(1325, 369, 'primario + nodo de reserva', 15, color=MUT) + text(1325, 389, 'trusted sources · respaldos', 15, color=MUT)
    b += node(1325, 480, 'redis', DO, 'Valkey (Redis)', ('colas BullMQ · límite de intentos',), s=64)
    # Spaces y monitoreo
    b += node(1080, 660, 'bucket', DO, 'Spaces + CDN', ('imágenes y documentos',), s=60)
    b += node(585, 660, 'chart', DO, 'DO Monitoring', ('métricas y alertas',), s=60)
    # Externos
    b += box(1520, 120, 370, 370, 'Servicios externos', EXT, fill='#F3FAF9')
    b += node_side(1565, 190, 'card', EXT, 'Transbank Webpay Plus', ('producción',), s=50)
    b += node_side(1565, 265, 'wallet', EXT, 'PayPal', ('cobra en USD',), s=50)
    b += node_side(1565, 340, 'mail', EXT, 'Proveedor SMTP', ('dominio propio verificado',), s=50)
    b += node_side(1565, 415, 'spark', EXT, 'API de Anthropic', ('lista de precios con IA',), s=50)
    b += box(1520, 510, 370, 250, 'Observabilidad externa', EXT, fill='#F3FAF9')
    b += node_side(1565, 575, 'pulse', EXT, 'Monitor de disponibilidad', ('Better Stack o Uptime Kuma',), s=50)
    b += node_side(1565, 645, 'logs', EXT, 'Logs centralizados', ('Grafana Cloud (Loki)',), s=50)
    b += node_side(1565, 715, 'bug', EXT, 'Sentry', ('errores con su traza',), s=50)
    # flechas
    b += arrow([(170, 250), (295, 305)], INK, 1, at=0.45)
    b += arrow([(170, 440), (295, 355)], INK)
    b += arrow([(373, 352), (425, 352), (425, 480), (545, 480)], EXT, 2, at=0.5)
    b += arrow([(373, 300), (830, 300)], EXT, 3, at=0.4)
    b += arrow([(908, 280), (1238, 280)], DO, 4, at=0.5)
    b += arrow([(908, 320), (1291, 460)], DO, 5, at=0.55)
    b += arrow([(1293, 495), (902, 495)], DO, 6, at=0.6)
    b += arrow([(840, 262), (840, 222), (1520, 222)], EXT, 7, at=0.72)
    b += arrow([(1080, 600), (1080, 630)], DO, 8, at=0.5)
    # CI/CD
    b += box(30, 775, 1470, 160, 'CI/CD · GitHub', CI, fill='#F6F7F8')
    b += node(130, 845, 'branch', CI, 'GitHub', ('push, PR o tag',), s=60)
    b += node(390, 845, 'play', CI, 'Actions · CI', ('checks obligatorios · escaneo',), s=60)
    b += node(650, 845, 'approve', CI, 'Aprobación manual', ('GitHub Environments',), s=60)
    b += node(870, 845, 'registry', CI, 'GHCR o DOCR', ('imagen por SHA',), s=60)
    b += arrow([(165, 845), (355, 845)], CI, 9)
    b += arrow([(425, 845), (615, 845)], CI, 10)
    b += arrow([(685, 845), (835, 845)], CI)
    b += arrow([(870, 812), (870, 600)], CI, 11, at=0.82)
    b += legend([
        (1, 'Usuarios a Cloudflare: DNS, WAF, TLS y caché'),
        (2, 'Las webs se sirven como Static Sites con CDN'),
        (3, '/api/ va al backend, con min 2 – max N instancias'),
        (4, 'MySQL administrado, solo en la red privada'),
        (5, 'El backend encola trabajos en Valkey'),
        (6, 'El worker consume la cola (correos, webhooks)'),
        (7, 'Pagos, correo e IA por HTTPS salientes'),
        (8, 'Imágenes y documentos en Spaces, servidos por CDN'),
        (9, 'Push y PR: CI con checks obligatorios'),
        (10, 'Producción: tag o release con aprobación manual'),
        (11, 'App Platform despliega la imagen aprobada'),
        (None, 'Plan, no implementado. Estimación al 11-12-2026: ~US$70 a US$150 al mes (hoy ~US$7)'),
    ], 968)
    return svg(b, 'Cotizapp · Infraestructura objetivo (producción)', 'Plan de docs/arquitectura/INFRA-OBJETIVO.md: nada de esto está creado ni contratado.')

# ---------------------------------------------------------------- 3. CI/CD
def cicd():
    b = ''
    # Carril CI
    b += box(30, 125, 1860, 300, 'CI · .github/workflows/ci.yml · en cada push a dev-* y en cada PR a main o a dev', CI, fill='#F6F7F8')
    b += node(140, 265, 'branch', CI, 'push o PR', ('dev-* · main · dev',))
    filas = [(190, 'play', 'Job Node', 'check-types · lint · test · build, con Turborepo en todo el monorepo', False),
             (275, 'db', 'Job E2E', 'MySQL 8.4 + migraciones + seed · backend con pasarela simulada · Newman', False),
             (360, 'phone', 'Job Flutter', 'flutter analyze · flutter test · solo si cambió apps/mobile', True)]
    for y, k, t, d, punteado in filas:
        b += icon(640, y, k, CI, 56, dashed=punteado)
        b += text(684, y - 4, t, 18, 'bold', anchor='start') + text(684, y + 17, d, 15, color=MUT, anchor='start')
        b += arrow([(330, y), (606, y)], CI)
        b += f'<path d="M1300,{y} L1500,{y}" stroke="{CI}" stroke-width="2.6" fill="none"/>'
    b += f'<path d="M178,265 L330,265 M330,190 L330,360 M1500,190 L1500,360" stroke="{CI}" stroke-width="2.6" fill="none"/>'
    b += badge(255, 265, 1)
    b += text(470, 407, 'en paralelo', 15, color=MUT)
    b += arrow([(1500, 275), (1680, 275)], CI)
    b += node(1720, 275, 'check', CI, 'CI en verde', ('requisito del equipo', 'para hacer merge'))
    # Carril CD
    b += box(30, 445, 1860, 330, 'CD · .github/workflows/deploy-dev.yml · al hacer merge de main a dev', DO, fill='#F5F9FF')
    b += node(140, 575, 'branch', CI, 'merge a dev', ('PR main → dev',))
    b += node(400, 575, 'play', CI, 'Build de imágenes', ('backend y nginx', 'tag :SHA y :dev'))
    b += node(660, 575, 'registry', CI, 'GHCR', ('ghcr.io · por SHA',))
    b += node(920, 575, 'terminal', DO, 'SSH al droplet', ('llave dedicada', 'known_hosts fijo'))
    b += arrow([(178, 575), (362, 575)], CI, 2)
    b += arrow([(438, 575), (622, 575)], CI, 3)
    b += arrow([(698, 575), (882, 575)], DO, 4)
    # pasos de desplegar.sh
    b += box(1040, 485, 830, 270, 'desplegar.sh en el droplet', DO, dashed=True, fill='#fff')
    pasos = [('pull', 'imágenes del SHA'), ('migraciones', 'contenedor de una vez'), ('up --wait', 'stack nuevo'),
             ('health-check', 'HTTPS /api'), ('humo', 'retorno de pago 303')]
    for i, (t, d) in enumerate(pasos):
        x = 1120 + i * 165
        b += f'<rect x="{x - 66}" y="545" width="132" height="62" rx="10" fill="{DO}"/>'
        b += text(x, 582, t, 18, 'bold', '#fff')
        b += text(x, 632, d, 15, color=MUT)
        if i < len(pasos) - 1:
            b += arrow([(x + 66, 576), (x + 99, 576)], DO)
    b += arrow([(958, 575), (1054, 576)], DO, 5)
    b += text(1455, 680, 'Si una migración falla, el script se detiene y sigue atendiendo la versión anterior.', 16, anchor='middle')
    b += text(1455, 706, 'Si falla el health-check o el humo, el deploy queda en rojo.', 16, anchor='middle')
    b += text(1455, 732, 'Las migraciones solo van hacia adelante y revisan el historial antes de aplicar.', 15, color=MUT, anchor='middle')
    # Rollback
    b += box(30, 795, 1860, 150, 'Rollback · workflow_dispatch en deploy-dev.yml', CI, fill='#F6F7F8')
    b += node(140, 860, 'play', CI, 'Run workflow', ('con el SHA anterior',), s=56)
    b += node(520, 860, 'registry', CI, 'Imágenes ya en GHCR', ('sin build',), s=56)
    b += node(920, 860, 'terminal', DO, 'desplegar.sh', ('--sin-migraciones',), s=56)
    b += node(1320, 860, 'check', DO, 'Misma verificación', ('health-check y humo',), s=56)
    b += arrow([(170, 860), (490, 860)], CI, 6)
    b += arrow([(550, 860), (890, 860)], DO)
    b += arrow([(950, 860), (1290, 860)], DO)
    b += legend([
        (1, 'Push o PR dispara tipos, lint, pruebas, build, E2E y Flutter'),
        (2, 'El merge a dev construye las imágenes de backend y nginx'),
        (3, 'Se publican en GHCR con el SHA del commit'),
        (4, 'GitHub Actions entra por SSH al droplet de QA'),
        (5, 'desplegar.sh: pull, migraciones, up, health-check y humo'),
        (6, 'Rollback: mismas verificaciones, sin build ni migraciones'),
        (None, 'Hoy dev despliega a QA, no a producción'),
        (None, 'main y dev no tienen checks obligatorios en GitHub'),
        (None, 'Verificado en .github/workflows/ e infra/deploy/ el 11-12-2026'),
    ], 985)
    return svg(b, 'Cotizapp · CI/CD hoy', 'Qué corre en cada evento de Git, según los workflows del repositorio.')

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
