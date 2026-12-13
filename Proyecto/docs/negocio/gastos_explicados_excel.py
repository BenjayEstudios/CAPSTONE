"""Genera Fase 3/Cotizapp-Gastos-Explicados.xlsx (12-12).

Una fila por partida de gasto del flujo de caja (flujo_caja_modelo.py, escenario
base), con su monto, desde qué mes corre, el total de 60 meses en el escenario de
gastos actual y en el ajustado, el % del total, si es fijo o variable, por qué
se consideró (supuesto y fuente) y si se puede reducir o postergar. Las
partidas van ordenadas de mayor a menor (qué pesa más), con barras de datos.
Una segunda hoja compara los indicadores de ambos escenarios.

Office Open XML a mano, como flujo_caja_excel.py. Uso, desde docs/negocio/:
    python3 gastos_explicados_excel.py
"""
import os
import sys
import zipfile
from xml.sax.saxutils import escape

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import flujo_caja_modelo as M  # noqa: E402

SALIDA = sys.argv[1] if len(sys.argv) > 1 else os.path.join(AQUI, '..', '..', '..', 'Fase 3', 'Cotizapp-Gastos-Explicados.xlsx')
E = 1  # escenario base


def corrida(gastos):
    M.GASTOS = gastos
    k = M.kpis(E)
    f = M.flujo(E, k['creditoEmpresa'])
    M.GASTOS = 'actual'
    fil = f['filas']
    tot = lambda c, n=60: sum(x[c] for x in fil[:n])
    socios = M.UNICO['socios']
    smonto = M.palancas(E, gastos)['socioMonto']
    return dict(k=k, fil=fil, tot=tot, timbres=(socios * smonto + k['creditoEmpresa']) * M.UNICO['timbres'] / 100,
                intSoc=sum(t['interes'] for t in f['soc']) * socios, intEmp=sum(t['interes'] for t in f['emp']),
                intSoc12=sum(t['interes'] for t in f['soc'][:12]) * socios, intEmp12=sum(t['interes'] for t in f['emp'][:12]))


A, J = corrida('actual'), corrida('ajustado')
U = M.UNICO
dol = U['dolar']


def primer_mes(c, d):
    return next((x['m'] for x in d['fil'] if x[c] > 0), None)


# (partida, tipo, monto mensual, desde, total actual, total ajustado, por qué / fuente, reducir o postergar)
P = []
for nombre in ('Samuel Alarcón', 'Benjamín González', 'Sebastián Ramírez'):
    P.append((f'Sueldo de {nombre}', 'Fijo', '$500.000 al mes', 'Mes 1', A['tot']('cSueldos') / 3, J['tot']('cSueldos') / 3,
              'Supuesto de la proyección del 11-12: 3 personas a medio tiempo, $500.000 cada una (PROYECCION-DE-GANANCIAS.md). Pregunta abierta del equipo.',
              'Sí, es la palanca más grande. Ajustado: $0 el primer año (aporte de trabajo), $250.000 del mes 13 al 24 y $500.000 desde el 25.'))
