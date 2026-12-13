"""Flujo de caja de Cotizapp a 60 meses, con créditos (KAN-205, 12-12).

Extiende la proyección de ganancias (proyeccion_modelo.py) con lo que se
agregó después: costos de DigitalOcean según INFRA-OBJETIVO.md, Brevo, la IA
de Anthropic, la facturación electrónica, el dominio .cl, la liquidación
anticipada como ingreso, el impuesto de primera categoría y el
financiamiento (3 créditos de consumo de los socios + un crédito a nombre de
la empresa dimensionado para que la caja nunca baje del colchón).

Los supuestos que ya existían (volumen, ticket, comisión, planes, Webpay,
sueldos, marketing, contabilidad) se leen de SUP en proyeccion_modelo.py y no
se cambian acá. Motivo de cada supuesto nuevo en FLUJO-DE-CAJA.md.

Uso, desde docs/negocio/:
    python3 flujo_caja_modelo.py            # KPIs, búsqueda del crédito y comparación
    python3 flujo_caja_modelo.py --json     # datos para el artifact
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from proyeccion_modelo import SUP as SUP_PROY, resumen as resumen_proyeccion  # noqa: E402

ESC = ["pesimista", "base", "optimista"]
MESES = 60

# Por escenario [pesimista, base, optimista]. Los de la proyección se copian tal cual.
POR_ESCENARIO = {k: list(SUP_PROY[k]) for k in (
    "prov1", "prov12", "prov36", "comp1", "comp12", "comp36", "freq", "ticket", "despacho",
    "com", "gracia", "premPct", "premPrecio", "empPct", "empPrecio", "credito", "tc", "td",
    "mkt", "sueldos", "otros")}
POR_ESCENARIO.update({
    "prov60": [32, 80, 160],        # del mes 36 al 60 se crece a la mitad del ritmo de los meses 12-36
    "comp60": [350, 825, 2100],
    "antPct": [5, 10, 15],          # % de proveedores que piden liquidación anticipada en el mes
    "antVeces": [1, 2, 2],          # veces al mes que la pide quien la usa
})

# Un solo valor, igual en los tres escenarios.
UNICO = {
    "dolar": SUP_PROY["dolar"][1],  # $ por US$, SII 1-dic-2026
    "infra1": 32, "infra2": 71, "infra3": 150,  # US$/mes: meses 1-12, 13-36, 37-60 (INFRA-OBJETIVO.md)
    "dominio": 9950,                # $ al año, NIC Chile; Cloudflare Free = 0
    "correosOrden": 4, "correosUsuario": 3, "brevoUmbral": 6000, "brevoPago": 25,
    "iaCosto": 0.10, "iaUsoBasico": 50, "iaLectBasico": 2, "iaLectPago": 8,
    "factMes": 7, "factCosto": 40000,
    "antFijo": 3000, "antLimite1": 300000, "antPct2": 1.5, "antTope2": 10000, "antLimite2": 2000000, "antPct3": 1,
    "puestaMarcha": 500000,
    "impuesto": 25,                 # % primera categoría, con pérdidas de arrastre
    "tasaDesc": 25,                 # % anual para el VAN
    "socios": 3, "socioMonto": 3000000, "socioTasa": 1.8, "socioCuotas": 36, "socioMes": 1,
    "empTasa": 1.2, "empPlazo": 48, "empGracia": 6, "empMes": 1,
    "timbres": 0.8,                 # % del monto, impuesto de timbres y estampillas (crédito > 1 año)
    "colchon": 1000000, "redondeo": 500000,
}

SEMANAS_MES = 52 / 12

# Escenario de gastos (12-12): "actual" = los supuestos de arriba; "ajustado" =
# escenario lean con palancas de gasto y de tiempo. No cambia ningún ingreso.
# Cada palanca es un tramo por mes: valor 1 hasta el mes "Desde2", valor 2
# hasta el mes "Desde3" y valor 3 desde ahí.
PALANCAS_AJUSTADO = {
    "sueldoT1": 0, "sueldoDesde2": 13, "sueldoT2": 750000, "sueldoDesde3": 25, "sueldoT3": 1500000,
    "mktT1": 100000, "mktDesde2": 7, "mktT2": 200000, "mktDesde3": 19, "mktT3": 300000,
    "otrosT1": 40000, "otrosDesde2": 13, "otrosT2": 80000,
    "infra1": 18, "infraDesde2": 19, "infra2": 71, "infraDesde3": 49, "infra3": 150,
    "factMes": 13,
    "socioMonto": 2000000,
}
GASTOS = "ajustado"   # "actual" o "ajustado"; el ajustado se adoptó el 12-12


def palancas(e, gastos=None):
    """Palancas de gasto del escenario de gastos activo (por defecto, GASTOS)."""
    g = gastos or GASTOS
    if g == "ajustado":
        return dict(PALANCAS_AJUSTADO)
    s, mk, ot = val("sueldos", e), val("mkt", e), val("otros", e)
    return {"sueldoT1": s, "sueldoDesde2": 13, "sueldoT2": s, "sueldoDesde3": 25, "sueldoT3": s,
            "mktT1": mk, "mktDesde2": 7, "mktT2": mk, "mktDesde3": 19, "mktT3": mk,
            "otrosT1": ot, "otrosDesde2": 13, "otrosT2": ot,
            "infra1": UNICO["infra1"], "infraDesde2": 13, "infra2": UNICO["infra2"], "infraDesde3": 37,
            "infra3": UNICO["infra3"], "factMes": UNICO["factMes"], "socioMonto": UNICO["socioMonto"]}


def tramo(m, v1, d2, v2, d3=None, v3=None):
    if m < d2:
        return v1
    if d3 is None or m < d3:
        return v2
    return v3


def val(k, e):
    return POR_ESCENARIO[k][e] if k in POR_ESCENARIO else UNICO[k]


def interp(m, a1, a12, a36, a60):
    if m <= 12:
        return a1 + (a12 - a1) * (m - 1) / 11
    if m <= 36:
        return a12 + (a36 - a12) * (m - 12) / 24
    return a36 + (a60 - a36) * (m - 36) / 24


def tarifa_anticipo(monto):
    """Comisión de la liquidación anticipada por tramos (neta de IVA)."""
    u = UNICO
    if monto < u["antLimite1"]:
        return u["antFijo"]
    if monto < u["antLimite2"]:
        return min(u["antTope2"], monto * u["antPct2"] / 100)
    return monto * u["antPct3"] / 100


def cuota_francesa(monto, tasa, n):
    return monto * tasa / (1 - (1 + tasa) ** -n) if monto else 0.0


def tabla_credito(monto, tasa_pct, cuotas, gracia, mes):
    """Tabla mes a mes: desembolso en `mes`, `gracia` meses solo intereses, `cuotas` cuotas francesas."""
    i = tasa_pct / 100
    c = cuota_francesa(monto, i, cuotas)
    filas, saldo = [], 0.0
    for t in range(1, MESES + 1):
        ini = saldo
        interes = ini * i if t > mes else 0.0
        if mes < t <= mes + gracia:
            pago = interes
        elif mes + gracia < t <= mes + gracia + cuotas:
            pago = c
        else:
            pago = 0.0
        amort = pago - interes if t > mes else 0.0
        desemb = monto if t == mes else 0.0
        saldo = ini + desemb - amort
        filas.append(dict(m=t, ini=ini, desemb=desemb, interes=interes, amort=amort, cuota=pago, fin=saldo))
    return filas, c


def operacion(e):
    """Ingresos y costos de la operación, mes a mes, sin financiamiento ni impuesto."""
    g = lambda k: val(k, e)
    P = lambda m: interp(m, g("prov1"), g("prov12"), g("prov36"), g("prov60"))
    L = palancas(e)
    filas = []
    for m in range(1, MESES + 1):
        prov = P(m)
        comp = interp(m, g("comp1"), g("comp12"), g("comp36"), g("comp60"))
        ordn = comp * g("freq")
        gmv = ordn * g("ticket")
        fuera = min(1, P(m - g("gracia")) / prov) if m > g("gracia") else 0
        ing_com = gmv * g("com") / 100 * fuera
        ing_planes = prov * (g("premPct") * g("premPrecio") + g("empPct") * g("empPrecio")) / 100
        monto_ant = gmv / prov / SEMANAS_MES
        ing_ant = prov * g("antPct") / 100 * g("antVeces") * tarifa_anticipo(monto_ant)
        fee = (g("credito") / 100 * g("tc") + (1 - g("credito") / 100) * g("td")) / 100
        c_web = ordn * (g("ticket") + g("despacho")) * fee
        c_infra = tramo(m, L["infra1"], L["infraDesde2"], L["infra2"], L["infraDesde3"], L["infra3"]) * g("dolar")
        correos = ordn * g("correosOrden") + (prov + comp) * g("correosUsuario")
        c_correo = g("brevoPago") * g("dolar") if correos > g("brevoUmbral") else 0.0
        pago_pct = (g("premPct") + g("empPct")) / 100
        lecturas = prov * (1 - pago_pct) * g("iaUsoBasico") / 100 * g("iaLectBasico") + prov * pago_pct * g("iaLectPago")
        c_ia = lecturas * g("iaCosto") * g("dolar")
        c_fact = g("factCosto") if m >= L["factMes"] else 0.0
        c_sueldos = tramo(m, L["sueldoT1"], L["sueldoDesde2"], L["sueldoT2"], L["sueldoDesde3"], L["sueldoT3"])
        c_mkt = tramo(m, L["mktT1"], L["mktDesde2"], L["mktT2"], L["mktDesde3"], L["mktT3"])
        c_otros = tramo(m, L["otrosT1"], L["otrosDesde2"], L["otrosT2"])
        c_dom = g("dominio") / 12
        c_marcha = g("puestaMarcha") if m == 1 else 0.0
        ing = ing_com + ing_planes + ing_ant
        cost = (c_web + c_infra + c_correo + c_ia + c_fact + c_dom + c_sueldos + c_mkt + c_otros + c_marcha)
        filas.append(dict(m=m, prov=prov, comp=comp, ord=ordn, gmv=gmv, fuera=fuera, ingCom=ing_com,
                          ingPlanes=ing_planes, montoAnt=monto_ant, ingAnt=ing_ant, ing=ing, cWeb=c_web,
                          cInfra=c_infra, correos=correos, cCorreo=c_correo, lecturas=lecturas, cIa=c_ia,
                          cFact=c_fact, cDom=c_dom, cSueldos=c_sueldos, cMkt=c_mkt, cOtros=c_otros,
                          cMarcha=c_marcha, cost=cost, ebitda=ing - cost))
    return filas


def impuesto(resultados, tasa_pct):
    """Impuesto devengado sobre la utilidad acumulada (las pérdidas se arrastran)."""
    out, acum, prev = [], 0.0, 0.0
    for r in resultados:
        acum += r
        out.append(tasa_pct / 100 * (max(0, acum) - max(0, prev)))
        prev = acum
    return out


def flujo(e, monto_empresa):
    op = operacion(e)
    g = lambda k: val(k, e)
    soc, cuota_soc = tabla_credito(palancas(e)["socioMonto"], g("socioTasa"), g("socioCuotas"), 0, g("socioMes"))
    emp, cuota_emp = tabla_credito(monto_empresa, g("empTasa"), g("empPlazo") - g("empGracia"), g("empGracia"), g("empMes"))
    imp_sf = impuesto([o["ebitda"] for o in op], g("impuesto"))
    imp_cf = impuesto([o["ebitda"] - emp[i]["interes"] for i, o in enumerate(op)], g("impuesto"))
    n, gastos = g("socios"), g("timbres") / 100
    filas, s_sf, s_soc, s_cf = [], 0.0, 0.0, 0.0
    for i, o in enumerate(op):
        f_sf = o["ebitda"] - imp_sf[i]
        soc_des = n * soc[i]["desemb"] * (1 - gastos)
        soc_cuota = n * soc[i]["cuota"]
        emp_des = emp[i]["desemb"] * (1 - gastos)
        f_cf = o["ebitda"] - imp_cf[i] + soc_des - soc_cuota + emp_des - emp[i]["cuota"]
        s_sf += f_sf
        s_soc += f_sf + soc_des - soc_cuota
        s_cf += f_cf
        filas.append(dict(o, impSf=imp_sf[i], flujoSf=f_sf, saldoSf=s_sf, socDes=soc_des, socCuota=soc_cuota,
                          saldoSoc=s_soc, empDes=emp_des, empInt=emp[i]["interes"], empAmort=emp[i]["amort"],
                          empCuota=emp[i]["cuota"], empSaldo=emp[i]["fin"], impCf=imp_cf[i], flujoCf=f_cf, saldoCf=s_cf))
    return dict(filas=filas, soc=soc, emp=emp, cuotaSoc=cuota_soc, cuotaEmp=cuota_emp)


def factor_unitario(e):
    """Flujo acumulado de $1 prestado a la empresa (desembolso neto menos lo pagado), mes a mes."""
    g = lambda k: val(k, e)
    tab, _ = tabla_credito(1.0, g("empTasa"), g("empPlazo") - g("empGracia"), g("empGracia"), g("empMes"))
    acum, out = 0.0, []
    for t in tab:
        acum += t["desemb"] * (1 - g("timbres") / 100) - t["cuota"]
        out.append(acum)
    return out


def dimensionar(e):
    """Monto mínimo del crédito empresa: fórmula cerrada y confirmación por búsqueda."""
    g = lambda k: val(k, e)
    base = flujo(e, 0)["filas"]
    fac = factor_unitario(e)
    req = []
    for f, c in zip(base, fac):
        if f["saldoSoc"] >= g("colchon"):
            req.append(0.0)
        elif c > 0:
            req.append((g("colchon") - f["saldoSoc"]) / c)
        else:
            req.append(float("inf"))
    exacto = max(req)
    formula = math.ceil(exacto / g("redondeo")) * g("redondeo") if math.isfinite(exacto) else None
    # Búsqueda: el menor múltiplo del redondeo cuya caja (con el escudo fiscal de los intereses) nunca baja del colchón.
    pasos, monto = [], 0
    while monto <= 200_000_000:
        r = flujo(e, monto)["filas"]
        minimo = min(x["saldoCf"] for x in r)
        pasos.append((monto, minimo))
        if minimo >= g("colchon"):
            break
        monto += g("redondeo")
    busqueda = monto if pasos[-1][1] >= g("colchon") else None
    mes_critico = req.index(exacto) + 1 if math.isfinite(exacto) else None
    return dict(exacto=exacto, formula=formula, busqueda=busqueda, pasos=pasos, mesCritico=mes_critico)


def tir(flujos):
    lo, hi = -0.99, 1.0
    van = lambda r: sum(f / (1 + r) ** (t + 1) for t, f in enumerate(flujos))
    if van(lo + 1e-9) * van(hi) > 0:
        return None
    for _ in range(200):
        mid = (lo + hi) / 2
        if van(lo) * van(mid) <= 0:
            hi = mid
        else:
            lo = mid
    return (lo + hi) / 2


def kpis(e):
    g = lambda k: val(k, e)
    d = dimensionar(e)
    monto = d["busqueda"] or 0
    r = flujo(e, monto)
    f = r["filas"]
    tm = (1 + g("tasaDesc") / 100) ** (1 / 12) - 1
    van = lambda clave: sum(x[clave] / (1 + tm) ** x["m"] for x in f)
    tir_m = tir([x["flujoSf"] for x in f])
    disc, pb_desc = 0.0, None
    for x in f:
        disc += x["flujoSf"] / (1 + tm) ** x["m"]
        if pb_desc is None and disc >= 0 and x["m"] > 1:
            pb_desc = x["m"]
    min_cf = min(f, key=lambda x: x["saldoCf"])
    return dict(
        creditoEmpresa=monto, creditoExacto=round(d["exacto"]) if math.isfinite(d["exacto"]) else None, mesCritico=d["mesCritico"],
        creditoFormula=d["formula"], cuotaSocio=round(r["cuotaSoc"]), cuotaSociosTotal=round(r["cuotaSoc"] * g("socios")),
        cuotaEmpresa=round(r["cuotaEmp"]), interesGraciaEmpresa=round(monto * g("empTasa") / 100),
        equilibrio=next((x["m"] for x in f if x["ebitda"] >= 0), None),
        cajaPositivaSinCredito=next((x["m"] for x in f if x["saldoSf"] >= 0 and x["m"] > 1), None),
        inversionMaxima=round(-min(0, min(x["saldoSf"] for x in f))),
        mesInversionMaxima=min(f, key=lambda x: x["saldoSf"])["m"],
        saldoMinimo=round(min_cf["saldoCf"]), mesSaldoMinimo=min_cf["m"],
        saldo60Sf=round(f[-1]["saldoSf"]), saldo60Cf=round(f[-1]["saldoCf"]),
        ebitda36=round(sum(x["ebitda"] for x in f[:36])), saldo36Sf=round(f[35]["saldoSf"]),
        vanProyecto=round(van("flujoSf")), vanConFin=round(van("flujoCf")),
        tirMensual=tir_m, tirAnual=(1 + tir_m) ** 12 - 1 if tir_m is not None else None,
        paybackSimple=next((x["m"] for x in f if x["saldoSf"] >= 0 and x["m"] > 1), None), paybackDescontado=pb_desc,
        interesesEmpresa=round(sum(x["empInt"] for x in f)), interesesSocios=round(sum(t["interes"] for t in r["soc"]) * g("socios")),
        tasaDescMensual=tm, pasos=d["pasos"][-3:])


def datos_artifact(e=1):
    k = kpis(e)
    r = flujo(e, k["creditoEmpresa"])
    f = r["filas"]
    redo = lambda xs: [round(x) for x in xs]
    return dict(
        kpis={x: v for x, v in k.items() if x != "pasos"}, pasos=k["pasos"], anterior=resumen_proyeccion()["base"],
        meses=list(range(1, MESES + 1)), saldoSf=redo(x["saldoSf"] for x in f), saldoSoc=redo(x["saldoSoc"] for x in f),
        saldoCf=redo(x["saldoCf"] for x in f), ebitda=redo(x["ebitda"] for x in f), ing=redo(x["ing"] for x in f),
        cost=redo(x["cost"] for x in f),
        anual=[dict(anio=a, **{c: round(sum(x[c] for x in f[(a - 1) * 12:a * 12])) for c in (
            "ingCom", "ingPlanes", "ingAnt", "ing", "cWeb", "cInfra", "cCorreo", "cIa", "cFact", "cDom", "cSueldos",
            "cMkt", "cOtros", "cMarcha", "cost", "ebitda", "impCf", "socDes", "socCuota", "empDes", "empInt",
            "empAmort", "flujoSf", "flujoCf")}, saldoCf=round(f[a * 12 - 1]["saldoCf"]), saldoSf=round(f[a * 12 - 1]["saldoSf"]))
            for a in range(1, 6)],
        empresa=[dict(m=t["m"], ini=round(t["ini"]), interes=round(t["interes"]), amort=round(t["amort"]),
                      cuota=round(t["cuota"]), fin=round(t["fin"])) for t in r["emp"] if t["cuota"] or t["desemb"]],
        supuestos={**{x: POR_ESCENARIO[x][e] for x in POR_ESCENARIO}, **UNICO},
        escenarios={ESC[i]: {x: v for x, v in kpis(i).items() if x in (
            "creditoEmpresa", "equilibrio", "cajaPositivaSinCredito", "inversionMaxima", "saldoMinimo",
            "vanProyecto", "tirAnual")} for i in range(3)})


if __name__ == "__main__" and "--json" in sys.argv:
    print(json.dumps(datos_artifact(), ensure_ascii=False))
elif __name__ == "__main__":
    for e, n in enumerate(ESC):
        k = kpis(e)
        print(f"== {n}")
        for x, v in k.items():
            print(f"  {x}: {v}")
    print("== proyección anterior (proyeccion_modelo.py, base):", resumen_proyeccion()["base"])
