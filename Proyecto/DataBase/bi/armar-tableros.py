#!/usr/bin/env python3
"""Arma el tablero "Cotizapp · BI" en un Metabase local (KAN-221).

Hace, por la API de Metabase y sin tocar la interfaz:
  1. el asistente inicial (cuenta de administrador), si Metabase está recién
     creado;
  2. la conexión a la MySQL con el usuario de SOLO LECTURA `cotizapp_bi`;
  3. la zona horaria de los informes (America/Santiago);
  4. una pregunta por cada archivo de tableros/*.sql;
  5. el tablero con todas, y un filtro "Desde" conectado a las que lo admiten.

Uso, desde Proyecto/ y con Metabase arriba (docs/desarrollo/METABASE.md):

    CLAVE_BI='la-clave-de-cotizapp_bi' python3 DataBase/bi/armar-tableros.py

Variables opcionales: MB_URL (http://localhost:3001), MB_EMAIL y MB_CLAVE
(la cuenta de administrador de Metabase; ver CUENTAS-DE-PRUEBA.md),
BD (cotizapp), BD_HOST (mysql, el servicio del compose), BD_PUERTO (3306).

Si el tablero ya existe, no hace nada: para rehacerlo, borrarlo en Metabase
(o borrar el volumen metabase-data) y volver a correrlo.
Solo usa la biblioteca estándar de Python.
"""
import json
import os
import re
import sys
import urllib.error
import urllib.request
import uuid
from pathlib import Path

MB = os.environ.get("MB_URL", "http://localhost:3001").rstrip("/")
EMAIL = os.environ.get("MB_EMAIL", "metabase@cotizapp.test")
CLAVE = os.environ.get("MB_CLAVE", "Cotizapp.2026")
BD = os.environ.get("BD", "cotizapp")
CLAVE_BI = os.environ.get("CLAVE_BI")
TABLERO = "Cotizapp · BI"
DIR = Path(__file__).resolve().parent / "tableros"

# Posición en la grilla de 24 columnas: archivo -> (fila, columna, ancho, alto)
DISPOSICION = {
    "01-resumen-monto": (0, 0, 8, 3),
    "02-resumen-ordenes": (0, 8, 8, 3),
    "03-resumen-comision": (0, 16, 8, 3),
    "04-ventas-por-semana": (3, 0, 16, 7),
    "05-embudo": (3, 16, 8, 7),
    "07-demanda-por-comuna": (10, 0, 12, 9),
    "08-busquedas-sin-resultado": (10, 12, 12, 9),
    "09-tasa-sin-resultado": (19, 0, 12, 6),
    "06-embudo-por-mes": (19, 12, 12, 6),
}

sesion = None


def api(metodo, ruta, cuerpo=None):
    datos = None if cuerpo is None else json.dumps(cuerpo).encode()
    req = urllib.request.Request(MB + "/api" + ruta, data=datos, method=metodo)
    req.add_header("Content-Type", "application/json")
    if sesion:
        req.add_header("X-Metabase-Session", sesion)
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            texto = r.read().decode()
            return json.loads(texto) if texto else None
    except urllib.error.HTTPError as e:
        sys.exit(f"{metodo} {ruta} -> {e.code}: {e.read().decode()[:500]}")


def leer_sql(archivo):
    """Separa los metadatos (-- clave: valor) del SQL."""
    meta, sql = {}, []
    for linea in archivo.read_text().splitlines():
        m = re.match(r"--\s*(\w+):\s*(.*)", linea)
        if m and not sql:
            meta[m.group(1)] = m.group(2).strip()
        else:
            sql.append(linea)
    return meta, "\n".join(sql).strip()


def pregunta(archivo, bd_id, coleccion_id):
    meta, sql = leer_sql(archivo)
    etiquetas = {}
    for var in sorted(set(re.findall(r"\{\{(\w+)\}\}", sql))):
        etiquetas[var] = {"id": str(uuid.uuid4()), "name": var,
                          "display-name": var.capitalize(), "type": "date"}
    vis = {}
    if "x" in meta:
        vis["graph.dimensions"] = [meta["x"]]
        vis["graph.metrics"] = [meta["y"]]
    if meta["visualizacion"] == "funnel":
        vis = {"funnel.dimension": meta["x"], "funnel.metric": meta["y"]}
    if "eje_x" in meta and meta["visualizacion"] != "row":  # el gráfico "row" falla con títulos de eje (v0.58)
        vis["graph.x_axis.title_text"] = meta["eje_x"]
        vis["graph.y_axis.title_text"] = meta["eje_y"]
    columnas = {}
    for par in filter(None, (p.strip() for p in meta.get("columnas", "").split(","))):
        nombre, titulo = par.split("=")
        columnas.setdefault(nombre.strip(), {})["column_title"] = titulo.strip()
    for c in filter(None, (c.strip() for c in meta.get("moneda", "").split(","))):
        columnas.setdefault(c, {}).update({"number_style": "decimal", "prefix": "$ "})
    if columnas:
        vis["column_settings"] = {json.dumps(["name", c]): v for c, v in columnas.items()}
    tarjeta = api("POST", "/card", {
        "name": meta["titulo"],
        "description": meta.get("descripcion"),
        "display": meta["visualizacion"],
        "collection_id": coleccion_id,
        "visualization_settings": vis,
        "dataset_query": {"type": "native", "database": bd_id,
                          "native": {"query": sql, "template-tags": etiquetas}},
    })
    return tarjeta["id"], etiquetas


