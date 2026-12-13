"""Genera la matriz de riesgos de Cotizapp en Excel (Fase 3, 12-12).

Lee matriz_riesgos.json (19 riesgos: id, cat, riesgo, causa, p, i, mit, cont,
resp, estado) y escribe dos hojas:
  Matriz de riesgos - una fila por riesgo. Nivel = P × I y Clasificación son
                      fórmulas (Crítico 15-25, Alto 10-14, Medio 5-9, Bajo 1-4),
                      con color por formato condicional, filtros y texto ajustado.
  Mapa de calor     - 5 × 5: impacto 5 → 1 en filas, probabilidad 1 → 5 en
                      columnas; cada celda con sus IDs y el color de su nivel.

Mismo método que flujo_caja_excel.py: Office Open XML a mano (no hay openpyxl
en el equipo) y recálculo completo al abrir. Uso, desde docs/negocio/:
    python3 matriz_riesgos_excel.py   # escribe Fase 3/Cotizapp-Matriz-de-Riesgos.xlsx
"""
import json
import os
import sys
import zipfile
from xml.sax.saxutils import escape

AQUI = os.path.dirname(os.path.abspath(__file__))
R = json.load(open(os.path.join(AQUI, 'matriz_riesgos.json'), encoding='utf-8'))
SALIDA = sys.argv[1] if len(sys.argv) > 1 else os.path.join(AQUI, '..', '..', '..', 'Fase 3', 'Cotizapp-Matriz-de-Riesgos.xlsx')
COLOR = {'Crítico': 'C0392B', 'Alto': 'E67E22', 'Medio': 'F1C40F', 'Bajo': '2F8F83'}
TEXTO = {'Crítico': 'FFFFFF', 'Alto': 'FFFFFF', 'Medio': '13283A', 'Bajo': 'FFFFFF'}


def clasif(n):
    return 'Crítico' if n >= 15 else 'Alto' if n >= 10 else 'Medio' if n >= 5 else 'Bajo'


def col(n):
    s = ''
    while n:
        n, r = divmod(n - 1, 26)
        s = chr(65 + r) + s
    return s


# estilos (cellXfs): 0 normal, 1 título, 2 subtítulo, 3 encabezado, 4 texto ajustado,
# 5 número centrado, 6 negrita centrada, 7-10 celdas del mapa por nivel, 11 vacío del mapa,
# 12 rótulo de eje, 13 celda neutra centrada
NIVELES = ['Crítico', 'Alto', 'Medio', 'Bajo']
fonts = ['<font><sz val="10"/><color rgb="FF13283A"/><name val="Calibri"/><family val="2"/></font>',
         '<font><b/><sz val="15"/><color rgb="FF1D3D57"/><name val="Calibri"/><family val="2"/></font>',
         '<font><sz val="10"/><color rgb="FF4B6375"/><name val="Calibri"/><family val="2"/></font>',
         '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>',
         '<font><b/><sz val="10"/><color rgb="FF13283A"/><name val="Calibri"/><family val="2"/></font>',
         '<font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>',
         '<font><b/><sz val="12"/><color rgb="FF13283A"/><name val="Calibri"/><family val="2"/></font>']
fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>',
         '<fill><patternFill patternType="solid"><fgColor rgb="FF1D3D57"/><bgColor indexed="64"/></patternFill></fill>']
for n in NIVELES:
    fills.append(f'<fill><patternFill patternType="solid"><fgColor rgb="FF{COLOR[n]}"/><bgColor indexed="64"/></patternFill></fill>')
fills.append('<fill><patternFill patternType="solid"><fgColor rgb="FFF3F8F9"/><bgColor indexed="64"/></patternFill></fill>')
borde = '<border><left style="thin"><color rgb="FFDBE6EA"/></left><right style="thin"><color rgb="FFDBE6EA"/></right><top style="thin"><color rgb="FFDBE6EA"/></top><bottom style="thin"><color rgb="FFDBE6EA"/></bottom><diagonal/></border>'
borde_mapa = '<border><left style="medium"><color rgb="FFFFFFFF"/></left><right style="medium"><color rgb="FFFFFFFF"/></right><top style="medium"><color rgb="FFFFFFFF"/></top><bottom style="medium"><color rgb="FFFFFFFF"/></bottom><diagonal/></border>'
AJ = '<alignment wrapText="1" vertical="top"/>'
CEN = '<alignment horizontal="center" vertical="center" wrapText="1"/>'
xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
       '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
       '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
       f'<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">{CEN}</xf>',
       f'<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1">{AJ}</xf>',
       f'<xf numFmtId="1" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1">{CEN}</xf>',
       f'<xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">{CEN}</xf>']
