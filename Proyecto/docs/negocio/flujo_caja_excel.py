"""Genera FLUJO-DE-CAJA.xlsx (KAN-205) con fórmulas, nombres definidos y gráfico.

Hojas:
  Resumen         - KPIs (inversión, crédito empresa calculado, equilibrio, caja
                    positiva sin crédito, saldo mínimo, VAN, TIR, payback), la
                    comparación con la proyección anterior y el gráfico del saldo.
  Supuestos       - celdas azules editables. Cada supuesto tiene un nombre
                    definido (p. ej. `com`, `empTasa`) que usan las fórmulas.
                    La celda "Escenario activo" elige pesimista, base u optimista.
  Flujo mensual   - 60 meses: operación, impuesto, flujo y saldo con y sin
                    financiamiento, y el cálculo del crédito necesario.
  Créditos        - los 3 créditos de los socios y el de la empresa, mes a mes,
                    y el flujo de $1 prestado que sirve para dimensionarlo.

Mismo estilo que proyeccion_excel.py: Office Open XML escrito a mano (no hay
openpyxl en el equipo), con los valores de flujo_caja_modelo.py como caché y
recálculo completo al abrir. Uso, desde docs/negocio/:
    python3 flujo_caja_excel.py
"""
import math
import os
import sys
import zipfile
from xml.sax.saxutils import escape

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import flujo_caja_modelo as M  # noqa: E402

AQUI = os.path.dirname(os.path.abspath(__file__))
SALIDA = os.path.join(AQUI, "FLUJO-DE-CAJA.xlsx")
E = 1  # escenario de la caché: base
N = M.MESES
D = M.datos_artifact(E)
K = D["kpis"]
F = M.flujo(E, K["creditoEmpresa"])
FIL, SOC, EMP = F["filas"], F["soc"], F["emp"]
UNIT = M.factor_unitario(E)
BASE0 = M.flujo(E, 0)["filas"]

