"""Gráfico de la proyección (KAN-205) para la presentación. Ver proyeccion_modelo.py."""
import sys, html, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from proyeccion_modelo import proyectar, ESC
R = [proyectar(e) for e in range(3)]
W, H = 1600, 900
m = dict(l=150, r=230, t=200, b=100)
vals = [f["acum"] for r in R for f in r["filas"]]
lo, hi = -45e6, 75e6
X = lambda mes: m["l"] + (mes - 1) * (W - m["l"] - m["r"]) / 35
Y = lambda v: m["t"] + (hi - v) * (H - m["t"] - m["b"]) / (hi - lo)
COL = {"pesimista": "#f47230", "base": "#257de0", "optimista": "#00b894"}
INK, INK2, GRID = "#1f2328", "#5b6470", "#e6e8eb"
etiquetas = []
s = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Manrope, Inter, Helvetica, Arial, sans-serif">',
     f'<rect width="{W}" height="{H}" fill="#ffffff"/>']
b = R[1]
s.append(f'<text x="{m["l"]}" y="78" font-size="40" font-weight="800" fill="{INK}">Escenario base: la inversión se recupera en el mes {b["beAc"]}</text>')
s.append(f'<text x="{m["l"]}" y="122" font-size="24" fill="{INK2}">Resultado acumulado de Cotizapp en 36 meses, en millones de pesos (netos de IVA, antes de impuesto a la renta).</text>')
s.append(f'<text x="{m["l"]}" y="156" font-size="22" fill="{INK2}">Supuestos propuestos, por validar con el equipo · KAN-205</text>')
for v in range(-0, 440_000_001, 100_000_000):
    pass
for v in [-40e6, -20e6, 0, 20e6, 40e6, 60e6]:
    s.append(f'<line x1="{m["l"]}" x2="{W-m["r"]}" y1="{Y(v):.1f}" y2="{Y(v):.1f}" stroke="{"#9aa3ad" if v==0 else GRID}" stroke-width="{2 if v==0 else 1}"/>')
    s.append(f'<text x="{m["l"]-16}" y="{Y(v)+8:.1f}" font-size="22" text-anchor="end" fill="{INK2}">{("−" if v<0 else "") + "$" + str(abs(int(v/1e6))) + " M" if v else "$0"}</text>')
for mes in [1, 6, 12, 18, 24, 30, 36]:
    s.append(f'<text x="{X(mes):.1f}" y="{H-m["b"]+40}" font-size="22" text-anchor="middle" fill="{INK2}">mes {mes}</text>')