for k, n in enumerate(NIVELES):
    fid = 5 if TEXTO[n] == 'FFFFFF' else 6
    xfs.append(f'<xf numFmtId="0" fontId="{fid}" fillId="{3 + k}" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">{CEN}</xf>')
xfs.append(f'<xf numFmtId="0" fontId="2" fillId="7" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">{CEN}</xf>')
xfs.append(f'<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">{CEN}</xf>')
xfs.append(f'<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1">{CEN}</xf>')
MAPA = {n: 7 + k for k, n in enumerate(NIVELES)}
# formato condicional de la columna Clasificación (dxf por nivel)
dxfs = ''.join(f'<dxf><font><b/><color rgb="FF{TEXTO[n]}"/></font><fill><patternFill><bgColor rgb="FF{COLOR[n]}"/></patternFill></fill></dxf>' for n in NIVELES)
STYLES = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
          f'<fonts count="{len(fonts)}">{"".join(fonts)}</fonts><fills count="{len(fills)}">{"".join(fills)}</fills>'
          f'<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border>{borde}{borde_mapa}</borders>'
          '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
          f'<cellXfs count="{len(xfs)}">{"".join(xfs)}</cellXfs>'
          '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
          f'<dxfs count="{len(NIVELES)}">{dxfs}</dxfs></styleSheet>')


def c_txt(ref, t, s=4):
    return f'<c r="{ref}" s="{s}" t="inlineStr"><is><t xml:space="preserve">{escape(str(t))}</t></is></c>'


def c_num(ref, v, s=5):
    return f'<c r="{ref}" s="{s}"><v>{v}</v></c>'


def c_fx(ref, f, v, s):
    if isinstance(v, str):
        return f'<c r="{ref}" s="{s}" t="str"><f>{escape(f)}</f><v>{escape(v)}</v></c>'
    return f'<c r="{ref}" s="{s}"><f>{escape(f)}</f><v>{v}</v></c>'


def hoja(filas, anchos, extra='', vista='', alto=None):
    cols = ''.join(f'<col min="{i}" max="{i}" width="{w}" customWidth="1"/>' for i, w in enumerate(anchos, 1))
    def fila(r, cs):
        h = alto.get(r) if alto else None
        return f'<row r="{r}"' + (f' ht="{h}" customHeight="1"' if h else '') + f'>{"".join(cs)}</row>'
    datos = ''.join(fila(r, cs) for r, cs in sorted(filas.items()))
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            f'<sheetViews><sheetView workbookViewId="0">{vista}</sheetView></sheetViews><cols>{cols}</cols>'
            f'<sheetData>{datos}</sheetData>{extra}'
            '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>'
            '<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>')


# ------------------------------------------------------------- hoja 1
CAB = ['ID', 'Categoría', 'Riesgo', 'Causa', 'Probabilidad (1-5)', 'Impacto (1-5)', 'Nivel (P × I)',
       'Clasificación', 'Mitigación', 'Contingencia', 'Responsable', 'Estado']
F0 = 5  # primera fila de datos
h1 = {1: [c_txt('A1', 'Cotizapp · Matriz de riesgos', 1)],
      2: [c_txt('A2', 'Nivel = probabilidad × impacto. Crítico 15-25 · Alto 10-14 · Medio 5-9 · Bajo 1-4. '
                      'Las columnas Nivel y Clasificación son fórmulas: cambia P o I y se recalculan.', 2)],
      F0 - 1: [c_txt(f'{col(j)}{F0 - 1}', t, 3) for j, t in enumerate(CAB, 1)]}
for k, x in enumerate(R):
    r = F0 + k
    n = x['p'] * x['i']
    h1[r] = [c_txt(f'A{r}', x['id'], 6), c_txt(f'B{r}', x['cat']), c_txt(f'C{r}', x['riesgo']), c_txt(f'D{r}', x['causa']),
             c_num(f'E{r}', x['p']), c_num(f'F{r}', x['i']),
             c_fx(f'G{r}', f'E{r}*F{r}', n, 6),
             c_fx(f'H{r}', f'IF(G{r}>=15,"Crítico",IF(G{r}>=10,"Alto",IF(G{r}>=5,"Medio","Bajo")))', clasif(n), 6),
             c_txt(f'I{r}', x['mit']), c_txt(f'J{r}', x['cont']), c_txt(f'K{r}', x['resp']), c_txt(f'L{r}', x['estado'])]