P += [
    ('Comisión de la pasarela de pago (Webpay)', 'Variable', '2,29 % crédito y 1,49 % débito sobre el total de cada orden', 'Mes 1',
     A['tot']('cWeb'), J['tot']('cWeb'),
     'Tarifa para comercios nuevos desde el 1-sep-2026 (COMO-GANA-DINERO.md, dos fuentes secundarias). La absorbe Cotizapp. Crece con las ventas.',
     'No en el modelo: es costo de cada venta. A futuro, negociar tarifa con volumen o cobrar un cargo mínimo por orden.'),
    ('Impuesto de primera categoría', 'Variable', '25 % de la utilidad, con pérdidas de arrastre', 'Cuando la utilidad acumulada es positiva',
     A['tot']('impCf'), J['tot']('impCf'),
     'Supuesto: régimen general, 25 %. Confirmar con un contador (régimen Pro Pyme).',
     'Solo si cambia el régimen tributario; no es un gasto de operación. En el ajustado sube porque hay más utilidad.'),
    ('Marketing', 'Fijo', '$300.000 al mes', 'Mes 1', A['tot']('cMkt'), J['tot']('cMkt'),
     'Supuesto de la proyección: captar proveedores y almacenes. Pregunta abierta del equipo.',
     'Sí. Ajustado: $100.000 los primeros 6 meses (captación en terreno por los socios), $200.000 del 7 al 18 y $300.000 desde el 19.'),
    ('Intereses del crédito de la empresa', 'Financiero', '1,2 % mensual sobre el saldo', 'Mes 2',
     A['intEmp'], J['intEmp'],
     'Crédito tipo Fogape calculado para no bajar de $1 M de caja (FLUJO-DE-CAJA.md). Gasto financiero, deducible.',
     'Sí: si baja el gasto, baja el crédito. Con el ajustado no hace falta crédito de empresa.'),
    ('Contabilidad y herramientas', 'Fijo', '$80.000 al mes', 'Mes 1', A['tot']('cOtros'), J['tot']('cOtros'),
     'Supuesto: contador pyme y servicios menores.',
     'Sí. Ajustado: $40.000 el primer año (contador por boleta, pocos documentos).'),
    ('Intereses de los créditos de los socios', 'Financiero', '1,8 % mensual sobre el saldo', 'Mes 2',
     A['intSoc'], J['intSoc'],
     'Crédito de consumo de $3 M por socio, 36 cuotas (decidido para el ejercicio). Lo paga el proyecto; no es gasto deducible.',
     'Sí. Ajustado: $2 M por socio, que alcanza para el colchón.'),
    ('Facturación electrónica (SII)', 'Fijo', '$40.000 al mes', f'Mes {primer_mes("cFact", A)}', A['tot']('cFact'), J['tot']('cFact'),
     'Supuesto visible: proveedor de DTE autorizado por el SII, por API (≈ 1 UF). Antes, facturador gratuito del SII.',
     f'Postergable. Ajustado: desde el mes {primer_mes("cFact", J)}, mientras alcance el facturador gratuito.'),
    ('Infraestructura en DigitalOcean', 'Fijo por tramos', f'US${U["infra1"]} → US${U["infra2"]} (mes 13) → US${U["infra3"]} (mes 37)', 'Mes 1',
     A['tot']('cInfra'), J['tot']('cInfra'),
     f'INFRA-OBJETIVO.md: MySQL administrado, Spaces y droplet; luego la infraestructura objetivo (~US$71) y el techo del rango (US$150). Dólar ${dol}.',
     'Sí. Ajustado: nivel QA (US$18: droplet de 2 GB + Spaces para respaldos) hasta ~30 proveedores (mes 19); objetivo hasta ~70 (mes 49).'),
    ('Puesta en marcha', 'Único', '$500.000 en el mes 1', 'Mes 1', A['tot']('cMarcha'), J['tot']('cMarcha'),
     'Registro de marca en INAPI (≈ 3 UTM), cuenta de Google Play (US$25) y gastos legales menores.',
     'Postergable: la marca puede registrarse al año 2. No se cambió en el ajustado.'),
    ('Impuesto de timbres de los créditos', 'Único', f'{U["timbres"]} % del monto de cada crédito', 'Mes 1', A['timbres'], J['timbres'],
     'Ley de timbres: 0,8 % para créditos de más de un año; se descuenta del desembolso.',
     'Baja con créditos más chicos.'),
    ('Correo transaccional (Brevo)', 'Variable por tramos', 'Gratis hasta 6.000 correos al mes; luego US$25', f'Mes {primer_mes("cCorreo", A)}',
     A['tot']('cCorreo'), J['tot']('cCorreo'),
     'Brevo Free da 300 correos al día. Precio del plan pagado por confirmar en brevo.com/pricing.',
     'Poco: depende del volumen.'),
    ('Lectura de listas con IA (Anthropic)', 'Variable', 'US$0,10 por lectura', 'Mes 1', A['tot']('cIa'), J['tot']('cIa'),
     'IA-LISTA-DE-PRECIOS.md: lista de 30 productos con Claude Opus 5.5 ≈ US$0,10. Básico: hasta 3 lecturas al mes.',
     'Poco y no conviene: es la tecnología emergente y la puerta de entrada del proveedor. Se puede usar un modelo más barato.'),
    ('Dominio .cl y Cloudflare', 'Fijo', '$9.950 al año; Cloudflare Free $0', 'Mes 1', A['tot']('cDom'), J['tot']('cDom'),
     'NIC Chile.', 'No.'),
]
CLAVE12 = {'Comisión de la pasarela de pago (Webpay)': 'cWeb', 'Impuesto de primera categoría': 'impCf', 'Marketing': 'cMkt',
           'Contabilidad y herramientas': 'cOtros', 'Facturación electrónica (SII)': 'cFact', 'Infraestructura en DigitalOcean': 'cInfra',
           'Puesta en marcha': 'cMarcha', 'Correo transaccional (Brevo)': 'cCorreo', 'Lectura de listas con IA (Anthropic)': 'cIa',
           'Dominio .cl y Cloudflare': 'cDom'}


