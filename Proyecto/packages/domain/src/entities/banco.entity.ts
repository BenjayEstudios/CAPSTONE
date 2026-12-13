// El ecommerce y el admin-site importan ESTE archivo por ruta (alias
// "@cotizapp/bancos" de su tsconfig, integracion del 12-12): no debe importar
// nada.
// Datos bancarios del proveedor para la nomina de pago de liquidaciones
// (2026-12-12). El banco se guarda por su nombre (organizacion.banco, texto
// libre desde antes); el codigo de la nomina sale de este catalogo.

/** Tipos de cuenta que acepta una nomina de pagos masivos en Chile. */
export const TIPOS_CUENTA_BANCARIA = ["corriente", "vista", "ahorro", "rut"] as const;
export type TipoCuentaBancaria = (typeof TIPOS_CUENTA_BANCARIA)[number];

export const ETIQUETA_TIPO_CUENTA: Readonly<Record<TipoCuentaBancaria, string>> = {
  corriente: "Cuenta corriente",
  vista: "Cuenta vista",
  ahorro: "Cuenta de ahorro",
  rut: "CuentaRUT"
};

/**
 * Bancos con su codigo de institucion financiera (el que piden las nominas
 * de pago masivo de los bancos chilenos). Solo bancos con codigo conocido.
 */
export const BANCOS_CHILE: ReadonlyArray<{ codigo: string; nombre: string; alias?: readonly string[] }> = [
  { codigo: "001", nombre: "Banco de Chile", alias: ["Edwards", "Banco Edwards", "Citibank"] },
  { codigo: "009", nombre: "Banco Internacional" },
  { codigo: "012", nombre: "BancoEstado" },
  { codigo: "014", nombre: "Scotiabank" },
  { codigo: "016", nombre: "Banco BCI" },
  { codigo: "028", nombre: "Banco BICE" },
  { codigo: "031", nombre: "HSBC Bank" },
  { codigo: "037", nombre: "Banco Santander" },
  { codigo: "039", nombre: "Banco Itaú" },
  { codigo: "049", nombre: "Banco Security" },
  { codigo: "051", nombre: "Banco Falabella" },
  { codigo: "053", nombre: "Banco Ripley" },
  { codigo: "055", nombre: "Banco Consorcio" },
  { codigo: "672", nombre: "Coopeuch" }
];

const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    // "BancoEstado" -> "estado"; "Banco de Chile" -> "chile"; "HSBC Bank" -> "hsbc".
    .map((t) => t.replace(/^banco(?=.)/, ""))
    .filter((t) => t && !["banco", "bank", "de", "del"].includes(t))
    // "Chile" solo distingue cuando es lo unico ("Banco de Chile"); en "HSBC Bank Chile" o "Santander Chile" sobra.
    .filter((t, _i, todos) => t !== "chile" || todos.length === 1)
    .join("");

/**
 * Codigo del banco a partir del nombre guardado (sin tildes, mayusculas ni la
 * palabra "Banco"): "banco estado" y "BancoEstado" dan "012". null si no se
 * reconoce.
 */
export function codigoBanco(nombre: string | null | undefined): string | null {
  if (!nombre) return null;
  const n = normalizar(nombre);
  if (!n) return null;
  const nombres = (b: (typeof BANCOS_CHILE)[number]) => [b.nombre, ...(b.alias ?? [])].map(normalizar);
  const exacto = BANCOS_CHILE.find((b) => nombres(b).includes(n));
  if (exacto) return exacto.codigo;
  // "Banco Santander Chile S.A.": el banco de nombre mas largo contenido en el texto.
  const largo = (b: (typeof BANCOS_CHILE)[number]) => Math.max(...nombres(b).filter((x) => n.includes(x)).map((x) => x.length), 0);
  const candidatos = BANCOS_CHILE.filter((b) => largo(b) > 0).sort((a, b) => largo(b) - largo(a));
  return candidatos[0]?.codigo ?? null;
}
