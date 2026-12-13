"""Dibuja la carta Gantt (KAN-207) en HTML desde la hoja Tareas del Excel.

Uso, desde Proyecto/docs/epicas/:
    python3 generar_gantt.py GANTT-COTIZAPP.xlsx /tmp/gantt.html [AAAA-MM-DD]
    google-chrome --headless --hide-scrollbars --window-size=1500,4000 \
        --screenshot=GANTT-COTIZAPP.png /tmp/gantt.html   # recortar el blanco de abajo
    google-chrome --headless --no-pdf-header-footer \
        --print-to-pdf=GANTT-COTIZAPP.pdf /tmp/gantt.html

Las barras, estados y fechas salen del Excel. Lo de abajo se edita a mano.
"""
import sys, zipfile, re, html, datetime as dt

TICKETS, EPICAS, COMMITS = 167, 7, 235   # Jira al 11-12 (sin épicas) y git rev-list --count dev-smy
DESGLOSE = "115 finalizados, 16 en revisión, 9 en curso y 27 por hacer"   # Jira al 11-12
NOTA_FASE3 = ("Lo implementado del 08 al 11-12 está desplegado en QA (deploys del 10-12 y del 11-12, 53049e9); "
              "en Jira figura en revisión hasta el ensayo. El 11-12 se repartieron KAN-226 y KAN-238 a KAN-258 entre "
              "Benjamín y Sebastián, y KAN-237 (colas con Redis) se integra después de la presentación.")

xlsx, salida = sys.argv[1], sys.argv[2]
z = zipfile.ZipFile(xlsx)
sx = z.read("xl/sharedStrings.xml").decode()
SS = [html.unescape("".join(re.findall(r"<t[^>]*>(.*?)</t>", si, re.S))) for si in re.findall(r"<si>(.*?)</si>", sx, re.S)]
x = z.read("xl/worksheets/sheet1.xml").decode()
def fecha(n): return dt.date(1899, 12, 30) + dt.timedelta(days=int(float(n)))
filas = []
for r, cuerpo in re.findall(r'<row r="(\d+)"[^>]*>(.*?)</row>', x, re.S):
    c = {}
    for col, attrs, inner in re.findall(r'<c r="([A-Z]+)\d+"([^>]*?)(?:/>|>(.*?)</c>)', cuerpo, re.S):
        v = re.search(r"<v>(.*?)</v>", inner or "")
        if v: c[col] = SS[int(v.group(1))] if 't="s"' in attrs else v.group(1)
    if c.get("A") in ("Fase 1", "Fase 2", "Fase 3", "Hito") and "E" in c:
        filas.append(dict(fase=c["A"], tarea=c.get("B", ""), ticket=c.get("C", ""), resp=c.get("D", ""),
                          ini=fecha(c["E"]), fin=fecha(c["F"]), estado=c.get("H", ""), nota=c.get("I", "")))

HOY = dt.date.fromisoformat(sys.argv[3]) if len(sys.argv) > 3 else dt.date.today()
MES = "ene feb mar abr may jun jul ago sep oct nov dic".split()
DIA = "lun mar mié jue vie sáb dom".split()
MESES_L = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split()
def corto(d): return f"{d.day} {MES[d.month-1]}"
def diad(d): return f"{DIA[d.weekday()]} {d.day}"
E = html.escape

CLASE = {"Realizado": "real", "En revisión": "entr", "En curso": "curso", "Por hacer": "hacer", "En pausa": "pausa"}