# zona de pérdida: sombreado suave bajo cero
s.append(f'<rect x="{m["l"]}" y="{Y(0):.1f}" width="{W-m["l"]-m["r"]}" height="{Y(lo)-Y(0):.1f}" fill="#f6f7f8"/>')
s.append(f'<line x1="{m["l"]}" x2="{W-m["r"]}" y1="{Y(0):.1f}" y2="{Y(0):.1f}" stroke="#9aa3ad" stroke-width="2"/>')
s.append(f'<defs><clipPath id="area"><rect x="{m["l"]}" y="{m["t"]-10}" width="{W-m["l"]-m["r"]+12}" height="{H-m["t"]-m["b"]+10}"/></clipPath></defs>')
s.append('<g clip-path="url(#area)">')
for e in (0, 2, 1):  # base al final, encima
    n = ESC[e]; r = R[e]
    d = " ".join(f'{"M" if i==0 else "L"}{X(f["m"]):.1f},{Y(f["acum"]):.1f}' for i, f in enumerate(r["filas"]))
    s.append(f'<path d="{d}" fill="none" stroke="#ffffff" stroke-width="{7 if e==1 else 6}" stroke-linejoin="round"/>')
    s.append(f'<path d="{d}" fill="none" stroke="{COL[n]}" stroke-width="{3.5 if e==1 else 2.5}" stroke-linejoin="round" stroke-linecap="round"/>')
    fin = r["filas"][-1]["acum"]
    if n == "optimista":
        sal = next(f for f in r["filas"] if f["acum"] > hi)
        etiquetas.append(f'<text x="{X(sal["m"])+14:.1f}" y="{m["t"]+14:.1f}" font-size="22" font-weight="700" fill="{INK}">Optimista ↑</text><text x="{X(sal["m"])+14:.1f}" y="{m["t"]+40:.1f}" font-size="20" fill="{INK2}">sigue subiendo: ${fin/1e6:.0f} M en el mes 36</text>')
        continue
    ly = Y(fin) + 8
    if n == "pesimista": ly = Y(fin) + 2
    if n == "base": ly = Y(fin) + 2
    etiquetas.append(f'<circle cx="{X(36):.1f}" cy="{Y(fin):.1f}" r="6" fill="{COL[n]}" stroke="#fff" stroke-width="2"/>')
    val = f'{"−" if fin<0 else ""}${abs(fin)/1e6:.0f} M'.replace(".", ",")
    etiquetas.append(f'<text x="{X(36)+16:.1f}" y="{ly:.1f}" font-size="22" font-weight="700" fill="{INK}">{n.capitalize()}</text>')
    etiquetas.append(f'<text x="{X(36)+16:.1f}" y="{ly+26:.1f}" font-size="20" fill="{INK2}">{val}</text>')
s.append("</g>"); s.extend(etiquetas)
# punto de recuperación e inversión máxima del base
p = b["filas"][b["beAc"]-1]
s.append(f'<circle cx="{X(p["m"]):.1f}" cy="{Y(p["acum"]):.1f}" r="9" fill="{COL["base"]}" stroke="#fff" stroke-width="3"/>')
s.append(f'<text x="{X(p["m"])-14:.1f}" y="{Y(p["acum"])-24:.1f}" font-size="22" font-weight="700" text-anchor="end" fill="{INK}" paint-order="stroke" stroke="#ffffff" stroke-width="8" stroke-linejoin="round">Recupera la inversión: mes {p["m"]}</text>')
lowp = min(b["filas"], key=lambda f: f["acum"])
s.append(f'<circle cx="{X(lowp["m"]):.1f}" cy="{Y(lowp["acum"]):.1f}" r="7" fill="{COL["base"]}" stroke="#fff" stroke-width="2"/>')
s.append(f'<text x="{X(lowp["m"]):.1f}" y="{Y(lowp["acum"])-22:.1f}" font-size="22" font-weight="700" text-anchor="middle" fill="{INK}" paint-order="stroke" stroke="#f6f7f8" stroke-width="8" stroke-linejoin="round">Inversión máxima ≈ ${-lowp["acum"]/1e6:.1f} M (mes {lowp["m"]})</text>'.replace(".", ",", 1) if False else
         f'<text x="{X(lowp["m"]):.1f}" y="{Y(lowp["acum"])-30:.1f}" font-size="22" font-weight="700" text-anchor="middle" fill="{INK}" paint-order="stroke" stroke="#f6f7f8" stroke-width="8" stroke-linejoin="round">Inversión máxima ≈ ${str(round(-lowp["acum"]/1e6,1)).replace(".", ",")} M (mes {lowp["m"]})</text>')
s.append(f'<text x="{m["l"]}" y="{H-14}" font-size="18" fill="{INK2}">Comisión 8 % + IVA (6 meses gratis por proveedor nuevo) · Premium $29.990 y Empresa $59.990 + IVA · Webpay a cargo de Cotizapp · sueldos $1,5 M</text>')
s.append("</svg>")
open(sys.argv[1] if len(sys.argv) > 1 else "/tmp/proyeccion-de-ganancias.html", "w").write(f'<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{{margin:0}}</style></head><body>{"".join(s)}</body></html>')
print("ok")
