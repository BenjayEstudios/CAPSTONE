// CSV mínimo (RFC 4180): comillas dobles cuando hace falta, "" para escapar.
// Separador coma y UTF-8 con BOM al escribir, para que Excel/LibreOffice lo
// abran con las tildes bien.

export function escribirCsv(columnas: readonly string[], filas: ReadonlyArray<Record<string, string | number | null | undefined>>): string {
  const celda = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lineas = [columnas.join(","), ...filas.map((f) => columnas.map((c) => celda(f[c])).join(","))];
  return `﻿${lineas.join("\r\n")}\r\n`;
}

export function leerCsv(texto: string): Array<Record<string, string>> {
  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = "";
  let comillas = false;
  const s = texto.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (comillas) {
      if (c === '"' && s[i + 1] === '"') {
        celda += '"';
        i++;
      } else if (c === '"') {
        comillas = false;
      } else {
        celda += c;
      }
    } else if (c === '"') {
      comillas = true;
    } else if (c === ",") {
      fila.push(celda);
      celda = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      fila.push(celda);
      filas.push(fila);
      fila = [];
      celda = "";
    } else {
      celda += c;
    }
  }
  if (celda !== "" || fila.length > 0) {
    fila.push(celda);
    filas.push(fila);
  }
  const [cabecera, ...resto] = filas.filter((f) => f.some((c) => c.trim() !== ""));
  if (!cabecera) return [];
  return resto.map((f) => Object.fromEntries(cabecera.map((c, i) => [c.trim(), (f[i] ?? "").trim()])));
}