def grafico(grupos, d0, d1, ticks, etq_tick, etiqueta_barra, hitos, centrar=False):
    ancho_lbl, ancho = 340, 1020
    dias = (d1 - d0).days
    def px(d): return (d - d0).days / dias * ancho
    out = [f'<div class="chart"><div class="eje" style="margin-left:{ancho_lbl}px;width:{ancho}px">']
    for t in ticks:
        out.append(f'<span class="tick" style="left:{px(t) + ((ancho / dias) / 2 if centrar else 0):.1f}px">{etq_tick(t)}</span>')
    hx = px(HOY) + (ancho / dias) / 2
    out.append(f'<span class="tick hoyt" style="left:{hx:.1f}px">hoy</span></div>')
    out.append(f'<div class="cuerpo"><div class="hoy" style="left:{ancho_lbl + hx:.1f}px"></div>')
    for t in ticks:
        out.append(f'<div class="grid" style="left:{ancho_lbl + px(t):.1f}px"></div>')
    for titulo, items in grupos:
        out.append(f'<div class="grupo">{E(titulo)}</div>')
        for f in items:
            sub = " · ".join(p for p in (f["resp"] if f["fase"] != "Fase 3" or f["resp"] not in ("Samuel Alarcón", "") else "", f["ticket"]) if p)
            if f.get("sub"): sub = f["sub"]
            x0, x1 = px(f["ini"]), px(f["fin"] + dt.timedelta(days=1))
            out.append(f'<div class="fila"><div class="lbl" style="width:{ancho_lbl}px"><b>{E(f["tarea"])}</b><small>{E(sub)}</small></div>'
                       f'<div class="pista" style="width:{ancho}px"><div class="barra {CLASE.get(f["estado"], "hacer")}" style="left:{x0:.1f}px;width:{max(x1-x0, 6):.1f}px"></div>'
                       + (f'<span class="txt" style="left:{x1 + 6:.1f}px">{E(etiqueta_barra(f))}</span>' if x1 < ancho - 110 else f'<span class="txt" style="right:{ancho - x0 + 6:.1f}px">{E(etiqueta_barra(f))}</span>')
                       + '</div></div>')
    out.append(f'<div class="fila"><div class="lbl hitos" style="width:{ancho_lbl}px">Hitos</div><div class="pista" style="width:{ancho}px">')
    for h in hitos:
        if d0 <= h["ini"] <= d1:
            out.append(f'<div class="rombo" style="left:{px(h["ini"]) + (ancho/dias)/2 - 6:.1f}px" title="{E(h["tarea"])}"></div>')
    out.append("</div></div></div></div>")
    return "".join(out)

def rango(f): return corto(f["ini"]) if f["ini"] == f["fin"] else f"{corto(f['ini'])} → {corto(f['fin'])}"
def rango_d(f): return diad(f["ini"]) if f["ini"] == f["fin"] else f"{diad(f['ini'])} → {diad(f['fin'])}"

hitos = [f for f in filas if f["fase"] == "Hito"]
f1 = [f for f in filas if f["fase"] == "Fase 1"]
f2 = [f for f in filas if f["fase"] == "Fase 2"]
f3 = [f for f in filas if f["fase"] == "Fase 3"]
resumen3 = dict(fase="Fase 3", tarea="Negocio, correcciones y presentación", ticket="", resp="",
                sub="KAN-202 · KAN-203 · detalle abajo", ini=min(f["ini"] for f in f3), fin=max(f["fin"] for f in f3), estado="En curso")
semanas = [dt.date(2026, 9, 7) + dt.timedelta(weeks=2 * i) for i in range(8)]
g1 = grafico([("Fase 1 · diseño y gestión", f1), ("Fase 2 · construcción", f2), ("Fase 3 · feedback y presentación", [resumen3])],
             dt.date(2026, 8, 31), dt.date(2026, 12, 20), semanas, corto, rango, hitos)

