// Descripcion en espanol de una expresion cron de 5 campos (KAN-235), para el
// admin: "Cada lunes a las 03:00", "Cada 5 minutos", "El día 1 de cada mes a
// la 01:00". Cubre las formas comunes (numeros, listas, rangos y */n); lo que
// no reconoce lo devuelve como "Expresión personalizada". No valida: eso lo
// hace el EvaluadorCron.

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

const entero = (s: string) => (/^\d+$/.test(s) ? Number(s) : null);

/** Une ["a","b","c"] como "a, b y c". */
function unir(partes: string[]): string {
  if (partes.length <= 1) return partes.join("");
  return `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`;
}

/** Lista de enteros de un campo hecho solo de numeros y rangos (1,3,5 o 1-5). null si tiene otra cosa. */
function valores(campo: string, min: number, max: number): number[] | null {
  const out: number[] = [];
  for (const parte of campo.split(",")) {
    const rango = /^(\d+)-(\d+)$/.exec(parte);
    if (rango) {
      const a = Number(rango[1]);
      const b = Number(rango[2]);
      if (a > b || a < min || b > max) return null;
      for (let i = a; i <= b; i++) out.push(i);
      continue;
    }
    const n = entero(parte);
    if (n === null || n < min || n > max) return null;
    out.push(n);
  }
  return out;
}

const dosDigitos = (n: number) => String(n).padStart(2, "0");
const hora = (h: number, m: number) => `${dosDigitos(h)}:${dosDigitos(m)}`;
/** "a la 01:00" / "a las 03:00" / "a las 06:00 y 18:00". */
function aLas(horas: number[], minuto: number): string {
  const textos = horas.map((h) => hora(h, minuto));
  return `${horas.length === 1 && horas[0] === 1 ? "a la" : "a las"} ${unir(textos)}`;
}

/** "Cada día" / "Cada lunes" / "De lunes a viernes" / "El día 1 de cada mes" / "El 25 de diciembre". null si no se reconoce. */
function describirDias(dom: string, mes: string, dow: string): string | null {
  if (dom !== "*" && dow !== "*") return null;
  let meses: number[] | null = null;
  if (mes !== "*") {
    meses = valores(mes, 1, 12);
    if (!meses) return null;
  }
  const deMeses = meses ? unir(meses.map((m) => MESES[m - 1]!)) : null;

  if (dom !== "*") {
    const dias = valores(dom, 1, 31);
    if (!dias) return null;
    const lista = unir(dias.map(String));
    if (deMeses) return `El ${lista} de ${deMeses}`;
    return dias.length === 1 ? `El día ${lista} de cada mes` : `Los días ${lista} de cada mes`;
  }
  let base: string;
  if (dow === "*") base = "Cada día";
  else {
    const dias = valores(dow, 0, 7);
    if (!dias) return null;
    const unicos = [...new Set(dias.map((d) => d % 7))].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    const clave = unicos.join(",");
    if (clave === "1,2,3,4,5") base = "De lunes a viernes";
    else if (clave === "6,0") base = "Los fines de semana";
    else if (unicos.length === 7) base = "Cada día";
    else if (unicos.length === 1) base = `Cada ${DIAS[unicos[0]!]}`;
    else base = `Los ${unir(unicos.map((d) => DIAS[d]!))}`;
  }
  if (!deMeses) return base;
  return `${base} de ${deMeses}`;
}

export function describirCron(expresion: string): string {
  const campos = expresion.trim().split(/\s+/);
  const personalizada = `Expresión personalizada (${expresion.trim()})`;
  if (campos.length !== 5) return personalizada;
  const [min, hor, dom, mes, dow] = campos as [string, string, string, string, string];

  const dias = describirDias(dom, mes, dow);
  if (dias === null) return personalizada;
  const todosLosDias = dias === "Cada día";
  // Frecuencias que se repiten dentro del dia: "Cada 5 minutos, de lunes a viernes".
  const conDias = (frecuencia: string) => (todosLosDias ? frecuencia : `${frecuencia}, ${dias.charAt(0).toLowerCase()}${dias.slice(1)}`);

  const pasoMin = /^\*\/(\d+)$/.exec(min);
  const pasoHora = /^\*\/(\d+)$/.exec(hor);
  const minuto = entero(min);

  if (min === "*" && hor === "*") return conDias("Cada minuto");
  if (pasoMin && hor === "*") return conDias(Number(pasoMin[1]) === 1 ? "Cada minuto" : `Cada ${pasoMin[1]} minutos`);
  if (minuto !== null && minuto <= 59 && hor === "*") return conDias(minuto === 0 ? "Cada hora, en punto" : `Cada hora, al minuto ${minuto}`);
  if (minuto !== null && minuto <= 59 && pasoHora) {
    const n = Number(pasoHora[1]);
    const frecuencia = n === 1 ? "Cada hora" : `Cada ${n} horas`;
    return conDias(minuto === 0 ? `${frecuencia}, en punto` : `${frecuencia}, al minuto ${minuto}`);
  }
  if (minuto !== null && minuto <= 59) {
    const horas = valores(hor, 0, 23);
    if (!horas) return personalizada;
    return `${dias} ${aLas(horas, minuto)}`;
  }
  return personalizada;
}