UF = F0 + len(R) - 1
# resumen
rs = UF + 2
h1[rs] = [c_txt(f'B{rs}', 'Resumen', 6)] + [c_txt(f'{col(3 + k)}{rs}', n, 7 + k) for k, n in enumerate(NIVELES)]
h1[rs + 1] = [c_txt(f'B{rs + 1}', 'Riesgos', 6)] + [
    c_fx(f'{col(3 + k)}{rs + 1}', f'COUNTIF($H${F0}:$H${UF},"{n}")', sum(1 for x in R if clasif(x["p"] * x["i"]) == n), 6)
    for k, n in enumerate(NIVELES)]
h1[rs + 2] = [c_txt(f'B{rs + 2}', 'Ya mitigados', 6),
              c_fx(f'C{rs + 2}', f'COUNTIF($L${F0}:$L${UF},"Mitigado")', sum(1 for x in R if x['estado'] == 'Mitigado'), 6)]
cf = ''.join(f'<cfRule type="cellIs" dxfId="{k}" priority="{k + 1}" operator="equal"><formula>"{n}"</formula></cfRule>' for k, n in enumerate(NIVELES))
extra1 = (f'<autoFilter ref="A{F0 - 1}:L{UF}"/>'
          f'<conditionalFormatting sqref="H{F0}:H{UF}">{cf}</conditionalFormatting>')
vista1 = f'<pane ySplit="{F0 - 1}" xSplit="3" topLeftCell="D{F0}" activePane="bottomRight" state="frozen"/>'
hoja1 = hoja(h1, [6, 13, 34, 30, 12, 10, 10, 13, 52, 38, 13, 12], extra=extra1, vista=vista1, alto={F0 - 1: 30})

# ------------------------------------------------------------- hoja 2
h2 = {1: [c_txt('A1', 'Cotizapp · Mapa de calor de riesgos', 1)],
      2: [c_txt('A2', 'Más arriba y más a la derecha = más grave. Cada celda muestra los riesgos con esa probabilidad e impacto.', 2)],
      4: [c_txt('A4', 'Impacto ↓  /  Probabilidad →', 12)] + [c_txt(f'{col(1 + pp)}4', f'{pp}', 12) for pp in range(1, 6)]}
alto2 = {}
for fila, imp in enumerate(range(5, 0, -1)):
    r = 5 + fila
    celdas = [c_txt(f'A{r}', f'{imp}', 12)]
    for pp in range(1, 6):
        ids = [x['id'] for x in R if x['p'] == pp and x['i'] == imp]
        estilo = MAPA[clasif(pp * imp)]
        celdas.append(c_txt(f'{col(1 + pp)}{r}', ' · '.join(ids) if ids else '', estilo))
    h2[r] = celdas
    alto2[r] = 46
h2[11] = [c_txt('A11', 'Leyenda', 12)] + [c_txt(f'{col(2 + k)}11', f'{n} ({"15-25" if n == "Crítico" else "10-14" if n == "Alto" else "5-9" if n == "Medio" else "1-4"})', 7 + k) for k, n in enumerate(NIVELES)]
alto2[11] = 26
hoja2 = hoja(h2, [26, 15, 15, 15, 15, 15], alto=alto2)

REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
ARCH = {
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
    '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    '_rels/.rels': f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="{REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="{REL}">'
    '<bookViews><workbookView activeTab="0"/></bookViews><sheets><sheet name="Matriz de riesgos" sheetId="1" r:id="rId1"/><sheet name="Mapa de calor" sheetId="2" r:id="rId2"/></sheets>'
    f'<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">\'Matriz de riesgos\'!$A${F0 - 1}:$L${UF}</definedName></definedNames>'
    '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>',
    'xl/_rels/workbook.xml.rels': f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    f'<Relationship Id="rId1" Type="{REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="{REL}/worksheet" Target="worksheets/sheet2.xml"/>'
    f'<Relationship Id="rId3" Type="{REL}/styles" Target="styles.xml"/></Relationships>',
    'xl/styles.xml': STYLES,
    'xl/worksheets/sheet1.xml': hoja1,
    'xl/worksheets/sheet2.xml': hoja2,
}

if __name__ == '__main__':
    with zipfile.ZipFile(SALIDA, 'w', zipfile.ZIP_DEFLATED) as z:
        for n, c in ARCH.items():
            z.writestr(n, c)
    cuenta = {n: sum(1 for x in R if clasif(x['p'] * x['i']) == n) for n in NIVELES}
    print('Escrito', SALIDA, cuenta, 'mitigados', sum(1 for x in R if x['estado'] == 'Mitigado'))