def tk(f): return f["ticket"]
GRUPOS3 = [
    ("Planificación", ["KAN-202 · KAN-203", "KAN-207"]),
    ("Modelo de negocio (KAN-202)", ["KAN-219", "KAN-204", "KAN-205", "KAN-206"]),
    ("Feedback de Fase 2 y app móvil (KAN-87, KAN-88)", ["KAN-201", "KAN-218", "KAN-212", "KAN-213", "KAN-215", "KAN-216", "KAN-214"]),
    ("Pagos, plataforma y seguridad (KAN-88)", ["KAN-148", "KAN-217", "KAN-220", "KAN-221", "KAN-222", "KAN-223", "KAN-224", "KAN-160 · KAN-162 · KAN-163"]),
    ("Incorporación de proveedores (KAN-87, KAN-88)", ["KAN-227", "KAN-228", "KAN-229", "KAN-230"]),
    ("Funciones nuevas en QA y colas (KAN-88)", ["KAN-233 a 236", "KAN-237"]),
    ("Reparto del 11-12, para después de la presentación", ["KAN-238 a 241, 245 a 251", "KAN-226, 242 a 244, 252 a 258"]),
    ("Puesta en marcha y documentación (KAN-203)", ["KAN-225", "KAN-165", "KAN-208", "KAN-211", "KAN-209", "KAN-210"]),
]
por_ticket = {tk(f): f for f in f3}
usados = [t for _, ts in GRUPOS3 for t in ts]
faltan = [t for t in por_ticket if t not in usados]
assert not faltan, f"tickets sin grupo: {faltan}"
dias3 = [dt.date(2026, 12, 5) + dt.timedelta(days=i) for i in range(15)]
g3 = grafico([(t, [por_ticket[k] for k in ts]) for t, ts in GRUPOS3], dt.date(2026, 12, 5), dt.date(2026, 12, 20),
             dias3, diad, rango_d, hitos, centrar=True)

hitos_lista = "".join(f'<div class="hi"><b>{h["ini"].day}-{h["ini"].month:02d}</b> {E(h["tarea"])}</div>' for h in hitos)
n3 = len(f3)
cuenta = {e: sum(1 for f in f3 if f["estado"] == e) for e in CLASE}
leyenda = ('<div class="ley"><span><i class="barra real"></i>Realizado</span><span><i class="barra entr"></i>En revisión: falta revisión o merge</span>'
           '<span><i class="barra curso"></i>En curso</span><span><i class="barra hacer"></i>Por hacer</span><span><i class="barra pausa"></i>En pausa</span>'
           '<span><i class="rombo l"></i>Hito</span></div>')

