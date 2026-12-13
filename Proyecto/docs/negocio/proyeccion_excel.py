"""Genera PROYECCION-DE-GANANCIAS.xlsx (KAN-205) con fórmulas y gráfico.

Hojas:
  Supuestos  - celdas azules editables (los mismos valores de SUP en
               proyeccion_modelo.py) y dos interruptores.
  Mes a mes  - 36 meses x 3 escenarios, todo con fórmulas que leen Supuestos.
  Resumen    - punto de equilibrio, inversión máxima, cifras clave y el gráfico
               del resultado acumulado.

Escribe el Office Open XML a mano (no hay openpyxl en el equipo). Los valores
calculados por proyeccion_modelo.py van como caché de cada fórmula, y el libro
pide recalcular al abrirse. Uso, desde docs/negocio/:
    python3 proyeccion_excel.py
"""
import os
import sys
import zipfile
from xml.sax.saxutils import escape

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from proyeccion_modelo import ESC, SUP, proyectar  # noqa: E402

SALIDA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "PROYECCION-DE-GANANCIAS.xlsx")
NOMBRES = ["Pesimista", "Base", "Optimista"]
PREM_GRACIA, COHORTE = False, True  # los mismos de PROYECCION-DE-GANANCIAS.md (planes cobrados desde el mes 1, decidido el 11-12)

# ---------------------------------------------------------------- Supuestos
# (clave en SUP o None para un título de grupo, etiqueta, estilo, motivo)
FILAS_SUP = [
    (None, "Volumen", None, None),
    ("prov1", "Proveedores activos en el mes 1", "n", "QA tiene 8 proveedores de prueba; se parte con los primeros contactos."),
    ("prov12", "Proveedores activos en el mes 12", "n", "Supuesto. No hay cifra pública de distribuidoras de alimentos en la RM."),
    ("prov36", "Proveedores activos en el mes 36", "n", "Supuesto."),
    ("comp1", "Compradores activos en el mes 1", "n", "Clientes que traen los propios proveedores."),
    ("comp12", "Compradores activos en el mes 12", "n", "Base = 0,1 % de los 146.000 almacenes de barrio (Sercotec)."),
    ("comp36", "Compradores activos en el mes 36", "n", "Base = 0,4 % de los almacenes de barrio."),
    ("freq", "Órdenes por comprador al mes", "d", "Un almacén repone cada semana o cada quince días; no todo pasa por Cotizapp."),
    ("ticket", "Ticket promedio por orden, sin despacho ($)", "n", "Base = promedio de las órdenes sintéticas de la base local."),
    ("despacho", "Despacho promedio por orden ($)", "n", "Base local. Lo cobra el proveedor, pero Webpay cobra sobre el total."),
    (None, "Ingresos", None, None),
    ("com", "Comisión por venta (%)", "d", "Decidido el 07-12: 8 % + IVA."),
    ("gracia", "Meses sin comisión", "n", "Decidido el 07-12."),
    ("premPct", "Proveedores con plan premium (%)", "d", "Supuesto, sin referencia pública de conversión."),
    ("premPrecio", "Precio del plan premium, neto ($ al mes)", "n", "Decidido el 07-12: $29.990 + IVA."),
    ("empPct", "Proveedores con plan Empresa (%)", "d", "Supuesto prudente: menos que el premium; sin referencia pública."),
    ("empPrecio", "Precio del plan Empresa, neto ($ al mes)", "n", "Decidido el 11-12: $59.990 + IVA."),
    (None, "Costos", None, None),
    ("credito", "Pagos con tarjeta de crédito (%)", "d", "El resto con débito. Supuesto."),
    ("tc", "Tarifa Webpay crédito (%)", "d", "Comercios nuevos desde el 1-sep-2026 (dos fuentes secundarias; ver COMO-GANA-DINERO.md). La absorbe Cotizapp."),
    ("td", "Tarifa Webpay débito (%)", "d", "Comercios nuevos desde el 1-sep-2026 (dos fuentes secundarias)."),
    ("srv1", "Servidor, meses 1 a 12 (US$ al mes)", "d", "Droplet actual de DigitalOcean."),
    ("srv2", "Servidor desde el mes 13 (US$ al mes)", "d", "Supuesto: subir de plan con el volumen."),
    ("dolar", "Dólar ($)", "n", "SII, dólar observado del 1-dic-2026."),
    ("dominio", "Dominio .cl ($ al año)", "n", "NIC Chile."),
    ("mkt", "Marketing ($ al mes)", "n", "Pregunta abierta para el equipo."),
    ("sueldos", "Sueldos del equipo ($ al mes, total)", "n", "Pregunta abierta: 3 personas a medio tiempo, $500.000 c/u."),
    ("otros", "Contabilidad y herramientas ($ al mes)", "n", "Supuesto: contador pyme y servicios menores."),
]
FILA_SUP = {}  # clave -> fila en la hoja Supuestos
_f = 5
for clave, *_ in FILAS_SUP:
    if clave:
        FILA_SUP[clave] = _f
    _f += 1