def anio1(nom, d):
    if nom.startswith('Sueldo'):
        return d['tot']('cSueldos', 12) / 3
    if nom.startswith('Intereses del crédito de la empresa'):
        return d['intEmp12']
    if nom.startswith('Intereses de los créditos'):
        return d['intSoc12']
    if nom.startswith('Impuesto de timbres'):
        return d['timbres']
    return d['tot'](CLAVE12[nom], 12)


P.sort(key=lambda x: -x[4])


def col(n):
    s = ''
    while n:
        n, r = divmod(n - 1, 26)
        s = chr(65 + r) + s
    return s


def t_(ref, v, s=4):
    return f'<c r="{ref}" s="{s}" t="inlineStr"><is><t xml:space="preserve">{escape(str(v))}</t></is></c>'


def n_(ref, v, s=5):
    return f'<c r="{ref}" s="{s}"><v>{v}</v></c>'


def f_(ref, f, v, s=5):
    return f'<c r="{ref}" s="{s}"><f>{escape(f)}</f><v>{v}</v></c>'


STYLES = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
          '<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0;\\-&quot;$&quot;#,##0"/><numFmt numFmtId="165" formatCode="0.0%"/></numFmts>'
          '<fonts count="5"><font><sz val="10"/><color rgb="FF13283A"/><name val="Calibri"/><family val="2"/></font>'
          '<font><b/><sz val="15"/><color rgb="FF1D3D57"/><name val="Calibri"/><family val="2"/></font>'
          '<font><sz val="10"/><color rgb="FF4B6375"/><name val="Calibri"/><family val="2"/></font>'
          '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>'
          '<font><b/><sz val="10"/><color rgb="FF13283A"/><name val="Calibri"/><family val="2"/></font></fonts>'
          '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
          '<fill><patternFill patternType="solid"><fgColor rgb="FF1D3D57"/><bgColor indexed="64"/></patternFill></fill>'
          '<fill><patternFill patternType="solid"><fgColor rgb="FFEAF4F3"/><bgColor indexed="64"/></patternFill></fill></fills>'
          '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>'
          '<border><left style="thin"><color rgb="FFDBE6EA"/></left><right style="thin"><color rgb="FFDBE6EA"/></right><top style="thin"><color rgb="FFDBE6EA"/></top><bottom style="thin"><color rgb="FFDBE6EA"/></bottom><diagonal/></border></borders>'
          '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="10">'
          '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
          '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
          '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
          '<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'
          '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>'
          '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>'
          '<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>'
          '<xf numFmtId="164" fontId="4" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>'
          '<xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>'
          '<xf numFmtId="165" fontId="4" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>'
          '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>')


def hoja(filas, anchos, extra='', vista=''):
    cols = ''.join(f'<col min="{i}" max="{i}" width="{w}" customWidth="1"/>' for i, w in enumerate(anchos, 1))
    datos = ''.join(f'<row r="{r}">{"".join(cs)}</row>' for r, cs in sorted(filas.items()))
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main">'
            f'<sheetViews><sheetView workbookViewId="0">{vista}</sheetView></sheetViews><cols>{cols}</cols><sheetData>{datos}</sheetData>{extra}'
            '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>')


CAB = ['Partida', 'Tipo', 'Monto', 'Desde', 'Total 60 meses (actual)', '% del gasto total (actual)', 'Total 60 meses (ajustado)',
       'Ahorro del ajustado', 'Por qué se consideró (supuesto y fuente)', '¿Se puede reducir o postergar? ¿Cuánto?',
       'Año 1 (actual)', 'Año 1 (ajustado)']