# ------------------------------------------------------------------ estilos
TITULO, SUBT, CAB, GRUPO, IN_N, IN_D, MOTIVO, PESOS, ENT, DEC, PESOS_B, TXT_B, TXT, PCT, GRIS_TXT, KPI = range(16)
STYLES = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="3"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0;\\-&quot;$&quot;#,##0"/><numFmt numFmtId="165" formatCode="#,##0.00"/><numFmt numFmtId="166" formatCode="0.0%"/></numFmts>
<fonts count="7">
<font><sz val="11"/><color rgb="FF0E2433"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="16"/><color rgb="FF0B3C5D"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><color rgb="FF0E2433"/><name val="Calibri"/><family val="2"/></font>
<font><sz val="10"/><color rgb="FF3E5A66"/><name val="Calibri"/><family val="2"/></font>
<font><sz val="11"/><color rgb="FF1F4E9E"/><name val="Calibri"/><family val="2"/></font>
<font><sz val="10"/><color rgb="FF8A9BA3"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="13"/><color rgb="FF0B3C5D"/><name val="Calibri"/><family val="2"/></font>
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
<cellXfs count="16">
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
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="0" fontId="5" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="164" fontId="6" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>"""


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
    if cache is None or (isinstance(cache, float) and not math.isfinite(cache)):
        return f'<c r="{ref}" s="{estilo}"><f>{escape(formula)}</f></c>'
    return f'<c r="{ref}" s="{estilo}"><f>{escape(formula)}</f><v>{cache}</v></c>'


def hoja(filas, anchos, extra_despues="", congelar=None, col_congelar=None, alto=None):
    cols = "".join(f'<col min="{i}" max="{i}" width="{w}" customWidth="1"/>' for i, w in enumerate(anchos, 1))
    vista = '<sheetView workbookViewId="0">'
    if congelar and col_congelar:
        vista += (f'<pane xSplit="{col_congelar}" ySplit="{congelar - 1}" topLeftCell="{col(col_congelar + 1)}{congelar}" '
                  'activePane="bottomRight" state="frozen"/>')
    elif congelar:
        vista += f'<pane ySplit="{congelar - 1}" topLeftCell="A{congelar}" activePane="bottomLeft" state="frozen"/>'
    vista += "</sheetView>"
    # alto fijo: el gráfico se ancla por fila y un alto automático lo descuadra en LibreOffice
    attr = f' ht="{alto}" customHeight="1"' if alto else ""
    datos = "".join(f'<row r="{r}"{attr}>{"".join(cs)}</row>' for r, cs in sorted(filas.items()))
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            f'<sheetViews>{vista}</sheetViews><cols>{cols}</cols><sheetData>{datos}</sheetData>'
            '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>'
            f'{extra_despues}</worksheet>')


# --------------------------------------------------------------- Supuestos
# (clave, etiqueta, formato, motivo). Clave None = título de grupo.
FILAS_SUP = [
    (None, "Volumen (por escenario)", None, None),
    ("prov1", "Proveedores activos en el mes 1", "n", "Proyección de ganancias (PROYECCION-DE-GANANCIAS.md): QA tiene 8 proveedores de prueba."),
    ("prov12", "Proveedores activos en el mes 12", "n", "Proyección de ganancias. Supuesto."),
    ("prov36", "Proveedores activos en el mes 36", "n", "Proyección de ganancias. Supuesto."),
    ("prov60", "Proveedores activos en el mes 60", "n", "Nuevo: del mes 36 al 60 se crece a la mitad del ritmo de los meses 12 a 36 (prudente)."),
    ("comp1", "Compradores activos en el mes 1", "n", "Proyección de ganancias: clientes que traen los propios proveedores."),
    ("comp12", "Compradores activos en el mes 12", "n", "Proyección: base = 0,1 % de los 146.000 almacenes de barrio (Sercotec)."),
    ("comp36", "Compradores activos en el mes 36", "n", "Proyección: base = 0,4 % de los almacenes de barrio."),
    ("comp60", "Compradores activos en el mes 60", "n", "Nuevo: mitad del ritmo de los meses 12 a 36. Base = 0,56 % de los almacenes."),
    ("freq", "Órdenes por comprador al mes", "d", "Proyección: un almacén repone cada semana o quince días."),
    ("ticket", "Ticket promedio por orden, sin despacho ($)", "n", "Proyección: promedio de las órdenes de la base local."),
    ("despacho", "Despacho promedio por orden ($)", "n", "Base local. Webpay cobra sobre el total."),
    (None, "Ingresos (por escenario)", None, None),
    ("com", "Comisión por venta (%)", "d", "Decidido el 07-12: 8 % + IVA."),
    ("gracia", "Meses sin comisión de cada proveedor nuevo", "n", "Decidido el 07-12. Solo la comisión; los planes se cobran desde el mes 1 (11-12)."),
    ("premPct", "Proveedores con plan Premium (%)", "d", "Supuesto de la proyección."),
    ("premPrecio", "Precio del plan Premium, neto ($ al mes)", "n", "Decidido: $29.990 + IVA."),
    ("empPct", "Proveedores con plan Empresa (%)", "d", "Supuesto de la proyección."),
    ("empPrecio", "Precio del plan Empresa, neto ($ al mes)", "n", "Decidido el 11-12: $59.990 + IVA."),
    ("antPct", "Proveedores que piden liquidación anticipada en el mes (%)", "d", "Nuevo, supuesto conservador: la mayoría espera el depósito del martes."),
    ("antVeces", "Veces al mes que la pide quien la usa", "d", "Nuevo, supuesto. Cada vez adelanta una semana de ventas."),
    (None, "Costos que ya estaban (por escenario)", None, None),
    ("credito", "Pagos con tarjeta de crédito (%)", "d", "El resto con débito. Supuesto de la proyección."),
    ("tc", "Tarifa Webpay crédito (%)", "d", "Comercios nuevos desde el 1-sep-2026 (COMO-GANA-DINERO.md). Sin cargo fijo mensual."),
    ("td", "Tarifa Webpay débito (%)", "d", "Comercios nuevos desde el 1-sep-2026."),
    ("mkt", "Marketing ($ al mes)", "n", "Proyección: pregunta abierta para el equipo."),
    ("sueldos", "Sueldos del equipo ($ al mes, total)", "n", "Proyección: 3 personas a medio tiempo, $500.000 c/u. Pregunta abierta."),
    ("otros", "Contabilidad y herramientas ($ al mes)", "n", "Proyección: contador pyme y servicios menores."),
    (None, "Liquidación anticipada: comisión por tramos (neta)", None, None),
    ("antLimite1", "Tramo 1: anticipos bajo este monto ($)", "n", "Hasta $299.999."),
    ("antFijo", "Tramo 1: cargo fijo ($)", "n", "$3.000 por anticipo."),
    ("antPct2", "Tramo 2: % del monto", "d", "De $300.000 a $1.999.999: 1,5 %..."),
    ("antTope2", "Tramo 2: tope ($)", "n", "...con tope de $10.000."),
    ("antLimite2", "Tramo 3: desde este monto ($)", "n", "Desde $2.000.000."),
    ("antPct3", "Tramo 3: % del monto, sin tope", "d", "1 %."),
    (None, "Costos nuevos", None, None),
    ("dolar", "Dólar ($)", "n", "SII, dólar observado del 1-dic-2026."),
    ("infra1", "DigitalOcean, meses 1 a 12 (US$ al mes)", "d", "Pasos 1 a 4 de INFRA-OBJETIVO.md: MySQL administrado 15,15 + Spaces 5 + droplet de 2 GB 12 (con Redis en contenedor). Static Sites y Cloudflare, gratis."),
    ("infra2", "DigitalOcean, meses 13 a 36 (US$ al mes)", "d", "Infraestructura objetivo completa de INFRA-OBJETIVO.md (App Platform, worker, MySQL, Valkey, Spaces): ≈ US$71."),
    ("infra3", "DigitalOcean, meses 37 a 60 (US$ al mes)", "d", "Techo del rango realista de INFRA-OBJETIVO.md (nodos de reserva y autoscaling): US$150."),
    ("dominio", "Dominio .cl en NIC Chile ($ al año)", "n", "NIC Chile. Cloudflare Free: $0."),
    ("correosOrden", "Correos por orden", "d", "Confirmación al comprador, aviso al proveedor, pago y despacho."),
    ("correosUsuario", "Correos por usuario activo al mes", "d", "Recuperación de clave, alertas y avisos de liquidación."),
    ("brevoUmbral", "Correos al mes que caben en Brevo Free", "n", "Brevo Free: 300 al día. Se usa 300 × 20 días hábiles = 6.000, porque los correos se concentran en días hábiles."),
    ("brevoPago", "Brevo pagado al pasar el umbral (US$ al mes)", "d", "Supuesto, plan Starter de Brevo: confirmar en brevo.com/pricing antes de contratar."),
    ("iaCosto", "Costo por lectura de lista con IA (US$)", "d", "IA-LISTA-DE-PRECIOS.md: lista de 30 productos con Claude Opus 5.5 ≈ US$0,10."),
    ("iaUsoBasico", "Proveedores Básico que usan la IA en el mes (%)", "d", "Supuesto. El Básico tiene tope de 3 lecturas."),
    ("iaLectBasico", "Lecturas al mes de quien la usa en el Básico", "d", "Supuesto, bajo el tope de 3 (PLANES-DEL-PROVEEDOR.md)."),
    ("iaLectPago", "Lecturas al mes de un Premium o Empresa", "d", "Supuesto: sin tope, uso razonable."),
    ("factMes", "Mes desde el que se paga facturación electrónica", "n", "Supuesto visible. Meses 1-6: facturador gratuito del SII (pocos documentos). Desde el 7 parte la comisión y se integra un proveedor de DTE por API."),
    ("factCosto", "Proveedor de facturación electrónica ($ al mes, neto)", "n", "Supuesto, ≈ 1 UF al mes de un proveedor de DTE con API. Cotizar antes de decidir."),
    ("puestaMarcha", "Puesta en marcha, solo el mes 1 ($)", "n", "Registro de marca en INAPI (≈ 3 UTM), cuenta de Google Play (US$25) y gastos legales menores. Empresa en un Día: gratis."),
    ("impuesto", "Impuesto de primera categoría (%)", "d", "25 %, con pérdidas de arrastre. Se devenga mes a mes (en la realidad, PPM y declaración en abril). Confirmar régimen con un contador."),
    (None, "Créditos de los socios (consumo)", None, None),
    ("socios", "Integrantes que piden crédito", "n", "Los 3 integrantes del equipo."),
    ("socioMonto", "Monto de cada crédito ($)", "n", "Decidido para el ejercicio: $3.000.000 cada uno."),
    ("socioTasa", "Tasa mensual (%)", "d", "Supuesto: ≈ 1,8 % mensual (≈ 24 % anual), crédito de consumo."),
    ("socioCuotas", "Cuotas", "n", "36 cuotas, sistema francés. Las paga el flujo del proyecto."),
    ("socioMes", "Mes del desembolso", "n", "Mes 1; la primera cuota, el mes siguiente."),
    (None, "Crédito de la empresa", None, None),
    ("empTasa", "Tasa mensual (%)", "d", "Supuesto: crédito PYME con garantía Fogape ≈ 1,2 % mensual."),
    ("empPlazo", "Plazo total en meses (incluye la gracia)", "n", "48 meses."),
    ("empGracia", "Meses de gracia (solo intereses)", "n", "6 meses; después, cuotas francesas hasta completar el plazo."),
    ("empMes", "Mes del desembolso", "n", "Mes 1."),
    ("timbres", "Impuesto de timbres y estampillas (% del monto)", "d", "0,8 % para créditos de más de un año; se descuenta del desembolso (ambos créditos)."),
    ("colchon", "Colchón: saldo de caja mínimo en todos los meses ($)", "n", "Decidido para el ejercicio: $1.000.000."),
    ("redondeo", "Redondear el crédito hacia arriba a múltiplos de ($)", "n", "$500.000."),
    (None, "Evaluación", None, None),
    ("tasaDesc", "Tasa de descuento anual para el VAN (%)", "d", "Supuesto: 25 % anual, costo de oportunidad de un emprendimiento; sobre el costo del crédito de consumo (≈ 24 %)."),
]
ESCENARIO_FILA, GASTOS_FILA = 4, 5
# Palancas del escenario de gastos (12-12): columna B = actual (fórmula que lee el supuesto de arriba),
# C = ajustado (editable), E = la que elige el selector «gastos».
PALANCAS = [
    ("g_sueldoT1", "sueldoT1", "Sueldos del equipo, tramo 1 ($ al mes, total)", "n", "sueldos", "Ajustado: los socios no se pagan sueldo el primer año (aporte de trabajo); viven de otra fuente."),
    ("g_sueldoDesde2", "sueldoDesde2", "Sueldos: mes en que parte el tramo 2", "n", "13", "Mes 13: después del equilibrio del ajustado (mes 7)."),
    ("g_sueldoT2", "sueldoT2", "Sueldos, tramo 2 ($ al mes, total)", "n", "sueldos", "Ajustado: medio sueldo, $250.000 por socio."),
    ("g_sueldoDesde3", "sueldoDesde3", "Sueldos: mes en que parte el tramo 3", "n", "25", "Mes 25."),
    ("g_sueldoT3", "sueldoT3", "Sueldos, tramo 3 ($ al mes, total)", "n", "sueldos", "Sueldo completo: $500.000 por socio, como en el actual."),
    ("g_mktT1", "mktT1", "Marketing, tramo 1 ($ al mes)", "n", "mkt", "Ajustado: los primeros 6 meses la captación es en terreno, por los socios (proveedores ancla)."),
    ("g_mktDesde2", "mktDesde2", "Marketing: mes en que parte el tramo 2", "n", "7", "Mes 7: termina la gracia de los primeros proveedores."),
    ("g_mktT2", "mktT2", "Marketing, tramo 2 ($ al mes)", "n", "mkt", "Ajustado: $200.000 mientras se valida la captación pagada."),
    ("g_mktDesde3", "mktDesde3", "Marketing: mes en que parte el tramo 3", "n", "19", "Mes 19."),
    ("g_mktT3", "mktT3", "Marketing, tramo 3 ($ al mes)", "n", "mkt", "Igual que el actual: $300.000."),
    ("g_otrosT1", "otrosT1", "Contabilidad y herramientas, tramo 1 ($ al mes)", "n", "otros", "Ajustado: contador por boleta de honorarios el primer año, con pocos documentos."),
    ("g_otrosDesde2", "otrosDesde2", "Contabilidad: mes en que parte el tramo 2", "n", "13", "Mes 13."),
    ("g_otrosT2", "otrosT2", "Contabilidad y herramientas, tramo 2 ($ al mes)", "n", "otros", "Igual que el actual: $80.000."),
    ("g_infra1", "infra1", "DigitalOcean, tramo 1 (US$ al mes)", "d", "infra1", "Ajustado: nivel QA (un droplet de 2 GB US$12 + Spaces US$5 para respaldos fuera) mientras haya pocos proveedores."),
    ("g_infraDesde2", "infraDesde2", "DigitalOcean: mes en que parte el tramo 2", "n", "13", "Ajustado: mes 19, cuando el base llega a ~30 proveedores."),
    ("g_infra2", "infra2", "DigitalOcean, tramo 2 (US$ al mes)", "d", "infra2", "Infraestructura objetivo (INFRA-OBJETIVO.md): ~US$71."),
    ("g_infraDesde3", "infraDesde3", "DigitalOcean: mes en que parte el tramo 3", "n", "37", "Ajustado: mes 49, cuando el base llega a ~70 proveedores."),
    ("g_infra3", "infra3", "DigitalOcean, tramo 3 (US$ al mes)", "d", "infra3", "Techo del rango: US$150."),
    ("g_factMes", "factMes", "Mes desde el que se paga facturación electrónica", "n", "factMes", "Ajustado: mes 13; hasta ~20 proveedores alcanza el facturador gratuito del SII."),
    ("g_socioMonto", "socioMonto", "Monto de cada crédito de socio ($)", "n", "socioMonto", "Ajustado: $2.000.000 c/u alcanza para el colchón de $1 M sin crédito de empresa."),
]
FILA_SUP, r = {}, 7
for clave, *_ in FILAS_SUP:
    if clave:
        FILA_SUP[clave] = r
    r += 1
FILA_PAL = r + 1  # título del grupo de palancas en r
for nombre, *_ in PALANCAS:
    FILA_SUP[nombre] = FILA_PAL
    FILA_PAL += 1
r = FILA_PAL
FILA_TDM, FILA_OVR = r + 1, r + 2  # tasa mensual equivalente (fórmula) y monto manual del crédito

s1 = {1: [c_txt("A1", "Cotizapp · Flujo de caja a 60 meses con créditos · supuestos", TITULO)],
      2: [c_txt("A2", "Edita solo las celdas azules: todo el libro se recalcula. Cada supuesto tiene un nombre (columna G) "
                      "que usan las fórmulas. Motivos en docs/negocio/FLUJO-DE-CAJA.md.", SUBT)],
      ESCENARIO_FILA: [c_txt(f"A{ESCENARIO_FILA}", "Escenario activo (1 = pesimista, 2 = base, 3 = optimista)", TXT_B),
                       c_num(f"E{ESCENARIO_FILA}", E + 1, IN_N), c_txt(f"F{ESCENARIO_FILA}",
                       "Las columnas Pesimista, Base y Optimista solo cambian el volumen, los ingresos y los costos que ya estaban.", MOTIVO),
                       c_txt(f"G{ESCENARIO_FILA}", "escenario", GRIS_TXT)],
      GASTOS_FILA: [c_txt(f"A{GASTOS_FILA}", "Escenario de gastos (1 = actual, 2 = ajustado)", TXT_B),
                    c_num(f"E{GASTOS_FILA}", 2 if M.GASTOS == "ajustado" else 1, IN_N), c_txt(f"F{GASTOS_FILA}",
                    "Elige la columna de las palancas de gasto (abajo, «Escenario de gastos»). No cambia ningún ingreso.", MOTIVO),
                    c_txt(f"G{GASTOS_FILA}", "gastos", GRIS_TXT)],
      6: [c_txt(f"{x}6", t, CAB) for x, t in zip("ABCDEFG", ["Supuesto", "Pesimista", "Base", "Optimista", "Valor usado",
                                                               "Motivo o fuente", "Nombre"])]}
r = 7
for clave, etiqueta, tipo, motivo in FILAS_SUP:
    if clave is None:
        s1[r] = [c_txt(f"A{r}", etiqueta, GRUPO)] + [c_txt(f"{x}{r}", "", GRUPO) for x in "BCDEFG"]
    else:
        est = IN_N if tipo == "n" else IN_D
        if clave in M.POR_ESCENARIO:
            vals = M.POR_ESCENARIO[clave]
            s1[r] = [c_txt(f"A{r}", etiqueta)] + [c_num(f"{x}{r}", vals[i], est) for i, x in enumerate("BCD")] + [
                c_fx(f"E{r}", f"INDEX(B{r}:D{r},escenario)", vals[E], DEC if tipo == "d" else ENT)]
        else:
            s1[r] = [c_txt(f"A{r}", etiqueta)] + [c_txt(f"{x}{r}", "—", GRIS_TXT) for x in "BCD"] + [
                c_num(f"E{r}", M.UNICO[clave], est)]
        s1[r] += [c_txt(f"F{r}", motivo, MOTIVO), c_txt(f"G{r}", clave, GRIS_TXT)]
    r += 1
PAL_A, PAL_B = M.palancas(E, "actual"), M.palancas(E, "ajustado")
s1[r] = [c_txt(f"A{r}", "Escenario de gastos: palancas (B = actual, C = ajustado; E = la que elige el selector «gastos»)", GRUPO)] + [c_txt(f"{x}{r}", "", GRUPO) for x in "BCDEFG"]
for nombre, clave, etiqueta, tipo, actual, motivo in PALANCAS:
    fr = FILA_SUP[nombre]
    est = IN_N if tipo == "n" else IN_D
    va, vb = PAL_A[clave], PAL_B[clave]
    s1[fr] = [c_txt(f"A{fr}", etiqueta), c_fx(f"B{fr}", actual, va, DEC if tipo == "d" else ENT), c_num(f"C{fr}", vb, est),
              c_txt(f"D{fr}", "—", GRIS_TXT), c_fx(f"E{fr}", f"INDEX(B{fr}:C{fr},gastos)", vb if M.GASTOS == "ajustado" else va, DEC if tipo == "d" else ENT),
              c_txt(f"F{fr}", motivo, MOTIVO), c_txt(f"G{fr}", nombre, GRIS_TXT)]
s1[FILA_TDM - 1] = [c_txt(f"A{FILA_TDM - 1}", "Calculados y ajustes", GRUPO)] + [c_txt(f"{x}{FILA_TDM - 1}", "", GRUPO) for x in "BCDEFG"]
s1[FILA_TDM] = [c_txt(f"A{FILA_TDM}", "Tasa de descuento mensual equivalente"), c_fx(f"E{FILA_TDM}", "(1+tasaDesc/100)^(1/12)-1",
                K["tasaDescMensual"], PCT), c_txt(f"F{FILA_TDM}", "Fórmula: no se edita.", MOTIVO), c_txt(f"G{FILA_TDM}", "tasaMensual", GRIS_TXT)]
s1[FILA_OVR] = [c_txt(f"A{FILA_OVR}", "Monto del crédito empresa a usar ($): vacío = el calculado"), c_txt(f"E{FILA_OVR}", "", IN_N),
                c_txt(f"F{FILA_OVR}", "Para probar otro monto sin tocar el cálculo. Vacío, el libro usa el mínimo calculado (hoja Créditos).", MOTIVO),
                c_txt(f"G{FILA_OVR}", "montoManual", GRIS_TXT)]
# la celda vacía con estilo debe ser una celda sin valor, no un texto vacío
s1[FILA_OVR][1] = f'<c r="E{FILA_OVR}" s="{IN_N}"/>'
hoja_sup = hoja(s1, [52, 11, 11, 11, 13, 84, 13], congelar=7)

NOMBRES = {k: f"Supuestos!$E${v}" for k, v in FILA_SUP.items()}
NOMBRES.update(escenario=f"Supuestos!$E${ESCENARIO_FILA}", gastos=f"Supuestos!$E${GASTOS_FILA}", tasaMensual=f"Supuestos!$E${FILA_TDM}",
               montoManual=f"Supuestos!$E${FILA_OVR}")

# ------------------------------------------------------------------ Créditos
CR0 = 14  # primera fila de la tabla (mes 1)
cr = {1: [c_txt("A1", "Cotizapp · Créditos: 3 de consumo de los socios y uno a nombre de la empresa", TITULO)],
      2: [c_txt("A2", "Sistema francés. El crédito empresa se dimensiona con el flujo de $1 prestado (columnas O y P): "
                      "ver la columna AH de 'Flujo mensual'.", SUBT)]}
cache_cuota_unit = M.cuota_francesa(1.0, M.UNICO["empTasa"] / 100, M.UNICO["empPlazo"] - M.UNICO["empGracia"])
ULT = 5 + N  # última fila de 'Flujo mensual'
FILAS_CR = [
    (4, "Cuota de cada crédito de socio ($)", "g_socioMonto*(socioTasa/100)/(1-(1+socioTasa/100)^(-socioCuotas))", F["cuotaSoc"], PESOS, "cuotaSocio"),
    (5, "Cuotas de los socios al mes, total ($)", "socios*cuotaSocio", F["cuotaSoc"] * M.UNICO["socios"], PESOS, None),
    (6, "Monto exacto que pide la caja ($)", f"MAX('Flujo mensual'!$AH$6:$AH${ULT})", D["kpis"]["creditoExacto"], PESOS, None),
    (7, "Crédito empresa calculado, redondeado ($)",
     f'IF(B6>=1E+15,"no hay monto que alcance",ROUNDUP(B6/redondeo,0)*redondeo)', K["creditoEmpresa"], PESOS_B, "creditoCalculado"),
    (8, "Crédito empresa usado ($)", "IF(ISNUMBER(montoManual),montoManual,IF(ISNUMBER(creditoCalculado),creditoCalculado,0))",
     K["creditoEmpresa"], PESOS_B, "montoEmpresa"),
    (9, "Cuota del crédito empresa después de la gracia ($)",
     "montoEmpresa*cuotaUnitaria", F["cuotaEmp"], PESOS, "cuotaEmpresa"),
    (10, "Pago mensual en la gracia, solo intereses ($)", "montoEmpresa*empTasa/100", K["interesGraciaEmpresa"], PESOS, None),
    (11, "Cuota por cada $1 prestado a la empresa", "(empTasa/100)/(1-(1+empTasa/100)^(-(empPlazo-empGracia)))", cache_cuota_unit, DEC, "cuotaUnitaria"),
]
for fila, etiqueta, fx, cache, est, nombre in FILAS_CR:
    cr[fila] = [c_txt(f"A{fila}", etiqueta, TXT_B), c_fx(f"B{fila}", fx, cache, est)]
    if nombre:
        NOMBRES[nombre] = f"'Créditos'!$B${fila}"
        cr[fila].append(c_txt(f"C{fila}", nombre, GRIS_TXT))
cab_cr = ["Mes", "Socio: saldo inicial", "Socio: interés", "Socio: cuota", "Socio: amortización", "Socio: saldo final",
          "Socios: desembolso neto (los 3)", "Socios: cuotas (los 3)", "Empresa: saldo inicial", "Empresa: interés (gasto financiero)",
          "Empresa: amortización", "Empresa: pago del mes", "Empresa: saldo final", "Empresa: desembolso neto",
          "Flujo de $1 prestado", "Flujo acumulado de $1 prestado"]
cr[CR0 - 1] = [c_txt(f"{col(i)}{CR0 - 1}", t, CAB) for i, t in enumerate(cab_cr, 1)]
acu_u = 0.0
for i in range(N):
    r, m, p = CR0 + i, i + 1, CR0 + i - 1
    so, em = SOC[i], EMP[i]
    u = UNIT[i] - (UNIT[i - 1] if i else 0)
    g = M.UNICO
    cr[r] = [
        c_num(f"A{r}", m, ENT),
        c_fx(f"B{r}", "0" if i == 0 else f"IF(A{r}<=socioMes,0,F{p})", so["ini"], PESOS),
        c_fx(f"C{r}", f"IF(A{r}>socioMes,B{r}*socioTasa/100,0)", so["interes"], PESOS),
        c_fx(f"D{r}", f"IF(AND(A{r}>socioMes,A{r}<=socioMes+socioCuotas),cuotaSocio,0)", so["cuota"], PESOS),
        c_fx(f"E{r}", f"IF(A{r}>socioMes,D{r}-C{r},0)", so["amort"], PESOS),
        c_fx(f"F{r}", f"B{r}+IF(A{r}=socioMes,g_socioMonto,0)-E{r}", so["fin"], PESOS),
        c_fx(f"G{r}", f"IF(A{r}=socioMes,socios*g_socioMonto*(1-timbres/100),0)", FIL[i]["socDes"], PESOS),
        c_fx(f"H{r}", f"socios*D{r}", FIL[i]["socCuota"], PESOS),
        c_fx(f"I{r}", "0" if i == 0 else f"IF(A{r}<=empMes,0,M{p})", em["ini"], PESOS),
        c_fx(f"J{r}", f"IF(A{r}>empMes,I{r}*empTasa/100,0)", em["interes"], PESOS),
        c_fx(f"K{r}", f"IF(A{r}>empMes,L{r}-J{r},0)", em["amort"], PESOS),
        c_fx(f"L{r}", f"IF(AND(A{r}>empMes,A{r}<=empMes+empGracia),J{r},IF(AND(A{r}>empMes+empGracia,A{r}<=empMes+empPlazo),cuotaEmpresa,0))",
             em["cuota"], PESOS),
        c_fx(f"M{r}", f"I{r}+IF(A{r}=empMes,montoEmpresa,0)-K{r}", em["fin"], PESOS),
        c_fx(f"N{r}", f"IF(A{r}=empMes,montoEmpresa*(1-timbres/100),0)", FIL[i]["empDes"], PESOS),
        c_fx(f"O{r}", f"IF(A{r}=empMes,1-timbres/100,0)-IF(AND(A{r}>empMes,A{r}<=empMes+empGracia),empTasa/100,0)"
                      f"-IF(AND(A{r}>empMes+empGracia,A{r}<=empMes+empPlazo),cuotaUnitaria,0)", u, DEC),
        c_fx(f"P{r}", f"O{r}" if i == 0 else f"P{p}+O{r}", UNIT[i], DEC),
    ]
cr[CR0 + N + 1] = [c_txt(f"A{CR0 + N + 1}", "Total", TXT_B), c_fx(f"C{CR0 + N + 1}", f"SUM(C{CR0}:C{CR0 + N - 1})",
                   sum(s["interes"] for s in SOC), PESOS_B), c_fx(f"J{CR0 + N + 1}", f"SUM(J{CR0}:J{CR0 + N - 1})",
                   sum(e["interes"] for e in EMP), PESOS_B)]
hoja_cr = hoja(cr, [44] + [15] * 15, congelar=CR0, col_congelar=1)

# ------------------------------------------------------------ Flujo mensual
R0 = 6


def interp(m):
    return lambda a: (f"IF({m}<=12,{a}1+({a}12-{a}1)*({m}-1)/11,IF({m}<=36,{a}12+({a}36-{a}12)*({m}-12)/24,"
                      f"{a}36+({a}60-{a}36)*({m}-36)/24))")


def prev_sum(c, r):
    return "0" if r == R0 else f"SUM({c}${R0}:{c}{r - 1})"


COLS = [  # (encabezado, fórmula(r, cr), clave de caché o función(i), estilo)
    ("Mes", None, lambda i: i + 1, ENT),
    ("Año", lambda r, c: f"ROUNDUP(A{r}/12,0)", lambda i: (i // 12) + 1, ENT),
    ("Proveedores", lambda r, c: interp(f"A{r}")("prov"), "prov", DEC),
    ("Compradores", lambda r, c: interp(f"A{r}")("comp"), "comp", DEC),
    ("Órdenes", lambda r, c: f"D{r}*freq", "ord", DEC),
    ("Ventas (GMV)", lambda r, c: f"E{r}*ticket", "gmv", PESOS),
    ("Fracción que ya paga comisión", lambda r, c: f"IF(A{r}>gracia,MIN(1,{interp(f'(A{r}-gracia)')('prov')}/C{r}),0)", "fuera", DEC),
    ("Ingreso comisión", lambda r, c: f"F{r}*com/100*G{r}", "ingCom", PESOS),
    ("Ingreso planes", lambda r, c: f"C{r}*(premPct*premPrecio+empPct*empPrecio)/100", "ingPlanes", PESOS),
    ("Anticipo promedio (una semana de ventas)", lambda r, c: f"F{r}/C{r}/(52/12)", "montoAnt", PESOS),
    ("Ingreso liquidación anticipada", lambda r, c: f"C{r}*antPct/100*antVeces*IF(J{r}<antLimite1,antFijo,"
                                                    f"IF(J{r}<antLimite2,MIN(antTope2,J{r}*antPct2/100),J{r}*antPct3/100))", "ingAnt", PESOS),
    ("Ingresos totales", lambda r, c: f"H{r}+I{r}+K{r}", "ing", PESOS_B),
    ("Webpay (Transbank)", lambda r, c: f"E{r}*(ticket+despacho)*(credito/100*tc+(1-credito/100)*td)/100", "cWeb", PESOS),
    ("DigitalOcean", lambda r, c: f"IF(A{r}<g_infraDesde2,g_infra1,IF(A{r}<g_infraDesde3,g_infra2,g_infra3))*dolar", "cInfra", PESOS),
    ("Correos enviados", lambda r, c: f"E{r}*correosOrden+(C{r}+D{r})*correosUsuario", "correos", ENT),
    ("Brevo", lambda r, c: f"IF(O{r}>brevoUmbral,brevoPago*dolar,0)", "cCorreo", PESOS),
    ("Lecturas con IA", lambda r, c: f"C{r}*(1-(premPct+empPct)/100)*iaUsoBasico/100*iaLectBasico+C{r}*(premPct+empPct)/100*iaLectPago",
     "lecturas", DEC),
    ("IA (Anthropic)", lambda r, c: f"Q{r}*iaCosto*dolar", "cIa", PESOS),
    ("Facturación electrónica", lambda r, c: f"IF(A{r}>=g_factMes,factCosto,0)", "cFact", PESOS),
    ("Dominio .cl y Cloudflare", lambda r, c: "dominio/12", "cDom", PESOS),
    ("Sueldos", lambda r, c: f"IF(A{r}<g_sueldoDesde2,g_sueldoT1,IF(A{r}<g_sueldoDesde3,g_sueldoT2,g_sueldoT3))", "cSueldos", PESOS),
    ("Marketing", lambda r, c: f"IF(A{r}<g_mktDesde2,g_mktT1,IF(A{r}<g_mktDesde3,g_mktT2,g_mktT3))", "cMkt", PESOS),
    ("Contabilidad y herramientas", lambda r, c: f"IF(A{r}<g_otrosDesde2,g_otrosT1,g_otrosT2)", "cOtros", PESOS),
    ("Puesta en marcha", lambda r, c: f"IF(A{r}=1,puestaMarcha,0)", "cMarcha", PESOS),
    ("Costos totales", lambda r, c: f"M{r}+N{r}+P{r}+R{r}+S{r}+T{r}+U{r}+V{r}+W{r}+X{r}", "cost", PESOS_B),
    ("Resultado operacional", lambda r, c: f"L{r}-Y{r}", "ebitda", PESOS_B),
    ("Impuesto, sin financiamiento", lambda r, c: f"impuesto/100*(MAX(0,SUM(Z${R0}:Z{r}))-MAX(0,{prev_sum('Z', r)}))", "impSf", PESOS),
    ("Flujo sin financiamiento", lambda r, c: f"Z{r}-AA{r}", "flujoSf", PESOS_B),
    ("Saldo de caja sin financiamiento", lambda r, c: f"AB{r}" if r == R0 else f"AC{r - 1}+AB{r}", "saldoSf", PESOS_B),
    ("Créditos socios: desembolso neto", lambda r, c: f"'Créditos'!G{c}", "socDes", PESOS),
    ("Créditos socios: cuotas", lambda r, c: f"'Créditos'!H{c}", "socCuota", PESOS),
    ("Saldo con los créditos de socios, sin crédito empresa",
     lambda r, c: (f"AB{r}" if r == R0 else f"AF{r - 1}+AB{r}") + f"+AD{r}-AE{r}", "saldoSoc", PESOS),
    ("Flujo acumulado de $1 prestado a la empresa", lambda r, c: f"'Créditos'!P{c}", lambda i: UNIT[i], DEC),
    ("Crédito empresa que pide este mes", lambda r, c: f"IF(AF{r}>=colchon,0,IF(AG{r}>0,(colchon-AF{r})/AG{r},1E+15))", "req", PESOS),
    ("Crédito empresa: desembolso neto", lambda r, c: f"'Créditos'!N{c}", "empDes", PESOS),
    ("Crédito empresa: intereses (gasto financiero)", lambda r, c: f"'Créditos'!J{c}", "empInt", PESOS),
    ("Crédito empresa: amortización", lambda r, c: f"'Créditos'!K{c}", "empAmort", PESOS),
    ("Impuesto, con financiamiento (intereses deducibles)",
     lambda r, c: f"impuesto/100*(MAX(0,SUM(Z${R0}:Z{r})-SUM(AJ${R0}:AJ{r}))-MAX(0,{prev_sum('Z', r)}-{prev_sum('AJ', r)}))", "impCf", PESOS),
    ("Flujo con financiamiento", lambda r, c: f"Z{r}-AL{r}+AD{r}-AE{r}+AI{r}-AJ{r}-AK{r}", "flujoCf", PESOS_B),
    ("Saldo de caja con financiamiento", lambda r, c: f"AM{r}" if r == R0 else f"AN{r - 1}+AM{r}", "saldoCf", PESOS_B),
    ("Colchón", lambda r, c: "colchon", lambda i: M.UNICO["colchon"], PESOS),
    ("Flujo sin financiamiento, descontado", lambda r, c: f"AB{r}/(1+tasaMensual)^A{r}", "disc", PESOS),
    ("Acumulado descontado", lambda r, c: f"AP{r}" if r == R0 else f"AQ{r - 1}+AP{r}", "discAc", PESOS),
]
assert col(len(COLS)) == "AQ", col(len(COLS))
# cachés auxiliares
tm = K["tasaDescMensual"]
acum_d = 0.0
for i, x in enumerate(FIL):
    s0 = BASE0[i]["saldoSoc"]
    x["req"] = 0.0 if s0 >= M.UNICO["colchon"] else ((M.UNICO["colchon"] - s0) / UNIT[i] if UNIT[i] > 0 else 1e15)
    x["disc"] = x["flujoSf"] / (1 + tm) ** x["m"]
    acum_d += x["disc"]
    x["discAc"] = acum_d

fm = {1: [c_txt("A1", "Cotizapp · Flujo de caja mensual a 60 meses (KAN-205)", TITULO)],
      2: [c_txt("A2", "Todo sale de la hoja Supuestos y de Créditos. Pesos, netos de IVA. Escenario activo en Supuestos!E4.", SUBT)],
      3: [c_txt("C3", "Operación", GRUPO), c_txt("AA3", "Sin financiamiento", GRUPO), c_txt("AD3", "Financiamiento y dimensionamiento", GRUPO),
          c_txt("AP3", "VAN", GRUPO)],
      R0 - 1: [c_txt(f"{col(j)}{R0 - 1}", h, CAB) for j, (h, *_) in enumerate(COLS, 1)]}
for i in range(N):
    r, c = R0 + i, CR0 + i
    celdas = []
    for j, (h, fx, cache, est) in enumerate(COLS, 1):
        ref = f"{col(j)}{r}"
        v = cache(i) if callable(cache) else FIL[i][cache]
        celdas.append(c_num(ref, v, est) if fx is None else c_fx(ref, fx(r, c), v, est))
    fm[r] = celdas
hoja_fm = hoja(fm, [6, 5] + [14] * (len(COLS) - 2), congelar=R0, col_congelar=1)

# ------------------------------------------------------------------ Resumen
RG = lambda x: f"'Flujo mensual'!${x}${R0}:${x}${ULT}"
A_, Z_, AC_, AN_, AH_, AB_, AM_, AQ_ = (RG(x) for x in ("A", "Z", "AC", "AN", "AH", "AB", "AM", "AQ"))
ant = D["anterior"]
ESCN = ["Pesimista", "Base", "Optimista"]
filas_res = [
    ("Escenario activo", 'CHOOSE(escenario,"Pesimista","Base","Optimista")', ESCN[E], TXT_B, "Se cambia en Supuestos!E4."),
    ("Inversión máxima sin financiamiento", f"-MIN(0,MIN({AC_}))", K["inversionMaxima"], KPI, "El peor saldo de caja si nadie presta nada."),
    ("Mes de la inversión máxima", f"INDEX({A_},MATCH(MIN({AC_}),{AC_},0))", K["mesInversionMaxima"], ENT, None),
    ("Aporte de los socios (3 créditos de consumo)", "socios*g_socioMonto", M.UNICO["socios"] * M.palancas(E)["socioMonto"], PESOS, None),
    ("Crédito empresa calculado", "creditoCalculado", K["creditoEmpresa"], KPI,
     "Mínimo, redondeado a $500.000, para que el saldo nunca baje del colchón (Créditos!B7)."),
    ("Mes que define el monto del crédito", f'IF(MAX({AH_})=0,"no hace falta crédito",MATCH(MAX({AH_}),{AH_},0))', "no hace falta crédito" if not K["creditoExacto"] else K["mesCritico"], ENT, "El mes en que la caja queda más justa."),
    ("Cuota de cada crédito de socio", "cuotaSocio", K["cuotaSocio"], PESOS, None),
    ("Cuotas de los 3 socios al mes", "socios*cuotaSocio", K["cuotaSociosTotal"], PESOS, None),
    ("Pago del crédito empresa en la gracia (solo intereses)", "montoEmpresa*empTasa/100", K["interesGraciaEmpresa"], PESOS, None),
    ("Cuota del crédito empresa después de la gracia", "cuotaEmpresa", K["cuotaEmpresa"], PESOS, None),
    ("Mes de equilibrio (resultado operacional ≥ 0)",
     f'IF(COUNTIF({Z_},">=0")=0,"no llega",_xlfn.MINIFS({A_},{Z_},">=0"))', K["equilibrio"], ENT, None),
    ("Mes en que la caja vuelve a positivo sin crédito (payback simple)",
     f'IF(COUNTIFS({AC_},">=0",{A_},">1")=0,"no en 60 meses",_xlfn.MINIFS({A_},{AC_},">=0",{A_},">1"))', K["cajaPositivaSinCredito"], ENT, None),
    ("Payback descontado",
     f'IF(COUNTIFS({AQ_},">=0",{A_},">1")=0,"no en 60 meses",_xlfn.MINIFS({A_},{AQ_},">=0",{A_},">1"))', K["paybackDescontado"], ENT, None),
    ("Saldo mínimo con financiamiento", f"MIN({AN_})", K["saldoMinimo"], KPI, None),
    ("Mes del saldo mínimo", f"INDEX({A_},MATCH(MIN({AN_}),{AN_},0))", K["mesSaldoMinimo"], ENT, None),
    ("¿El saldo respeta el colchón todos los meses?", f'IF(MIN({AN_})>=colchon,"Sí","No")', "Sí", TXT_B, None),
    ("VAN del proyecto, sin financiamiento", f"NPV(tasaMensual,{AB_})", K["vanProyecto"], KPI, "Tasa de descuento: Supuestos (25 % anual). Sin valor residual."),
    ("VAN con financiamiento", f"NPV(tasaMensual,{AM_})", K["vanConFin"], PESOS, "Suma el efecto de los créditos (más baratos que la tasa de descuento)."),
    ("TIR mensual del proyecto", f'IFERROR(IRR({AB_}),"no calculable")', K["tirMensual"], PCT, None),
    ("TIR anual del proyecto", f'IFERROR((1+IRR({AB_}))^12-1,"no calculable")', K["tirAnual"], PCT,
     "Alta porque la inversión es chica frente a los flujos de los años 3 a 5. Con financiamiento no aplica: el flujo parte positivo."),
    ("Intereses pagados, crédito empresa", f"SUM('Créditos'!J{CR0}:J{CR0 + N - 1})", K["interesesEmpresa"], PESOS, None),
    ("Intereses pagados, créditos de socios", f"socios*SUM('Créditos'!C{CR0}:C{CR0 + N - 1})", K["interesesSocios"], PESOS, None),
    ("Saldo de caja al mes 60, sin financiamiento", f"INDEX({AC_},60)", K["saldo60Sf"], PESOS, None),
    ("Saldo de caja al mes 60, con financiamiento", f"INDEX({AN_},60)", K["saldo60Cf"], PESOS, None),
]
rs = {1: [c_txt("A1", "Cotizapp · Flujo de caja con créditos · resumen", TITULO)],
      2: [c_txt("A2", "Supuestos por validar con el equipo. Cambia la hoja Supuestos y todo se recalcula.", SUBT)],
      4: [c_txt("A4", "Indicador", CAB), c_txt("B4", "Valor", CAB), c_txt("C4", "Nota", CAB)]}
r = 5
for etiqueta, fx, cache, est, nota in filas_res:
    rs[r] = [c_txt(f"A{r}", etiqueta, TXT_B), c_fx(f"B{r}", fx, cache, est)] + ([c_txt(f"C{r}", nota, MOTIVO)] if nota else [])
    r += 1
r += 1
rs[r] = [c_txt(f"A{r}", "Comparación con la proyección anterior (escenario base)", CAB), c_txt(f"B{r}", "Anterior (11-12)", CAB),
         c_txt(f"C{r}", "Este flujo", CAB)]
COMP = [
    ("Mes de equilibrio", ant["equilibrio_mensual"], f"B{5 + 10}", K["equilibrio"], ENT),
    ("Recupera la inversión (caja ≥ 0 sin crédito)", ant["recupera_inversion"], f"B{5 + 11}", K["cajaPositivaSinCredito"], ENT),
    ("Inversión máxima", ant["inversion_maxima"], "B6", K["inversionMaxima"], PESOS),
    ("Resultado operacional acumulado al mes 36 (antes de impuesto)", ant["acum_m36"], f"SUM('Flujo mensual'!$Z${R0}:$Z${R0 + 35})", K["ebitda36"], PESOS),
]
for etq, va, fx, vn, est in COMP:
    r += 1
    rs[r] = [c_txt(f"A{r}", etq, TXT_B), c_num(f"B{r}", va, est), c_fx(f"C{r}", fx, vn, est)]
r += 1
rs[r] = [c_txt(f"A{r}", "La columna «Anterior» es fija: sale de PROYECCION-DE-GANANCIAS.md (36 meses, sin costos nuevos, sin créditos ni impuesto).", SUBT)]
r += 2
rs[r] = [c_txt(f"A{r}", "Escenario de gastos: actual contra ajustado (escenario base)", CAB), c_txt(f"B{r}", "Actual", CAB), c_txt(f"C{r}", "Ajustado", CAB)]
COMP_G = [("Inversión máxima sin financiamiento", "inversionMaxima", PESOS), ("Crédito de la empresa necesario", "creditoEmpresa", PESOS),
          ("Mes de equilibrio", "equilibrio", ENT), ("Caja positiva sin crédito (payback)", "cajaPositivaSinCredito", ENT),
          ("Saldo mínimo con los créditos", "saldoMinimo", PESOS), ("VAN al 25 % anual", "vanProyecto", PESOS), ("TIR anual", "tirAnual", PCT)]
_g = M.GASTOS
M.GASTOS = "actual"; KA_ = M.kpis(E)
M.GASTOS = "ajustado"; KB_ = M.kpis(E)
M.GASTOS = _g
for etq, k_, est in COMP_G:
    r += 1
    rs[r] = [c_txt(f"A{r}", etq, TXT_B), c_num(f"B{r}", KA_[k_], est), c_num(f"C{r}", KB_[k_], est)]
r += 1
rs[r] = [c_txt(f"A{r}", "Tabla fija, calculada con flujo_caja_modelo.py. Para ver el flujo completo de un escenario, cambia «gastos» en Supuestos (fila 5): todo el libro se recalcula.", SUBT)]
r += 0
if False:
    rs[r] = [c_txt(f"A{r}", "La columna «Anterior» es fija: sale de PROYECCION-DE-GANANCIAS.md (36 meses, sin costos nuevos, sin créditos ni impuesto).", SUBT)]
FILA_GRAF = r + 2
rs[FILA_GRAF - 1] = [c_txt(f"A{FILA_GRAF - 1}", "Saldo de caja mes a mes: sin financiamiento, con los créditos y el colchón de $1.000.000.", SUBT)]
hoja_res = hoja(rs, [64, 22, 100], extra_despues='<drawing r:id="rId1"/>', alto=30)

# ------------------------------------------------------------------ gráfico
SERIES = [("AC", "Sin financiamiento", "F47230", 22225, "saldoSf"), ("AN", "Con los créditos", "0B3C5D", 38100, "saldoCf"),
          ("AO", "Colchón", "1FA6A0", 15875, None)]


def serie(idx, c, nombre, color, ancho, clave):
    vals = [FIL[i][clave] if clave else M.UNICO["colchon"] for i in range(N)]
    cat = "".join(f'<c:pt idx="{i}"><c:v>{i + 1}</c:v></c:pt>' for i in range(N))
    pts = "".join(f'<c:pt idx="{i}"><c:v>{round(v)}</c:v></c:pt>' for i, v in enumerate(vals))
    guion = '<a:prstDash val="dash"/>' if clave is None else ""
    return (f'<c:ser><c:idx val="{idx}"/><c:order val="{idx}"/><c:tx><c:v>{nombre}</c:v></c:tx>'
            f'<c:spPr><a:ln w="{ancho}" cap="rnd"><a:solidFill><a:srgbClr val="{color}"/></a:solidFill>{guion}<a:round/></a:ln></c:spPr>'
            '<c:marker><c:symbol val="none"/></c:marker>'
            f"<c:cat><c:numRef><c:f>'Flujo mensual'!$A${R0}:$A${ULT}</c:f><c:numCache><c:formatCode>General</c:formatCode>"
            f'<c:ptCount val="{N}"/>{cat}</c:numCache></c:numRef></c:cat>'
            f"<c:val><c:numRef><c:f>'Flujo mensual'!${c}${R0}:${c}${ULT}</c:f><c:numCache><c:formatCode>General</c:formatCode>"
            f'<c:ptCount val="{N}"/>{pts}</c:numCache></c:numRef></c:val><c:smooth val="0"/></c:ser>')


def texto_eje(t):
    return (f'<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1000" b="0"/></a:pPr>'
            f'<a:r><a:rPr lang="es-CL" sz="1000" b="0"/><a:t>{t}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>')


GRIS = '<c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="D9D9D9"/></a:solidFill></a:ln></c:spPr>'
CHART = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<c:roundedCorners val="0"/>
<c:chart>
<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1400" b="1"/></a:pPr><a:r><a:rPr lang="es-CL" sz="1400" b="1"/><a:t>Saldo de caja en 60 meses</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>
<c:autoTitleDeleted val="0"/>
<c:plotArea><c:layout/>
<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>{"".join(serie(i, *s) for i, s in enumerate(SERIES))}
<c:marker val="1"/><c:axId val="600000001"/><c:axId val="600000002"/></c:lineChart>
<c:catAx><c:axId val="600000001"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/>{texto_eje("Mes")}<c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/>{GRIS}<c:crossAx val="600000002"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:tickLblSkip val="6"/><c:noMultiLvlLbl val="0"/></c:catAx>
<c:valAx><c:axId val="600000002"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines>{GRIS}</c:majorGridlines>{texto_eje("Pesos")}<c:numFmt formatCode="&quot;$&quot;#,##0" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr><c:crossAx val="600000001"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>
</c:plotArea>
<c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>
<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/>
</c:chart>
</c:chartSpace>"""