FILA_PREM, FILA_COH = _f + 1, _f + 2  # interruptores

# ------------------------------------------------------------------ estilos
# índices de cellXfs
TITULO, SUBT, CAB, GRUPO, IN_N, IN_D, MOTIVO, PESOS, ENT, DEC, PESOS_B, TXT_B, IN_SW, TXT = range(14)
STYLES = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0;\\-&quot;$&quot;#,##0"/><numFmt numFmtId="165" formatCode="#,##0.00"/></numFmts>
<fonts count="5">
<font><sz val="11"/><color rgb="FF0E2433"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="16"/><color rgb="FF0B3C5D"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><color rgb="FF0E2433"/><name val="Calibri"/><family val="2"/></font>
<font><sz val="10"/><color rgb="FF3E5A66"/><name val="Calibri"/><family val="2"/></font>
<font><sz val="11"/><color rgb="FF1F4E9E"/><name val="Calibri"/><family val="2"/></font>
</fonts>
<fills count="5">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFD7ECEA"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFE8F1FB"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF2F4F5"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>
<border><left/><right/><top/><bottom style="thin"><color rgb="FFC3E1DE"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="14">
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
<xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="3" fontId="4" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="165" fontId="4" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="164" fontId="2" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
<xf numFmtId="1" fontId="4" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>"""


# ------------------------------------------------------------------- celdas
def col(n):
    s = ""
    while n:
        n, r = divmod(n - 1, 26)
        s = chr(65 + r) + s
    return s


def c_txt(ref, texto, estilo=TXT):
    return f'<c r="{ref}" s="{estilo}" t="inlineStr"><is><t xml:space="preserve">{escape(texto)}</t></is></c>'


def c_num(ref, valor, estilo):
    return f'<c r="{ref}" s="{estilo}"><v>{valor}</v></c>'


def c_fx(ref, formula, cache, estilo):
    if isinstance(cache, str):
        return f'<c r="{ref}" s="{estilo}" t="str"><f>{escape(formula)}</f><v>{escape(cache)}</v></c>'
    return f'<c r="{ref}" s="{estilo}"><f>{escape(formula)}</f><v>{cache}</v></c>'


def hoja(filas, anchos, extra_antes="", extra_despues="", congelar=None):
    cols = "".join(f'<col min="{i}" max="{i}" width="{w}" customWidth="1"/>' for i, w in enumerate(anchos, 1))
    vista = '<sheetView workbookViewId="0">'
    if congelar:
        vista += f'<pane ySplit="{congelar - 1}" topLeftCell="A{congelar}" activePane="bottomLeft" state="frozen"/>'
    vista += "</sheetView>"
    datos = "".join(f'<row r="{r}">{"".join(cs)}</row>' for r, cs in sorted(filas.items()))
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            f'<sheetViews>{vista}</sheetViews><cols>{cols}</cols><sheetData>{datos}</sheetData>'
            f'{extra_antes}<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>'
            f'{extra_despues}</worksheet>')


# --------------------------------------------------------- hoja Supuestos
s1 = {1: [c_txt("A1", "Cotizapp · Proyección de ganancias a 36 meses (KAN-205) · supuestos", TITULO)],
      2: [c_txt("A2", "Edita solo las celdas azules. Las hojas 'Mes a mes' y 'Resumen' se recalculan solas. "
                      "Valores propuestos, por validar con el equipo (docs/negocio/PROYECCION-DE-GANANCIAS.md).", SUBT)],
      4: [c_txt("A4", "Supuesto", CAB), c_txt("B4", "Pesimista", CAB), c_txt("C4", "Base", CAB),
          c_txt("D4", "Optimista", CAB), c_txt("E4", "Motivo o fuente", CAB)]}
r = 5
for clave, etiqueta, tipo, motivo in FILAS_SUP:
    if clave is None:
        s1[r] = [c_txt(f"A{r}", etiqueta, GRUPO)] + [c_txt(f"{x}{r}", "", GRUPO) for x in "BCDE"]
    else:
        est = IN_N if tipo == "n" else IN_D
        s1[r] = [c_txt(f"A{r}", etiqueta)] + [c_num(f"{x}{r}", SUP[clave][i], est) for i, x in enumerate("BCD")] \
            + [c_txt(f"E{r}", motivo, MOTIVO)]
    r += 1
s1[FILA_PREM - 1] = [c_txt(f"A{FILA_PREM - 1}", "Interruptores (1 = sí, 0 = no), valen para los tres escenarios", GRUPO)] \
    + [c_txt(f"{x}{FILA_PREM - 1}", "", GRUPO) for x in "BCDE"]
s1[FILA_PREM] = [c_txt(f"A{FILA_PREM}", "Los planes pagados también son gratis los primeros meses sin comisión"),
                 c_num(f"B{FILA_PREM}", int(PREM_GRACIA), IN_SW),
                 c_txt(f"E{FILA_PREM}", "Decidido el 11-12: no (0). Los planes se cobran desde el día 1; la gracia es solo de la comisión.", MOTIVO)]
s1[FILA_COH] = [c_txt(f"A{FILA_COH}", "Los meses sin comisión corren para cada proveedor nuevo"),
                c_num(f"B{FILA_COH}", int(COHORTE), IN_SW),
                c_txt(f"E{FILA_COH}", "0 = solo los primeros meses desde el lanzamiento.", MOTIVO)]
SW_PREM, SW_COH = f"Supuestos!$B${FILA_PREM}", f"Supuestos!$B${FILA_COH}"
hoja1 = hoja(s1, [46, 13, 13, 13, 70])

# --------------------------------------------------------- hoja Mes a mes
R = [proyectar(e, prem_gracia=PREM_GRACIA, cohorte=COHORTE) for e in range(3)]
CAB2 = ["Escenario", "N.º", "Mes", "Proveedores", "Compradores", "Órdenes", "Ventas (GMV)",
        "Fracción que ya paga comisión", "Ingreso comisión", "Ingreso planes", "Ingreso total",
        "Costo Webpay", "Costos fijos", "Resultado del mes", "Resultado acumulado"]
s2 = {1: [c_txt("A1", "Cotizapp · Proyección mes a mes (KAN-205)", TITULO)],
      2: [c_txt("A2", "Todo se calcula desde la hoja Supuestos. Montos en pesos, netos de IVA, antes de impuesto a la renta.", SUBT)],
      4: [c_txt(f"{col(i)}4", t, CAB) for i, t in enumerate(CAB2, 1)]}
PRIMERA = 5


def V(clave, r):
    f = FILA_SUP[clave]
    return f"INDEX(Supuestos!$B${f}:$D${f},$B{r})"


def interp(m, a, b, c, r):
    return (f"IF({m}<=12,{V(a, r)}+({V(b, r)}-{V(a, r)})*({m}-1)/11,"
            f"{V(b, r)}+({V(c, r)}-{V(b, r)})*({m}-12)/24)")


for e in range(3):
    for i, p in enumerate(R[e]["filas"]):
        r = PRIMERA + e * 36 + i
        m = p["m"]
        g = SUP["gracia"][e]
        if COHORTE:
            fuera = min(1, R[e]["filas"][m - g - 1]["prov"] / p["prov"]) if m > g else 0
        else:
            fuera = 1 if m > g else 0
        mes_menos_gracia = f"($C{r}-{V('gracia', r)})"
        prov_antes = interp(mes_menos_gracia, "prov1", "prov12", "prov36", r)
        cel = [
            c_txt(f"A{r}", NOMBRES[e]), c_num(f"B{r}", e + 1, ENT), c_num(f"C{r}", m, ENT),
            c_fx(f"D{r}", interp(f"$C{r}", "prov1", "prov12", "prov36", r), p["prov"], DEC),
            c_fx(f"E{r}", interp(f"$C{r}", "comp1", "comp12", "comp36", r), p["comp"], DEC),
            c_fx(f"F{r}", f"E{r}*{V('freq', r)}", p["ord"], DEC),
            c_fx(f"G{r}", f"F{r}*{V('ticket', r)}", p["gmv"], PESOS),
            c_fx(f"H{r}", f"IF({SW_COH}=1,IF($C{r}>{V('gracia', r)},MIN(1,{prov_antes}/D{r}),0),"
                          f"IF($C{r}>{V('gracia', r)},1,0))", fuera, DEC),
            c_fx(f"I{r}", f"G{r}*{V('com', r)}/100*H{r}", p["ingCom"], PESOS),
            c_fx(f"J{r}", f"D{r}*({V('premPct', r)}*{V('premPrecio', r)}+{V('empPct', r)}*{V('empPrecio', r)})/100*IF({SW_PREM}=1,H{r},1)", p["ingPrem"], PESOS),
            c_fx(f"K{r}", f"I{r}+J{r}", p["ing"], PESOS),
            c_fx(f"L{r}", f"F{r}*({V('ticket', r)}+{V('despacho', r)})*({V('credito', r)}/100*{V('tc', r)}"
                          f"+(1-{V('credito', r)}/100)*{V('td', r)})/100", p["cWeb"], PESOS),
            c_fx(f"M{r}", f"IF($C{r}<=12,{V('srv1', r)},{V('srv2', r)})*{V('dolar', r)}+{V('dominio', r)}/12"
                          f"+{V('mkt', r)}+{V('sueldos', r)}+{V('otros', r)}", p["cFijo"], PESOS),
            c_fx(f"N{r}", f"K{r}-L{r}-M{r}", p["res"], PESOS),
            c_fx(f"O{r}", f"N{r}" if m == 1 else f"O{r - 1}+N{r}", p["acum"], PESOS_B),
        ]
        s2[r] = cel
ULTIMA = PRIMERA + 3 * 36 - 1
hoja2 = hoja(s2, [12, 5, 6, 12, 13, 10, 15, 13, 15, 15, 15, 14, 14, 16, 18], congelar=PRIMERA)

# ------------------------------------------------------------ hoja Resumen
A, Cm, N, O, G, K = (f"'Mes a mes'!${x}${PRIMERA}:${x}${ULTIMA}" for x in "ACNOGK")
s3 = {1: [c_txt("A1", "Cotizapp · Resumen de la proyección (KAN-205)", TITULO)],
      2: [c_txt("A2", "Supuestos propuestos, por validar con el equipo. Cambia la hoja Supuestos y esto se recalcula.", SUBT)],
      4: [c_txt("A4", "", CAB)] + [c_txt(f"{x}4", n, CAB) for x, n in zip("BCD", NOMBRES)]}


def fila_res(r, etiqueta, formula_de, cache_de, estilo):
    s3[r] = [c_txt(f"A{r}", etiqueta, TXT_B)] + [
        c_fx(f"{x}{r}", formula_de(x), cache_de(e), estilo) for e, x in enumerate("BCD")]


def mes_o_no(v, texto):
    return v if v is not None else texto


fila_res(5, "Primer mes con resultado positivo",
         lambda x: f'IF(COUNTIFS({A},{x}$4,{N},">=0")=0,"no llega en 36 meses",_xlfn.MINIFS({Cm},{A},{x}$4,{N},">=0"))',
         lambda e: mes_o_no(R[e]["be"], "no llega en 36 meses"), ENT)
fila_res(6, "Se recupera lo invertido (acumulado ≥ 0)",
         lambda x: f'IF(COUNTIFS({A},{x}$4,{O},">=0",{Cm},">1")=0,"no en 36 meses",_xlfn.MINIFS({Cm},{A},{x}$4,{O},">=0",{Cm},">1"))',
         lambda e: mes_o_no(R[e]["beAc"], "no en 36 meses"), ENT)
fila_res(7, "Inversión máxima (peor acumulado)",
         lambda x: f"-MIN(0,_xlfn.MINIFS({O},{A},{x}$4))", lambda e: -min(0, R[e]["minAc"]), PESOS_B)
fila_res(8, "Ventas al mes en el mes 12 (GMV)",
         lambda x: f"SUMIFS({G},{A},{x}$4,{Cm},12)", lambda e: R[e]["filas"][11]["gmv"], PESOS)
fila_res(9, "Ingresos netos al mes en el mes 36",
         lambda x: f"SUMIFS({K},{A},{x}$4,{Cm},36)", lambda e: R[e]["filas"][35]["ing"], PESOS)
fila_res(10, "Resultado del mes 36",
         lambda x: f"SUMIFS({N},{A},{x}$4,{Cm},36)", lambda e: R[e]["filas"][35]["res"], PESOS)
fila_res(11, "Resultado acumulado al mes 36",
         lambda x: f"SUMIFS({O},{A},{x}$4,{Cm},36)", lambda e: R[e]["filas"][35]["acum"], PESOS_B)
s3[13] = [c_txt("A13", "Resultado acumulado mes a mes (pesos). Bajo cero = inversión; el cruce con cero = se recupera.", SUBT)]
hoja3 = hoja(s3, [44, 20, 20, 20], extra_despues='<drawing r:id="rId1"/>')

# ------------------------------------------------------------------ gráfico
COLORES = ["F47230", "257DE0", "00B894"]  # paleta validada (dataviz), orden por escenario


def serie(e):
    a, b = PRIMERA + e * 36, PRIMERA + e * 36 + 35
    pts_cat = "".join(f'<c:pt idx="{i}"><c:v>{i + 1}</c:v></c:pt>' for i in range(36))
    pts_val = "".join(f'<c:pt idx="{i}"><c:v>{round(p["acum"])}</c:v></c:pt>' for i, p in enumerate(R[e]["filas"]))
    ancho = 38100 if e == 1 else 22225
    return (f'<c:ser><c:idx val="{e}"/><c:order val="{e}"/>'
            f"<c:tx><c:strRef><c:f>'Mes a mes'!$A${a}</c:f><c:strCache><c:ptCount val=\"1\"/>"
            f'<c:pt idx="0"><c:v>{NOMBRES[e]}</c:v></c:pt></c:strCache></c:strRef></c:tx>'
            f'<c:spPr><a:ln w="{ancho}" cap="rnd"><a:solidFill><a:srgbClr val="{COLORES[e]}"/></a:solidFill>'
            f'<a:round/></a:ln></c:spPr><c:marker><c:symbol val="none"/></c:marker>'
            f"<c:cat><c:numRef><c:f>'Mes a mes'!$C${a}:$C${b}</c:f><c:numCache><c:formatCode>General</c:formatCode>"
            f'<c:ptCount val="36"/>{pts_cat}</c:numCache></c:numRef></c:cat>'
            f"<c:val><c:numRef><c:f>'Mes a mes'!$O${a}:$O${b}</c:f><c:numCache><c:formatCode>General</c:formatCode>"
            f'<c:ptCount val="36"/>{pts_val}</c:numCache></c:numRef></c:val>'
            f'<c:smooth val="0"/></c:ser>')


def texto_eje(t):
    return (f'<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1000" b="0"/></a:pPr>'
            f'<a:r><a:rPr lang="es-CL" sz="1000" b="0"/><a:t>{t}</a:t></a:r></a:p></c:rich></c:tx>'
            f'<c:overlay val="0"/></c:title>')


GRIS = '<c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="D9D9D9"/></a:solidFill></a:ln></c:spPr>'
CHART = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<c:roundedCorners val="0"/>
<c:chart>
<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1400" b="1"/></a:pPr><a:r><a:rPr lang="es-CL" sz="1400" b="1"/><a:t>Resultado acumulado en 36 meses</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>
<c:autoTitleDeleted val="0"/>
<c:plotArea><c:layout/>
<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>{"".join(serie(e) for e in range(3))}
<c:marker val="1"/><c:axId val="500000001"/><c:axId val="500000002"/></c:lineChart>
<c:catAx><c:axId val="500000001"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/>{texto_eje("Mes")}<c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/>{GRIS}<c:crossAx val="500000002"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:tickLblSkip val="6"/><c:noMultiLvlLbl val="0"/></c:catAx>
<c:valAx><c:axId val="500000002"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines>{GRIS}</c:majorGridlines>{texto_eje("Pesos")}<c:numFmt formatCode="&quot;$&quot;#,##0" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr><c:crossAx val="500000001"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>
</c:plotArea>
<c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>
<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/>
</c:chart>
</c:chartSpace>"""