def main():
    global sesion
    if not CLAVE_BI:
        sys.exit("Falta CLAVE_BI: la clave del usuario cotizapp_bi (DataBase/bi/usuario-solo-lectura.sql).")

    props = api("GET", "/session/properties")
    if not props.get("has-user-setup"):
        print("Asistente inicial: creando la cuenta de administrador", EMAIL)
        r = api("POST", "/setup", {
            "token": props["setup-token"],
            "user": {"email": EMAIL, "password": CLAVE, "first_name": "Admin",
                     "last_name": "Cotizapp", "site_name": "Cotizapp BI"},
            "prefs": {"site_name": "Cotizapp BI", "site_locale": "es", "allow_tracking": False},
        })
        sesion = r["id"]
    else:
        sesion = api("POST", "/session", {"username": EMAIL, "password": CLAVE})["id"]

    if any(d["name"] == TABLERO for d in api("GET", "/dashboard/")):
        sys.exit(f'El tablero "{TABLERO}" ya existe; no se cambia nada.')

    api("PUT", "/setting/report-timezone", {"value": "America/Santiago"})
    # Formato chileno: 1.234.567,8 y fechas "19 noviembre, 2026, 16:53"
    api("PUT", "/setting/custom-formatting", {"value": {
        "type/Number": {"number_separators": ",."},
        "type/Temporal": {"date_style": "D MMMM, YYYY", "time_style": "HH:mm"}}})

    bases = api("GET", "/database")
    bases = bases["data"] if isinstance(bases, dict) else bases
    # Fuera el contenido de ejemplo de Metabase: en la demo solo se ve Cotizapp.
    for c in api("GET", "/collection"):
        if c.get("is_sample") and isinstance(c.get("id"), int):
            api("PUT", f"/collection/{c['id']}", {"archived": True})
    for b in [b for b in bases if b.get("is_sample")]:
        api("DELETE", f"/database/{b['id']}")
    bases = [b for b in bases if not b.get("is_sample")]
    bd = next((b for b in bases if b["name"] == "Cotizapp"), None)
    if bd is None:
        print(f"Conectando la base {BD} con cotizapp_bi (solo lectura)")
        bd = api("POST", "/database", {
            "engine": "mysql", "name": "Cotizapp", "is_full_sync": True,
            "details": {"host": os.environ.get("BD_HOST", "mysql"),
                        "port": int(os.environ.get("BD_PUERTO", "3306")),
                        "dbname": BD, "user": "cotizapp_bi", "password": CLAVE_BI,
                        "ssl": False, "additional-options": "allowPublicKeyRetrieval=true"},
        })

    coleccion = api("POST", "/collection", {"name": "Cotizapp", "color": "#0E7C7B"})
    tarjetas = []
    for archivo in sorted(DIR.glob("*.sql")):
        if archivo.stem not in DISPOSICION:
            sys.exit(f"{archivo.name} no tiene posición en DISPOSICION.")
        tarjeta_id, etiquetas = pregunta(archivo, bd["id"], coleccion["id"])
        tarjetas.append((archivo.stem, tarjeta_id, etiquetas))
        print("  pregunta:", archivo.stem)

    tablero = api("POST", "/dashboard", {
        "name": TABLERO, "collection_id": coleccion["id"],
        "description": "Análisis descriptivo sobre la base de Cotizapp (KAN-221). "
                       "Datos de prueba: muestran la capacidad, no el mercado real."})
    filtro = {"id": "desde", "name": "Desde", "slug": "desde", "type": "date/single",
              "sectionId": "date"}
    dashcards = []
    for i, (stem, tarjeta_id, etiquetas) in enumerate(tarjetas):
        fila, col, ancho, alto = DISPOSICION[stem]
        dashcards.append({
            "id": -(i + 1), "card_id": tarjeta_id, "row": fila, "col": col,
            "size_x": ancho, "size_y": alto,
            "parameter_mappings": [{"parameter_id": "desde", "card_id": tarjeta_id,
                                    "target": ["variable", ["template-tag", "desde"]]}]
            if "desde" in etiquetas else [],
        })
    api("PUT", f"/dashboard/{tablero['id']}", {"dashcards": dashcards, "parameters": [filtro]})
    print(f'Listo: {MB}/dashboard/{tablero["id"]} ({len(tarjetas)} preguntas)')


if __name__ == "__main__":
    main()