F0 = 5
h = {1: [t_('A1', 'Cotizapp · Gastos del flujo de caja, explicados', 1)],
     2: [t_('A2', 'Escenario base, 60 meses, pesos netos de IVA. Ordenado de mayor a menor (qué pesa más). Actual = supuestos del 11-12; '
                  'ajustado = escenario lean (FLUJO-DE-CAJA.md). Sin amortización de créditos (devolver capital no es gasto).', 2)],
     F0 - 1: [t_(f'{col(j)}{F0 - 1}', c, 3) for j, c in enumerate(CAB, 1)]}
UF = F0 + len(P) - 1
TA = sum(x[4] for x in P)
for k, (nom, tipo, monto, desde, ta, tj, pq, red) in enumerate(P):
    r = F0 + k
    h[r] = [t_(f'A{r}', nom), t_(f'B{r}', tipo), t_(f'C{r}', monto), t_(f'D{r}', desde), n_(f'E{r}', round(ta)),
            f_(f'F{r}', f'E{r}/$E${UF + 1}', ta / TA, 6), n_(f'G{r}', round(tj)), f_(f'H{r}', f'E{r}-G{r}', round(ta) - round(tj)),
            t_(f'I{r}', pq), t_(f'J{r}', red), n_(f'K{r}', round(anio1(nom, A))), n_(f'L{r}', round(anio1(nom, J)))]
TJ = sum(round(x[5]) for x in P)
h[UF + 1] = [t_(f'A{UF + 1}', 'Total', 8), t_(f'B{UF + 1}', '', 8), t_(f'C{UF + 1}', '', 8), t_(f'D{UF + 1}', '', 8),
             f_(f'E{UF + 1}', f'SUM(E{F0}:E{UF})', round(TA), 7), f_(f'F{UF + 1}', f'SUM(F{F0}:F{UF})', 1, 9),
             f_(f'G{UF + 1}', f'SUM(G{F0}:G{UF})', TJ, 7), f_(f'H{UF + 1}', f'E{UF + 1}-G{UF + 1}', round(TA) - TJ, 7),
             t_(f'I{UF + 1}', '', 8), t_(f'J{UF + 1}', '', 8),
             f_(f'K{UF + 1}', f'SUM(K{F0}:K{UF})', sum(round(anio1(x[0], A)) for x in P), 7),
             f_(f'L{UF + 1}', f'SUM(L{F0}:L{UF})', sum(round(anio1(x[0], J)) for x in P), 7)]
fijo_a = sum(x[4] for x in P if x[1].startswith('Fijo'))
r = UF + 3
h[r] = [t_(f'A{r}', 'Lectura', 8)]
h[r + 1] = [t_(f'A{r + 1}', f'Los sueldos son {sum(x[4] for x in P if x[0].startswith("Sueldo")) / TA:.0%} del gasto de 60 meses y la mayor parte del gasto fijo; '
                            f'Webpay e impuesto crecen con las ventas. El gasto fijo suma {fijo_a / TA:.0%}. En el año 1, que es lo que hay que financiar, '
                            f'los sueldos son {sum(anio1(x[0], A) for x in P if x[0].startswith("Sueldo")) / sum(anio1(x[0], A) for x in P):.0%} del gasto (columnas K y L).', 2)]
dbar = ''.join(f'<conditionalFormatting sqref="{c}{F0}:{c}{UF}"><cfRule type="dataBar" priority="{k + 1}"><dataBar><cfvo type="min"/><cfvo type="max"/>'
               f'<color rgb="FF{"1FA6A0" if c == "E" else "E67E22"}"/></dataBar></cfRule></conditionalFormatting>' for k, c in enumerate('EH'))
hoja1 = hoja(h, [34, 13, 30, 12, 16, 12, 16, 15, 60, 52, 15, 15], extra=f'<autoFilter ref="A{F0 - 1}:L{UF}"/>' + dbar,
             vista=f'<pane ySplit="{F0 - 1}" xSplit="1" topLeftCell="B{F0}" activePane="bottomRight" state="frozen"/>')