DRAWING = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
<xdr:twoCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>13</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>
<xdr:to><xdr:col>4</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>36</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>
<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="Proyección"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>
<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>
<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId1"/></a:graphicData></a:graphic>
</xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>
</xdr:wsDr>"""

# ---------------------------------------------------------------- paquete
REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
ARCHIVOS = {
    "[Content_Types].xml": """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>
<Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>
</Types>""",
    "_rels/.rels": f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="{REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>""",
    "xl/workbook.xml": f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="{REL}">
<bookViews><workbookView activeTab="2"/></bookViews>
<sheets><sheet name="Supuestos" sheetId="1" r:id="rId1"/><sheet name="Mes a mes" sheetId="2" r:id="rId2"/><sheet name="Resumen" sheetId="3" r:id="rId3"/></sheets>
<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>""",
    "xl/_rels/workbook.xml.rels": f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="{REL}/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="{REL}/worksheet" Target="worksheets/sheet2.xml"/>
<Relationship Id="rId3" Type="{REL}/worksheet" Target="worksheets/sheet3.xml"/>
<Relationship Id="rId4" Type="{REL}/styles" Target="styles.xml"/></Relationships>""",
    "xl/worksheets/_rels/sheet3.xml.rels": f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="{REL}/drawing" Target="../drawings/drawing1.xml"/></Relationships>""",
    "xl/drawings/_rels/drawing1.xml.rels": f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="{REL}/chart" Target="../charts/chart1.xml"/></Relationships>""",
    "xl/styles.xml": STYLES,
    "xl/worksheets/sheet1.xml": hoja1,
    "xl/worksheets/sheet2.xml": hoja2,
    "xl/worksheets/sheet3.xml": hoja3,
    "xl/drawings/drawing1.xml": DRAWING,
    "xl/charts/chart1.xml": CHART,
}

if __name__ == "__main__":
    with zipfile.ZipFile(SALIDA, "w", zipfile.ZIP_DEFLATED) as z:
        for nombre, contenido in ARCHIVOS.items():
            z.writestr(nombre, contenido)
    print("Escrito", SALIDA)