DRAWING = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
<xdr:twoCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>{FILA_GRAF - 1}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>
<xdr:to><xdr:col>3</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>{FILA_GRAF + 24}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>
<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="Saldo de caja"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>
<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>
<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId1"/></a:graphicData></a:graphic>
</xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>
</xdr:wsDr>"""

# ---------------------------------------------------------------- paquete
REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
NOMBRES_XML = "".join(f'<definedName name="{k}">{escape(v)}</definedName>' for k, v in sorted(NOMBRES.items(), key=lambda x: x[0].lower()))
HOJAS = [("Resumen", hoja_res), ("Supuestos", hoja_sup), ("Flujo mensual", hoja_fm), ("Créditos", hoja_cr)]
ARCHIVOS = {
    "[Content_Types].xml": """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
""" + "".join(f'<Override PartName="/xl/worksheets/sheet{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>\n'
              for i in range(1, len(HOJAS) + 1)) + """<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>
<Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>
</Types>""",
    "_rels/.rels": f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="{REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>""",
    "xl/workbook.xml": f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="{REL}">
<bookViews><workbookView activeTab="0"/></bookViews>
<sheets>{"".join(f'<sheet name="{n}" sheetId="{i}" r:id="rId{i}"/>' for i, (n, _) in enumerate(HOJAS, 1))}</sheets>
<definedNames>{NOMBRES_XML}</definedNames>
<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>""",
    "xl/_rels/workbook.xml.rels": f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
{"".join(f'<Relationship Id="rId{i}" Type="{REL}/worksheet" Target="worksheets/sheet{i}.xml"/>' for i in range(1, len(HOJAS) + 1))}
<Relationship Id="rId{len(HOJAS) + 1}" Type="{REL}/styles" Target="styles.xml"/></Relationships>""",
    "xl/worksheets/_rels/sheet1.xml.rels": f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="{REL}/drawing" Target="../drawings/drawing1.xml"/></Relationships>""",
    "xl/drawings/_rels/drawing1.xml.rels": f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="{REL}/chart" Target="../charts/chart1.xml"/></Relationships>""",
    "xl/styles.xml": STYLES,
    **{f"xl/worksheets/sheet{i}.xml": h for i, (_, h) in enumerate(HOJAS, 1)},
    "xl/drawings/drawing1.xml": DRAWING,
    "xl/charts/chart1.xml": CHART,
}

if __name__ == "__main__":
    salida = sys.argv[1] if len(sys.argv) > 1 else SALIDA
    with zipfile.ZipFile(salida, "w", zipfile.ZIP_DEFLATED) as z:
        for nombre, contenido in ARCHIVOS.items():
            z.writestr(nombre, contenido)
    print("Escrito", salida, "·", len(NOMBRES), "nombres definidos")