# hoja 2: indicadores
K1, K2 = A['k'], J['k']
IND = [('Inversión máxima sin financiamiento', 'inversionMaxima', 5), ('Crédito de la empresa necesario', 'creditoEmpresa', 5),
       ('Mes de equilibrio (resultado ≥ 0)', 'equilibrio', 4), ('Mes en que la caja vuelve a positivo sin crédito', 'cajaPositivaSinCredito', 4),
       ('Payback descontado', 'paybackDescontado', 4), ('Saldo mínimo con los créditos', 'saldoMinimo', 5),
       ('VAN al 25 % anual (proyecto)', 'vanProyecto', 5), ('TIR anual (proyecto)', 'tirAnual', 6),
       ('Intereses pagados (empresa + socios)', None, 5)]
h2 = {1: [t_('A1', 'Cotizapp · Flujo de caja: escenario actual contra ajustado', 1)],
      2: [t_('A2', 'Escenario base. Mismo modelo (flujo_caja_modelo.py); el ajustado solo cambia gastos, tiempos y el monto de los créditos de socios. Ningún ingreso cambia.', 2)],
      4: [t_(f'{x}4', v, 3) for x, v in zip('ABC', ['Indicador', 'Actual', 'Ajustado'])]}
for k, (et, key, st) in enumerate(IND):
    r = 5 + k
    v1 = K1[key] if key else K1['interesesEmpresa'] + K1['interesesSocios']
    v2 = K2[key] if key else K2['interesesEmpresa'] + K2['interesesSocios']
    h2[r] = [t_(f'A{r}', et, 8), n_(f'B{r}', v1, st if st != 4 else 4), n_(f'C{r}', v2, st if st != 4 else 4)]
r = 5 + len(IND) + 1
PAL = [('Sueldos', 'Actual: $1,5 M al mes desde el mes 1 (3 × $500.000).', 'Ajustado: $0 meses 1–12, $750.000 meses 13–24, $1,5 M desde el 25.'),
       ('Marketing', 'Actual: $300.000 al mes.', 'Ajustado: $100.000 meses 1–6, $200.000 meses 7–18, $300.000 desde el 19.'),
       ('Contabilidad', 'Actual: $80.000 al mes.', 'Ajustado: $40.000 el primer año, luego $80.000.'),
       ('DigitalOcean', 'Actual: US$32 → 71 (mes 13) → 150 (mes 37).', 'Ajustado: US$18 → 71 (mes 19, ~30 proveedores) → 150 (mes 49, ~70).'),
       ('Facturación SII', 'Actual: desde el mes 7.', 'Ajustado: desde el mes 13.'),
       ('Créditos de socios', 'Actual: 3 × $3 M.', 'Ajustado: 3 × $2 M (no hace falta crédito de empresa).')]
h2[r] = [t_(f'{x}{r}', v, 3) for x, v in zip('ABC', ['Palanca', 'Actual', 'Ajustado'])]
for k, (a, b, c) in enumerate(PAL):
    h2[r + 1 + k] = [t_(f'A{r + 1 + k}', a, 8), t_(f'B{r + 1 + k}', b), t_(f'C{r + 1 + k}', c)]
hoja2 = hoja(h2, [44, 42, 60])
for k in range(len(IND)):  # TIR con formato %
    pass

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
    '<sheets><sheet name="Gastos explicados" sheetId="1" r:id="rId1"/><sheet name="Actual vs ajustado" sheetId="2" r:id="rId2"/></sheets>'
    f'<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">\'Gastos explicados\'!$A${F0 - 1}:$L${UF}</definedName></definedNames>'
    '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>',
    'xl/_rels/workbook.xml.rels': f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    f'<Relationship Id="rId1" Type="{REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="{REL}/worksheet" Target="worksheets/sheet2.xml"/>'
    f'<Relationship Id="rId3" Type="{REL}/styles" Target="styles.xml"/></Relationships>',
    'xl/styles.xml': STYLES, 'xl/worksheets/sheet1.xml': hoja1, 'xl/worksheets/sheet2.xml': hoja2,
}

if __name__ == '__main__':
    with zipfile.ZipFile(SALIDA, 'w', zipfile.ZIP_DEFLATED) as z:
        for n, c in ARCH.items():
            z.writestr(n, c)
    print('Escrito', SALIDA)
    for x in P:
        print(f'  {x[0]:45s} {x[4]:>14,.0f} {x[4] / TA:6.1%}  ajustado {x[5]:>14,.0f}')
    print(f'  {"TOTAL":45s} {TA:>14,.0f}        ajustado {TJ:>14,.0f}')
