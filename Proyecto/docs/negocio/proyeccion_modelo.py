"""Proyección de ganancias de Cotizapp a 36 meses (KAN-205).

Mismo cálculo que el artifact "Supuestos de la proyección". Los supuestos están
en SUP, con su motivo en PROYECCION-DE-GANANCIAS.md. Uso, desde docs/negocio/:
    python3 proyeccion_modelo.py           # resumen y sensibilidad
    python3 proyeccion_modelo.py --csv > PROYECCION-DE-GANANCIAS.csv
    python3 proyeccion_grafico.py          # deja /tmp/proyeccion-de-ganancias.html;
                                           # capturarlo a 1600x900 con Chrome headless
"""
import json, sys, copy

ESC = ["pesimista", "base", "optimista"]
SUP = {  # [pesimista, base, optimista]
 "prov1": [3, 5, 8], "prov12": [10, 20, 35], "prov36": [25, 60, 120],
 "comp1": [10, 20, 40], "comp12": [60, 150, 300], "comp36": [250, 600, 1500],
 "freq": [1.5, 2, 3], "ticket": [120000, 157924, 180000], "despacho": [8531, 8531, 8531],
 "com": [8, 8, 8], "gracia": [6, 6, 6], "premPct": [10, 20, 30], "premPrecio": [29990, 29990, 29990],
 "empPct": [3, 5, 8], "empPrecio": [59990, 59990, 59990],
 "credito": [60, 50, 40], "tc": [2.29, 2.29, 2.29], "td": [1.49, 1.49, 1.49],
 "srv1": [6, 6, 6], "srv2": [24, 24, 48], "dolar": [1035, 1035, 1035], "dominio": [9990, 9990, 9990],
 "mkt": [300000, 300000, 500000], "sueldos": [1500000, 1500000, 1500000], "otros": [80000, 80000, 80000],
}

def interp(m, a, b, c):
    return a + (b - a) * (m - 1) / 11 if m <= 12 else b + (c - b) * (m - 12) / 24

# prem_gracia=False: los planes pagados se cobran desde el día 1 (decidido el 11-12).
def proyectar(e, S=SUP, prem_gracia=False, cohorte=True):
    g = lambda k: S[k][e]
    P = lambda m: interp(m, g("prov1"), g("prov12"), g("prov36"))
    filas, acum = [], 0.0
    for m in range(1, 37):
        prov, comp = P(m), interp(m, g("comp1"), g("comp12"), g("comp36"))
        ordn = comp * g("freq"); gmv = ordn * g("ticket")
        if cohorte:
            fuera = min(1, P(m - g("gracia")) / prov) if m > g("gracia") else 0
        else:
            fuera = 1 if m > g("gracia") else 0
        ing_com = gmv * g("com") / 100 * fuera
        # Ingreso por planes: premium y empresa (KAN-243, decidido el 11-12).
        ing_prem = prov * (g("premPct") * g("premPrecio") + g("empPct") * g("empPrecio")) / 100 * (fuera if prem_gracia else 1)
        fee = (g("credito") / 100 * g("tc") + (1 - g("credito") / 100) * g("td")) / 100
        c_web = ordn * (g("ticket") + g("despacho")) * fee
        c_srv = (g("srv1") if m <= 12 else g("srv2")) * g("dolar")
        c_fijo = c_srv + g("dominio") / 12 + g("mkt") + g("sueldos") + g("otros")
        ing = ing_com + ing_prem; cost = c_web + c_fijo; res = ing - cost; acum += res
        filas.append(dict(m=m, prov=prov, comp=comp, ord=ordn, gmv=gmv, ingCom=ing_com, ingPrem=ing_prem,
                          ing=ing, cWeb=c_web, cFijo=c_fijo, cost=cost, res=res, acum=acum))
    be = next((r["m"] for r in filas if r["res"] >= 0), None)
    be_ac = next((r["m"] for r in filas if r["acum"] >= 0 and r["m"] > 1), None)
    return dict(filas=filas, be=be, beAc=be_ac, minAc=min(r["acum"] for r in filas))

def resumen(prem_gracia=False, S=SUP):
    out = {}
    for e, n in enumerate(ESC):
        r = proyectar(e, S, prem_gracia)
        f = r["filas"]
        out[n] = dict(equilibrio_mensual=r["be"], recupera_inversion=r["beAc"], inversion_maxima=round(-r["minAc"]),
                      gmv_m12=round(f[11]["gmv"]), ing_m12=round(f[11]["ing"]), res_m12=round(f[11]["res"]),
                      gmv_m36=round(f[35]["gmv"]), ing_m36=round(f[35]["ing"]), res_m36=round(f[35]["res"]),
                      acum_m12=round(f[11]["acum"]), acum_m36=round(f[35]["acum"]),
                      prov_m36=round(f[35]["prov"]), comp_m36=round(f[35]["comp"]), ord_m36=round(f[35]["ord"]))
    return out

def csv(prem_gracia=False):
    H = ["escenario","mes","proveedores","compradores","ordenes","gmv","ingreso_comision","ingreso_planes",
         "ingreso_total","costo_webpay","costos_fijos","costo_total","resultado","resultado_acumulado"]
    out = [";".join(H)]
    for e, n in enumerate(ESC):
        for f in proyectar(e, prem_gracia=prem_gracia)["filas"]:
            out.append(";".join(str(x) for x in [n, f["m"]] + [round(f[k]) for k in
                ("prov","comp","ord","gmv","ingCom","ingPrem","ing","cWeb","cFijo","cost","res","acum")]))
    return "\n".join(out) + "\n"

if __name__ == "__main__" and "--csv" in sys.argv:
    sys.stdout.write(csv())
elif __name__ == "__main__":
    print("== planes cobrados desde el mes 1 (decidido el 11-12)")
    for k, v in resumen(False).items(): print(k, v)
    print("== si los planes fueran gratis los primeros 6 meses")
    for k, v in resumen(True).items(): print(k, {x: v[x] for x in ("equilibrio_mensual","recupera_inversion","inversion_maxima")})
    print("== sin plan Empresa")
    S4 = copy.deepcopy(SUP); S4["empPct"] = [0, 0, 0]
    for k, v in resumen(False, S4).items(): print(k, {x: v[x] for x in ("equilibrio_mensual","recupera_inversion","inversion_maxima")})
    print("== sin sueldos")
    S2 = copy.deepcopy(SUP); S2["sueldos"] = [0, 0, 0]
    for k, v in resumen(False, S2).items(): print(k, {x: v[x] for x in ("equilibrio_mensual","recupera_inversion","inversion_maxima")})
    print("== base: ticket con datos de QA? / comisión sensibilidad")
    for t in (120000, 200000):
        S3 = copy.deepcopy(SUP); S3["ticket"][1] = t; v = resumen(False, S3)["base"]
        print("ticket", t, {x: v[x] for x in ("equilibrio_mensual","recupera_inversion","inversion_maxima")})
    for f in (1.5, 3):
        S3 = copy.deepcopy(SUP); S3["freq"][1] = f; v = resumen(False, S3)["base"]
        print("freq", f, {x: v[x] for x in ("equilibrio_mensual","recupera_inversion","inversion_maxima")})