doc = f"""<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><style>
@page {{ size: 400mm 590mm; margin: 0; }}
* {{ box-sizing: border-box; }}
body {{ margin: 0; padding: 36px 70px 40px; width: 1500px; font-family: 'Manrope','Inter','Helvetica Neue',Arial,sans-serif; color: #12384a; background: #fff; }}
.kicker {{ color: #0e7c7b; font-weight: 700; font-size: 13px; }}
h1 {{ font-size: 38px; line-height: 1.12; margin: 10px 0 10px; max-width: 760px; color: #0f3b4f; }}
.intro {{ color: #3d5866; font-size: 15px; max-width: 800px; line-height: 1.5; }}
.stats {{ display: flex; gap: 26px; margin: 26px 0 40px; }}
.stat {{ flex: 1; border-top: 2px solid #0e7c7b; padding-top: 14px; }}
.stat b {{ display: block; font-size: 27px; color: #0f3b4f; }} .stat span {{ font-size: 12.5px; color: #3d5866; }}
h2 {{ font-size: 25px; margin: 10px 0 4px; color: #0f3b4f; }}
.bajada {{ color: #3d5866; font-size: 13.5px; margin-bottom: 14px; }}
.chart {{ background: #f3f8f8; border: 1px solid #dbe8e9; border-radius: 10px; padding: 14px 0 10px; }}
.eje {{ position: relative; height: 30px; }}
.tick {{ position: absolute; transform: translateX(-50%); font-size: 12px; color: #3d5866; top: 10px; white-space: nowrap; }}
.hoyt {{ color: #9b1c1c; font-weight: 700; top: -4px; }}
.cuerpo {{ position: relative; }}
.grid {{ position: absolute; top: 0; bottom: 0; width: 1px; background: #e1eced; }}
.hoy {{ position: absolute; top: -4px; bottom: 0; width: 2px; background: #a02323; z-index: 3; }}
.grupo {{ font-weight: 800; font-size: 14px; padding: 14px 0 4px 14px; color: #0f3b4f; position: relative; z-index: 2; }}
section {{ break-inside: avoid; }}
.fila {{ display: flex; align-items: center; min-height: 46px; position: relative; z-index: 2; }}
.lbl {{ padding: 0 12px 0 14px; font-size: 13.5px; line-height: 1.25; }}
.lbl b {{ font-weight: 600; display: block; }} .lbl small {{ color: #5b7380; font-size: 12px; }}
.lbl.hitos {{ color: #b8650f; font-weight: 800; }}
.pista {{ position: relative; height: 30px; }}
.barra {{ position: absolute; top: 6px; height: 18px; border-radius: 4px; }}
.txt {{ position: absolute; top: 6px; font-size: 12px; color: #3d5866; white-space: nowrap; }}
.real {{ background: #0f3b4f; }}
.entr {{ background: #0e7c7b; }}
.curso {{ background: repeating-linear-gradient(45deg, #0e7c7b 0 6px, #79c3bf 6px 12px); }}
.hacer {{ background: #cfe6e6; border: 1.5px solid #0e7c7b; }}
.pausa {{ background: #f6ead2; border: 1.5px dashed #b8892f; }}
.rombo {{ position: absolute; top: 9px; width: 12px; height: 12px; background: #c0711b; transform: rotate(45deg); }}
.hilist {{ display: flex; flex-wrap: wrap; gap: 8px 30px; margin: 14px 0 34px; font-size: 13px; }}
.hi {{ width: 260px; }} .hi b {{ color: #c0711b; margin-right: 6px; }}
.ley {{ display: flex; gap: 26px; font-size: 13px; margin: 14px 0 10px; align-items: center; }}
.ley span {{ display: flex; align-items: center; gap: 8px; }}
.ley .barra {{ position: static; display: inline-block; width: 30px; height: 14px; }}
.ley .rombo.l {{ position: static; display: inline-block; }}
.pie {{ font-size: 12px; color: #3d5866; max-width: 900px; line-height: 1.5; margin-top: 8px; }}
.pie code {{ background: #eef3f4; padding: 0 3px; border-radius: 3px; }}
</style></head><body>
<div class="kicker">Cotizapp · Proyecto de Título APT · KAN-207 · actualizado el {HOY.day} de {MESES_L[HOY.month-1]} de {HOY.year}</div>
<h1>De la idea a la comisión en 13 semanas: dos fases realizadas y la última semana en marcha</h1>
<div class="intro">Fase 1 y Fase 2 muestran lo que realmente se hizo, fechado con el historial de git y la bitácora del repo. Fase 3 muestra, día a día, lo hecho y lo que falta hasta la presentación ante la comisión del sábado 12 de diciembre, y lo asignado al equipo para después.</div>
<div class="stats">
 <div class="stat"><b>12-09 → 12-12</b><span>duración del proyecto</span></div>
 <div class="stat"><b>{TICKETS}</b><span>tickets en Jira (KAN), en {EPICAS} épicas: {DESGLOSE}</span></div>
 <div class="stat"><b>{COMMITS}</b><span>commits entre septiembre y diciembre</span></div>
 <div class="stat"><b>{n3}</b><span>tareas de Fase 3: {cuenta['Realizado'] + cuenta['En revisión']} listas, {cuenta['En curso']} en curso, {cuenta['Por hacer']} por hacer, {cuenta['En pausa']} en pausa</span></div>
</div>
<section><h2>Todo el proyecto, por semana</h2>
<div class="bajada">Barras oscuras: trabajo realizado (primer y último commit de cada frente). Rombos: hitos. La línea roja marca hoy.</div>
{g1}
<div class="hilist">{hitos_lista}</div></section>
<section><h2>Fase 3, día a día hasta la presentación y la semana siguiente</h2>
<div class="bajada">{E(NOTA_FASE3)}</div>
{g3}
{leyenda}</section>
<div class="pie">Fuentes: historial de git del repositorio (12-09 a {HOY:%d-%m-%Y}), bitácora <code>Proyecto/docs/cambios/</code> y Jira del proyecto KAN (al {HOY:%d-%m-%Y}). Las fechas de cierre de Jira no se usan para Fase 1 y 2 porque muchos tickets se cerraron juntos el 05-12. Los datos salen de la hoja Tareas de GANTT-COTIZAPP.xlsx.</div>
</body></html>"""
open(salida, "w").write(doc)
print("ok", len(filas), "filas;", cuenta)
