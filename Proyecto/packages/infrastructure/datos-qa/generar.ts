// Genera los archivos NN-*.sql de datos de QA (ver README.md de esta carpeta).
// Correr desde packages/infrastructure:  pnpm datos-qa:generar
//
// Determinista (semilla fija y bcrypt con sal fija): generar dos veces da los
// mismos archivos. Los .sql que salen de aca son los que se versionan y se
// aplican en la base de QA; si hay que cambiar datos, se cambia ESTE archivo
// y se regenera, no se editan los .sql a mano.
//
// Reglas que respeta: solo INSERT (idempotente con ON DUPLICATE KEY UPDATE),
// IDs explicitos desde 1000 (eventos desde 10000: el seed usa 1..2002), nada
// del seed se modifica, y montos coherentes entre ordenes, envios, lineas,
// liquidaciones y DTE con las mismas reglas que src/db/seed/seed.ts.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import bcrypt from "bcryptjs";
import { CATEGORIAS_ARCHIVADAS, comunaId, estadoProducto, motivoArchivo, productos as productosSeed, ROL } from "../src/db/seed/catalogo.js";

const DIR = dirname(fileURLToPath(import.meta.url));
const HOY = new Date("2026-11-20T12:00:00Z");
const DESDE = new Date("2026-08-21T00:00:00Z");
const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;

// ---------------------------------------------------------------- utilidades

function generador(semilla: number) {
  let a = semilla;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const azar = generador(20261120);
const entre = (min: number, max: number) => min + Math.floor(azar() * (max - min + 1));
const elegir = <T>(xs: readonly T[]): T => xs[Math.floor(azar() * xs.length)]!;
const uuid = () => "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(azar() * 16).toString(16));
// Precio CLP "de lista": termina en 90.
const precio = (n: number) => Math.max(190, Math.round(n / 100) * 100 - 10);

// Igual que el seed: digito verificador modulo 11.
function rut(cuerpo: number): string {
  let suma = 0;
  let factor = 2;
  for (const d of String(cuerpo).split("").reverse()) {
    suma += Number(d) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const dv = 11 - (suma % 11);
  return `${cuerpo}-${dv === 11 ? "0" : dv === 10 ? "K" : dv}`;
}

// EAN-13 con prefijo de Chile (780) y digito de control valido.
function ean(n: number): string {
  const base = `780${String(4100000 + n).padStart(9, "0")}`;
  const suma = base.split("").reduce((acc, d, i) => acc + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return base + ((10 - (suma % 10)) % 10);
}

// Drizzle guarda los datetime en UTC: se escribe igual.
const fechaHora = (d: Date) => d.toISOString().slice(0, 19).replace("T", " ");
const fecha = (d: Date) => d.toISOString().slice(0, 10);

type Valor = string | number | null | Date | object;
function sqlValor(v: Valor): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") return String(v);
  if (v instanceof Date) return `'${fechaHora(v)}'`;
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return `'${s.replace(/\\/g, "\\\\").replace(/'/g, "''")}'`;
}

type Fila = Record<string, Valor>;
// INSERT idempotente: si la fila ya existe (mismo id / misma clave unica) se
// actualizan sus columnas con los valores del archivo.
function insert(tabla: string, filas: Fila[], porLote = 200): string {
  if (filas.length === 0) return "";
  const cols = Object.keys(filas[0]!);
  const actualizar = cols.filter((c) => c !== "id").map((c) => `\`${c}\` = nuevo.\`${c}\``);
  const partes: string[] = [];
  for (let i = 0; i < filas.length; i += porLote) {
    const valores = filas
      .slice(i, i + porLote)
      .map((f) => `  (${cols.map((c) => sqlValor(f[c] as Valor)).join(", ")})`)
      .join(",\n");
    partes.push(
      `INSERT INTO \`${tabla}\` (${cols.map((c) => `\`${c}\``).join(", ")}) VALUES\n${valores}\nAS nuevo ON DUPLICATE KEY UPDATE ${actualizar.join(", ")};`
    );
  }
  return partes.join("\n\n");
}

function archivo(nombre: string, titulo: string, bloques: string[]) {
  const contenido = [
    `-- ${titulo}`,
    "-- GENERADO por datos-qa/generar.ts: no editar a mano (cambiar el generador y regenerar).",
    "-- Idempotente: aplicarlo dos veces no duplica filas. Va DESPUES del seed (pnpm db:seed).",
    "SET NAMES utf8mb4;",
    "START TRANSACTION;",
    "",
    ...bloques.filter(Boolean).flatMap((b) => [b, ""]),
    "COMMIT;",
    ""
  ].join("\n");
  writeFileSync(join(DIR, nombre), contenido);
  console.log(`${nombre}: ${contenido.split("\n").length} lineas`);
}

// ------------------------------------------------------- datos fijos del seed

const ORG_SEED = { cotizapp: 1, losAndes: 2, valleCentral: 3, frigoSur: 4, elFogon: 6, dulceHogar: 7 } as const;
const USR_SEED = { admin: 1, editor: 2, soporte: 3, elFogon: 8, dulceHogar: 9 } as const;
const RUT_SEED: Record<number, string> = {
  1: rut(77123456),
  2: rut(76543210),
  3: rut(76987654),
  4: rut(96555444),
  6: rut(76111222),
  7: rut(77333444)
};

// --------------------------------------------- 01: organizaciones y usuarios

type Rubro = "frutas" | "panaderia" | "bebidas_aseo" | "carnes" | "pescados" | "general" | "harinas" | "lacteos";
type Prov = {
  id: number;
  nombre: string;
  razon: string;
  rutCuerpo: number;
  giro: string;
  correo: string;
  telefono: string;
  comunaCodigo: string;
  calle: string;
  numero: string;
  estado: "activa" | "en_revision";
  comisionPct: number;
  plazoHoras: number;
  gratisDesde: number;
  costoDespachoRM: number;
  modalidad: "despacho" | "retiro" | "ambos";
  horaCorte: string;
  aTiempo: string;
  banco: string;
  rubros: Rubro[];
  // Promedio objetivo de las calificaciones que recibe.
  calidad: number;
  puntoRetiro?: { nombre: string; horario: string };
  seed?: true;
};

// Los 3 proveedores activos del seed tambien venden en QA (con sus parametros
// del seed) y 5 nuevos: 4 activos y 1 en revision.
const PROVEEDORES: Prov[] = [
  { id: 2, nombre: "Los Andes Food Service", razon: "", rutCuerpo: 0, giro: "", correo: "", telefono: "", comunaCodigo: "13125", calle: "", numero: "", estado: "activa", comisionPct: 8, plazoHoras: 24, gratisDesde: 150000, costoDespachoRM: 4990, modalidad: "ambos", horaCorte: "", aTiempo: "", banco: "", rubros: ["general", "lacteos"], calidad: 4.6, seed: true },
  { id: 3, nombre: "Valle Central Mayorista", razon: "", rutCuerpo: 0, giro: "", correo: "", telefono: "", comunaCodigo: "13124", calle: "", numero: "", estado: "activa", comisionPct: 7.5, plazoHoras: 48, gratisDesde: 200000, costoDespachoRM: 5990, modalidad: "despacho", horaCorte: "", aTiempo: "", banco: "", rubros: ["general", "harinas", "frutas"], calidad: 3.9, seed: true },
  { id: 4, nombre: "FrigoSur", razon: "", rutCuerpo: 0, giro: "", correo: "", telefono: "", comunaCodigo: "13128", calle: "", numero: "", estado: "activa", comisionPct: 9, plazoHoras: 24, gratisDesde: 120000, costoDespachoRM: 6990, modalidad: "ambos", horaCorte: "", aTiempo: "", banco: "", rubros: ["carnes", "lacteos"], calidad: 4.4, seed: true },
  {
    id: 1000, nombre: "Huerta del Maipo", razon: "Comercializadora Huerta del Maipo SpA", rutCuerpo: 76881204, giro: "Venta al por mayor de frutas y hortalizas",
    correo: "ventas@huertadelmaipo.test", telefono: "+56 2 2852 4410", comunaCodigo: "13119", calle: "Av. Pajaritos", numero: "4500", estado: "activa",
    comisionPct: 7, plazoHoras: 24, gratisDesde: 60000, costoDespachoRM: 3990, modalidad: "ambos", horaCorte: "11:00:00", aTiempo: "97.20", banco: "Banco de Chile",
    rubros: ["frutas"], calidad: 4.7, puntoRetiro: { nombre: "Bodega Maipú", horario: "Lun a Sáb 06:00-14:00" }
  },
  {
    id: 1001, nombre: "Panificadora Los Aromos", razon: "Panificadora y Distribuidora Los Aromos Ltda.", rutCuerpo: 77412905, giro: "Elaboración y distribución de insumos de panadería",
    correo: "pedidos@losaromos.test", telefono: "+56 2 2555 7720", comunaCodigo: "13105", calle: "Gran Avenida José Miguel Carrera", numero: "11250", estado: "activa",
    comisionPct: 8, plazoHoras: 48, gratisDesde: 100000, costoDespachoRM: 4490, modalidad: "despacho", horaCorte: "13:00:00", aTiempo: "93.10", banco: "Banco Santander",
    rubros: ["panaderia", "harinas"], calidad: 4.3
  },
  {
    id: 1002, nombre: "Distribuidora Andina", razon: "Distribuidora Andina de Bebidas y Aseo S.A.", rutCuerpo: 96733118, giro: "Distribución de bebidas, artículos de aseo y desechables",
    correo: "comercial@andina-dist.test", telefono: "+56 2 2490 3300", comunaCodigo: "13125", calle: "Av. Américo Vespucio", numero: "1755", estado: "activa",
    comisionPct: 6.5, plazoHoras: 48, gratisDesde: 180000, costoDespachoRM: 5490, modalidad: "despacho", horaCorte: "15:00:00", aTiempo: "89.40", banco: "BancoEstado",
    rubros: ["bebidas_aseo"], calidad: 4.0
  },
  {
    id: 1003, nombre: "Carnes Austral", razon: "Comercial Carnes Austral Ltda.", rutCuerpo: 76298871, giro: "Venta al por mayor de carnes y productos cárnicos",
    correo: "ventas@carnesaustral.test", telefono: "+56 2 2640 1180", comunaCodigo: "13128", calle: "Av. Domingo Santa María", numero: "3820", estado: "activa",
    comisionPct: 9, plazoHoras: 24, gratisDesde: 140000, costoDespachoRM: 6490, modalidad: "ambos", horaCorte: "12:00:00", aTiempo: "95.80", banco: "Banco BCI",
    rubros: ["carnes"], calidad: 4.5, puntoRetiro: { nombre: "Planta Renca", horario: "Lun a Vie 07:00-15:30" }
  },
  {
    id: 1004, nombre: "Pesquera Caleta Sur", razon: "Pesquera Caleta Sur SpA", rutCuerpo: 77650342, giro: "Comercialización de pescados y mariscos",
    correo: "contacto@caletasur.test", telefono: "+56 9 7788 1203", comunaCodigo: "13101", calle: "San Pablo", numero: "1230", estado: "en_revision",
    comisionPct: 9, plazoHoras: 48, gratisDesde: 120000, costoDespachoRM: 5990, modalidad: "despacho", horaCorte: "10:00:00", aTiempo: "0.00", banco: "Banco Itaú",
    rubros: ["pescados"], calidad: 0
  }
];
const PROV = new Map(PROVEEDORES.map((p) => [p.id, p]));
// Usuario de cada proveedor (los del seed: usuarios 4, 5 y 6; los nuevos usan su mismo id).
const USUARIO_DE_PROVEEDOR: Record<number, number> = { 2: 4, 3: 5, 4: 6, 1000: 1000, 1001: 1001, 1002: 1002, 1003: 1003, 1004: 1004 };
const ACTIVOS = PROVEEDORES.filter((p) => p.estado === "activa");
const NUEVOS = PROVEEDORES.filter((p) => !p.seed);

type Comprador = {
  id: number;
  usuarioId: number;
  direccionId: number;
  nombre: string;
  razon: string;
  rutCuerpo: number;
  giro: string;
  correo: string;
  telefono: string;
  usuario: string;
  comunaCodigo: string;
  calle: string;
  numero: string;
  complemento?: string;
  requiereFactura: boolean;
  // Pedidos por semana aproximados (pesa la cantidad de ordenes).
  frecuencia: number;
  rubros: Rubro[];
  seed?: true;
};
const COMPRADORES: Comprador[] = [
  { id: 6, usuarioId: 8, direccionId: 6, nombre: "El Fogón", razon: "", rutCuerpo: 76111222, giro: "", correo: "", telefono: "", usuario: "", comunaCodigo: "13120", calle: "", numero: "", requiereFactura: false, frecuencia: 2, rubros: ["carnes", "general", "frutas", "bebidas_aseo"], seed: true },
  { id: 7, usuarioId: 9, direccionId: 7, nombre: "Dulce Hogar", razon: "", rutCuerpo: 77333444, giro: "", correo: "", telefono: "", usuario: "", comunaCodigo: "13114", calle: "", numero: "", requiereFactura: true, frecuencia: 2, rubros: ["panaderia", "harinas", "lacteos"], seed: true },
  {
    id: 1005, usuarioId: 1005, direccionId: 1005, nombre: "Casino Los Libertadores", razon: "Servicios de Alimentación Los Libertadores S.A.", rutCuerpo: 96512007, giro: "Casino y servicios de alimentación institucional",
    correo: "abastecimiento@casinolibertadores.test", telefono: "+56 2 2738 5500", usuario: "Abastecimiento Casino Los Libertadores", comunaCodigo: "13125", calle: "Av. Los Libertadores", numero: "16500", complemento: "Galpón 4",
    requiereFactura: true, frecuencia: 3, rubros: ["carnes", "general", "frutas", "lacteos", "bebidas_aseo"]
  },
  {
    id: 1006, usuarioId: 1006, direccionId: 1006, nombre: "Hotel Plaza Providencia", razon: "Inmobiliaria y Hotelera Plaza Providencia Ltda.", rutCuerpo: 76455890, giro: "Hotelería y restaurante",
    correo: "compras@hotelplazaprovidencia.test", telefono: "+56 2 2233 4100", usuario: "Compras Hotel Plaza Providencia", comunaCodigo: "13123", calle: "Av. Nueva Providencia", numero: "2110",
    requiereFactura: true, frecuencia: 2, rubros: ["panaderia", "lacteos", "frutas", "bebidas_aseo", "carnes"]
  },
  {
    id: 1007, usuarioId: 1007, direccionId: 1007, nombre: "Café Barrio Italia", razon: "Café Barrio Italia SpA", rutCuerpo: 77901553, giro: "Cafetería y pastelería",
    correo: "hola@cafebarrioitalia.test", telefono: "+56 9 6123 4455", usuario: "Café Barrio Italia", comunaCodigo: "13120", calle: "Av. Italia", numero: "1480",
    requiereFactura: false, frecuencia: 1.5, rubros: ["panaderia", "lacteos", "harinas", "bebidas_aseo"]
  },
  {
    id: 1008, usuarioId: 1008, direccionId: 1008, nombre: "Minimarket Don Lucho", razon: "Comercial Don Lucho E.I.R.L.", rutCuerpo: 76044781, giro: "Minimarket y almacén",
    correo: "donlucho@minimarket.test", telefono: "+56 9 8456 1290", usuario: "Luis Contreras", comunaCodigo: "13110", calle: "Av. Vicuña Mackenna Oriente", numero: "7120",
    requiereFactura: false, frecuencia: 1.5, rubros: ["general", "bebidas_aseo", "lacteos"]
  },
  {
    id: 1009, usuarioId: 1009, direccionId: 1009, nombre: "La Picá Rodante", razon: "Food Truck La Picá Rodante SpA", rutCuerpo: 77288116, giro: "Venta de comida rápida en carro móvil",
    correo: "pedidos@lapicarodante.test", telefono: "+56 9 5544 7781", usuario: "La Picá Rodante", comunaCodigo: "13201", calle: "Av. Concha y Toro", numero: "3200",
    requiereFactura: false, frecuencia: 1, rubros: ["carnes", "frutas", "bebidas_aseo"]
  }
];
const NUEVOS_COMPRADORES = COMPRADORES.filter((c) => !c.seed);

// Hash bcrypt de la clave comun (Cotizapp.2026, CLAVE_PRUEBA del seed) con sal
// fija para que el archivo no cambie en cada generacion.
const HASH_CLAVE = bcrypt.hashSync("Cotizapp.2026", "$2b$10$CotizappDatosQAsemilla");
if (!bcrypt.compareSync("Cotizapp.2026", HASH_CLAVE)) throw new Error("hash bcrypt invalido");

function generar01() {
  const direcciones: Fila[] = [];
  const organizaciones: Fila[] = [];
  const usuarios: Fila[] = [];
  NUEVOS.forEach((p, i) => {
    direcciones.push({ id: 1000 + i, comuna_id: comunaId(p.comunaCodigo), calle: p.calle, numero: p.numero, complemento: null, referencia: null });
    organizaciones.push({
      id: p.id, tipo: "proveedor", razon_social: p.razon, rut: rut(p.rutCuerpo), nombre_fantasia: p.nombre, giro: p.giro,
      email_contacto: p.correo, telefono: p.telefono, direccion_id: 1000 + i, estado: p.estado,
      comision_pct: p.comisionPct.toFixed(2), plazo_estandar_horas: p.plazoHoras, plazo_fuera_region_horas: p.plazoHoras * 3,
      hora_corte: p.horaCorte, despacho_gratis_desde: p.gratisDesde, ofrece_despacho: 1, ofrece_retiro: p.puntoRetiro ? 1 : 0,
      entregas_a_tiempo_pct: p.aTiempo, banco: p.banco, cuenta_bancaria: `00-${String(p.id).slice(-3)}-${String(p.rutCuerpo).slice(0, 5)}-0${i + 1}`,
      creada_en: new Date(DESDE.getTime() - (40 - i * 6) * DIA)
    });
    usuarios.push({
      id: p.id, organizacion_id: p.id, rol_id: ROL.proveedor, nombre: `Ventas ${p.nombre}`, email: p.correo, rut: null, telefono: p.telefono,
      hash_clave: HASH_CLAVE, mfa_estado: "inactivo", ultimo_acceso: null, estado: p.estado === "activa" ? "activo" : "invitado"
    });
  });
  NUEVOS_COMPRADORES.forEach((c, i) => {
    direcciones.push({ id: c.direccionId, comuna_id: comunaId(c.comunaCodigo), calle: c.calle, numero: c.numero, complemento: c.complemento ?? null, referencia: i === 0 ? "Recepción de mercadería por acceso de camiones, andén 2" : null });
    organizaciones.push({
      id: c.id, tipo: "cliente", razon_social: c.razon, rut: rut(c.rutCuerpo), nombre_fantasia: c.nombre, giro: c.giro,
      email_contacto: c.correo, telefono: c.telefono, direccion_id: c.direccionId, estado: "activa",
      comision_pct: null, plazo_estandar_horas: null, plazo_fuera_region_horas: null, hora_corte: null, despacho_gratis_desde: null,
      ofrece_despacho: null, ofrece_retiro: null, entregas_a_tiempo_pct: null, banco: null, cuenta_bancaria: null,
      creada_en: new Date(DESDE.getTime() - (30 - i * 5) * DIA)
    });
    usuarios.push({
      id: c.usuarioId, organizacion_id: c.id, rol_id: ROL.comprador, nombre: c.usuario, email: c.correo, rut: null, telefono: c.telefono,
      hash_clave: HASH_CLAVE, mfa_estado: "inactivo", ultimo_acceso: null, estado: "activo"
    });
  });

  const puntos: Fila[] = [];
  const direccionesRetiro: Fila[] = [];
  NUEVOS.filter((p) => p.puntoRetiro).forEach((p, i) => {
    const dir = 1020 + i;
    direccionesRetiro.push({ id: dir, comuna_id: comunaId(p.comunaCodigo), calle: p.calle, numero: p.numero, complemento: "Retiro de pedidos", referencia: null });
    puntos.push({ id: 1000 + i, proveedor_id: p.id, direccion_id: dir, nombre: p.puntoRetiro!.nombre, horario: p.puntoRetiro!.horario, activo: 1 });
  });

  // Cobertura: RM completa para todos; Huerta y Carnes Austral tambien V region.
  const cobertura: Fila[] = [];
  let idCob = 1000;
  for (const p of NUEVOS) {
    cobertura.push({ id: idCob++, proveedor_id: p.id, comuna_id: null, region_codigo: "13", costo_despacho: p.costoDespachoRM, plazo_horas: p.plazoHoras });
    if (p.id === 1000 || p.id === 1003) {
      cobertura.push({ id: idCob++, proveedor_id: p.id, comuna_id: null, region_codigo: "05", costo_despacho: p.costoDespachoRM * 2 + 2000, plazo_horas: p.plazoHoras * 3 });
    }
  }

  // Documentos: aprobados para los activos (uno por vencer); pendientes para
  // el que esta en revision.
  const documentos: Fila[] = [];
  let idDoc = 1000;
  NUEVOS.forEach((p, i) => {
    for (const tipo of ["inicio_actividades", "resolucion_sanitaria", "vigencia"] as const) {
      const vence = tipo === "resolucion_sanitaria" ? new Date(Date.UTC(2027, 1 + i * 2, 28)) : null;
      const porVencer = p.id === 1002 && tipo === "resolucion_sanitaria";
      const activo = p.estado === "activa";
      // vigencia (exigida para aprobar) va en su propio rango de ids para no
      // mover los ids de los documentos que ya estaban en la base de QA.
      documentos.push({
        id: tipo === "vigencia" ? 1100 + i : idDoc++, proveedor_id: p.id, tipo, url: `https://storage.cotizapp.test/proveedores/${p.id}/${tipo}.pdf`,
        vence_en: porVencer ? "2026-12-15" : vence ? fecha(vence) : null,
        estado: porVencer ? "por_vencer" : "al_dia",
        revision_estado: activo ? "aprobado" : "pendiente",
        revisado_por: activo ? USR_SEED.soporte : null,
        revisado_en: activo ? new Date(DESDE.getTime() - (34 - i * 6) * DIA) : null,
        motivo_rechazo: null
      });
    }
  });

  const auditoria: Fila[] = NUEVOS.filter((p) => p.estado === "activa").map((p, i) => ({
    id: 1000 + i, usuario_id: USR_SEED.admin, entidad: "organizacion", entidad_id: p.id, accion: "aprobar",
    datos_antes: { estado: "en_revision" }, datos_despues: { estado: "activa" }, ip: null,
    creado_en: new Date(DESDE.getTime() - (33 - i * 6) * DIA)
  }));
  const moderacion: Fila[] = [
    { id: 1000, tipo: "alta_proveedor", entidad: "organizacion", entidad_id: 1004, detalle: "Solicitud de alta de Pesquera Caleta Sur: falta revisar inicio de actividades y resolución sanitaria", estado: "abierto", asignado_a: USR_SEED.soporte, creado_en: new Date(HOY.getTime() - 3 * DIA), resuelto_en: null }
  ];

  archivo("01-organizaciones-y-usuarios.sql", "Datos de QA 01: proveedores y compradores nuevos, sus usuarios, cobertura y documentos", [
    insert("direccion", [...direcciones, ...direccionesRetiro]),
    insert("organizacion", organizaciones),
    insert("usuario", usuarios),
    insert("punto_retiro", puntos),
    insert("proveedor_cobertura", cobertura),
    insert("proveedor_documento", documentos),
    insert("auditoria_log", auditoria),
    insert("moderacion_caso", moderacion)
  ]);
  return { puntos };
}

// --------------------------------------------- 02: productos y ofertas

// [categoriaId, rubro, nombre, marca, formato, contenido, unidad, precioReferencia]
type DefProducto = [number, Rubro, string, string | null, string, string, "kg" | "L" | "unidad", number];
const PRODUCTOS: DefProducto[] = [
  // Aceites
  [8, "general", "Aceite de canola", "Chef", "Botella 1 L", "1", "L", 2990],
  [8, "general", "Aceite de maravilla", "Natura", "Botella 1 L", "1", "L", 2790],
  [8, "general", "Aceite de oliva extra virgen", "Talliani", "Bidón 5 L", "5", "L", 42990],
  // Arroz y legumbres
  [9, "general", "Arroz grado 2", "Miraflores", "Saco 25 kg", "25", "kg", 27990],
  [9, "general", "Arroz integral", "Tucapel", "Bolsa 1 kg", "1", "kg", 2190],
  [9, "general", "Porotos tórtola", null, "Bolsa 1 kg", "1", "kg", 3290],
  [9, "general", "Garbanzos", null, "Bolsa 1 kg", "1", "kg", 2890],
  [9, "general", "Lentejas 4 mm", null, "Saco 25 kg", "25", "kg", 52990],
  // Abarrotes
  [1, "general", "Spaghetti N°5", "Carozzi", "Paquete 5 kg", "5", "kg", 8490],
  [1, "general", "Salsa de tomate", "Pomarola", "Caja 1 kg", "1", "kg", 2490],
  [1, "general", "Atún lomitos en agua", "Van Camp's", "Lata 1,88 kg", "1.88", "kg", 18990],
  [1, "general", "Mayonesa", "Hellmann's", "Doypack 3,5 kg", "3.5", "kg", 14990],
  [1, "general", "Ketchup", "Traverso", "Doypack 1 kg", "1", "kg", 3690],
  [1, "general", "Sal fina", "Lobos", "Saco 25 kg", "25", "kg", 9990],
  [1, "general", "Café molido", "Juan Valdez", "Bolsa 1 kg", "1", "kg", 18990],
  [1, "general", "Té negro", "Supremo", "Caja 250 bolsitas", "250", "unidad", 6490],
  // Quesos
  [10, "lacteos", "Queso mantecoso", "Colún", "Horma 4 kg", "4", "kg", 33990],
  [10, "lacteos", "Queso parmesano rallado", "Santa Rosa", "Bolsa 1 kg", "1", "kg", 15990],
  [10, "lacteos", "Queso crema", "Philadelphia", "Pote 1,36 kg", "1.36", "kg", 14490],
  [10, "lacteos", "Queso de cabra", null, "Unidad 1 kg", "1", "kg", 12990],
  // Leches y cremas
  [11, "lacteos", "Leche descremada", "Colún", "Caja 1 L", "1", "L", 1090],
  [11, "lacteos", "Crema espesa", "Nestlé", "Caja 1 L", "1", "L", 5990],
  [11, "lacteos", "Yogurt natural", "Soprole", "Balde 1 kg", "1", "kg", 2990],
  [11, "lacteos", "Leche condensada", "Nestlé", "Lata 397 g", "0.397", "kg", 1890],
  // Lacteos y huevos
  [2, "lacteos", "Huevos de color extra", null, "Bandeja 30 un", "30", "unidad", 7490],
  [2, "lacteos", "Huevos de codorniz", null, "Bandeja 24 un", "24", "unidad", 3490],
  // Vacuno
  [12, "carnes", "Lomo vetado de vacuno", null, "Envasado al vacío 1 kg", "1", "kg", 15990],
  [12, "carnes", "Plateada de vacuno", null, "Envasado al vacío 1 kg", "1", "kg", 11490],
  [12, "carnes", "Carne molida 5% grasa", null, "Bolsa 1 kg", "1", "kg", 8990],
  [12, "carnes", "Asiento de picana", null, "Envasado al vacío 1 kg", "1", "kg", 12990],
  [12, "carnes", "Osobuco de vacuno", null, "Bolsa 1 kg", "1", "kg", 6990],
  // Pollo
  [13, "carnes", "Trutro entero de pollo", null, "Bolsa 2,5 kg", "2.5", "kg", 9990],
  [13, "carnes", "Alitas de pollo", null, "Bolsa 1 kg", "1", "kg", 4490],
  [13, "carnes", "Pollo entero", null, "Unidad 2,2 kg", "2.2", "kg", 6990],
  [13, "carnes", "Filetillo de pollo", null, "Bolsa 1 kg", "1", "kg", 7490],
  // Carnes (cerdo y pescados)
  [3, "carnes", "Costillar de cerdo", null, "Envasado al vacío 1 kg", "1", "kg", 7990],
  [3, "carnes", "Lomo de cerdo", null, "Envasado al vacío 1 kg", "1", "kg", 6990],
  [3, "carnes", "Longaniza", "Chillán", "Paquete 1 kg", "1", "kg", 6490],
  [3, "pescados", "Filete de salmón", null, "Envasado al vacío 1 kg", "1", "kg", 14990],
  [3, "pescados", "Reineta en filete", null, "Bolsa 1 kg", "1", "kg", 9990],
  // Frutas y verduras
  [4, "frutas", "Papa", null, "Saco 25 kg", "25", "kg", 14990],
  [4, "frutas", "Cebolla", null, "Malla 10 kg", "10", "kg", 8990],
  [4, "frutas", "Zanahoria", null, "Granel 1 kg", "1", "kg", 990],
  [4, "frutas", "Lechuga escarola", null, "Unidad", "1", "unidad", 990],
  [4, "frutas", "Limón", null, "Malla 5 kg", "5", "kg", 6990],
  [4, "frutas", "Plátano", null, "Granel 1 kg", "1", "kg", 1290],
  [4, "frutas", "Manzana fuji", null, "Caja 18 kg", "18", "kg", 18990],
  [4, "frutas", "Pimentón rojo", null, "Granel 1 kg", "1", "kg", 2490],
  [4, "frutas", "Ajo", null, "Malla 1 kg", "1", "kg", 4990],
  [4, "frutas", "Cilantro", null, "Atado", "1", "unidad", 590],
  // Bebidas
  [5, "bebidas_aseo", "Agua mineral sin gas", "Cachantun", "Botella 1,6 L", "1.6", "L", 990],
  [5, "bebidas_aseo", "Agua mineral con gas", "Vital", "Botella 1,6 L", "1.6", "L", 1090],
  [5, "bebidas_aseo", "Jugo de naranja", "Andina", "Caja 1 L", "1", "L", 1590],
  [5, "bebidas_aseo", "Néctar de durazno", "Watt's", "Caja 1,5 L", "1.5", "L", 1890],
  [5, "bebidas_aseo", "Bebida cola zero", "Coca-Cola", "Botella desechable 3 L", "3", "L", 3390],
  [5, "bebidas_aseo", "Bebida limón", "Sprite", "Botella desechable 3 L", "3", "L", 2990],
  // Panaderia y pasteleria
  [6, "panaderia", "Pan de molde blanco", "Ideal", "Bolsa 750 g", "0.75", "kg", 2690],
  [6, "panaderia", "Chocolate de cobertura semiamargo", "Costa", "Barra 1 kg", "1", "kg", 9990],
  [6, "panaderia", "Polvo de hornear", "Royal", "Tarro 1 kg", "1", "kg", 6490],
  [6, "panaderia", "Manjar pastelero", "Nestlé", "Balde 5 kg", "5", "kg", 21990],
  [6, "panaderia", "Esencia de vainilla", "Gourmet", "Botella 1 L", "1", "L", 4990],
  // Harinas
  [14, "harinas", "Harina con polvos de hornear", "Selecta", "Saco 25 kg", "25", "kg", 23990],
  [14, "harinas", "Maicena", "Maizena", "Caja 1 kg", "1", "kg", 2690],
  [14, "harinas", "Sémola", "Carozzi", "Bolsa 1 kg", "1", "kg", 1990],
  // Azucar y endulzantes
  [15, "harinas", "Azúcar flor", "Iansa", "Bolsa 1 kg", "1", "kg", 1990],
  [15, "harinas", "Azúcar rubia", "Iansa", "Bolsa 1 kg", "1", "kg", 2290],
  [15, "harinas", "Endulzante sucralosa", "Daily", "Frasco 1 L", "1", "L", 7990],
  // Aseo y desechables
  [7, "bebidas_aseo", "Detergente líquido", "Omo", "Bidón 5 L", "5", "L", 15990],
  [7, "bebidas_aseo", "Cloro tradicional", "Clorox", "Bidón 5 L", "5", "L", 4990],
  [7, "bebidas_aseo", "Lavalozas concentrado", "Quix", "Bidón 5 L", "5", "L", 8990],
  [7, "bebidas_aseo", "Toalla de papel", "Elite", "Pack 6 rollos", "6", "unidad", 7490],
  [7, "bebidas_aseo", "Bolsas de basura 80x110", null, "Paquete 100 un", "100", "unidad", 9990],
  [7, "bebidas_aseo", "Vasos de polipapel 12 oz", null, "Caja 1.000 un", "1000", "unidad", 34990],
  [7, "bebidas_aseo", "Servilletas de mesa", "Elite", "Paquete 500 un", "500", "unidad", 4490],
  [7, "bebidas_aseo", "Film plástico", null, "Rollo 300 m", "300", "unidad", 8990]
];

// Prefijo de SKU por categoria (mismo estilo que el seed).
const PREFIJO: Record<number, string> = { 1: "ABA", 2: "HUE", 3: "CAR", 4: "FRV", 5: "BEB", 6: "PAN", 7: "ASE", 8: "ACE", 9: "LEG", 10: "QUE", 11: "LEC", 12: "VAC", 13: "POL", 14: "HAR", 15: "AZU" };
// Precio por mayor (KAN-212): el precio de la oferta es el de UNA CAJA. Las
// unidades por caja salen del formato: los sacos y bidones grandes (10 kg o L
// o mas) se venden de a uno; los formatos de 3 a 9 kg o L, de a 4; los chicos,
// de a 6 (kg) o 12 (L); lo que se cuenta por unidad, en cajas de 10 paquetes.
function unidadesPorCaja(unidad: string, contenido: string | number | null): number {
  const c = Number(contenido ?? 0);
  if (unidad === "unidad") return 10;
  if (c >= 10) return 1;
  if (c >= 3) return 4;
  return unidad === "L" ? 12 : 6;
}

// precio = el de la caja; porUnidad = el que se compara con la referencia.
type Oferta = { id: number; productoId: number; proveedorId: number; precio: number; porUnidad: number; unidades: number; nombre: string; formato: string; estado: string };

function generar02() {
  const contadorSku = new Map<string, number>();
  const productos = PRODUCTOS.map(([categoriaId, rubro, nombre, marca, formato, contenido, unidad, ref], i) => {
    const pref = PREFIJO[categoriaId]!;
    const n = (contadorSku.get(pref) ?? 0) + 1;
    contadorSku.set(pref, n);
    const borrador = i === 19 || i === 64; // queso de cabra y azucar flor: fichas en borrador
    return {
      fila: {
        id: 1000 + i, categoria_id: categoriaId, sku: `${pref}-1${String(n).padStart(3, "0")}`, ean: ean(i), nombre, marca, formato, contenido, unidad,
        descripcion: `${nombre}${marca ? ` ${marca}` : ""}, formato ${formato.toLowerCase()}. Para uso en cocina profesional.`,
        precio_referencia: ref, tope_sobre_referencia_pct: 30, imagenes: null, estado: borrador ? "borrador" : estadoProducto(categoriaId),
        creado_por: USR_SEED.editor, creado_en: new Date(DESDE.getTime() - (20 - (i % 20)) * DIA)
      } as Fila,
      rubro, ref, nombre, formato, publicado: !borrador
    };
  });

  // Ofertas: 1-3 proveedores activos del rubro por producto, a precios
  // alrededor de la referencia. Los del seed y los nuevos compiten.
  const ofertas: Oferta[] = [];
  const filasOferta: Fila[] = [];
  let idOferta = 1000;
  const agregarOferta = (productoId: number, prov: Prov, ref: number, nombre: string, formato: string, unidad: string, contenido: string | number | null, estado = "publicada", factor?: number) => {
    if (ofertas.some((o) => o.productoId === productoId && o.proveedorId === prov.id)) {
      throw new Error(`Oferta repetida: producto ${productoId} x proveedor ${prov.id}`);
    }
    // La referencia es por unidad: el precio de la caja es el de la unidad x unidades.
    const porUnidad = precio(ref * (factor ?? 0.9 + azar() * 0.16));
    const unidades = unidadesPorCaja(unidad, contenido);
    const precioCaja = porUnidad * unidades;
    const cajas = 20 + entre(0, 80);
    const id = idOferta++;
    ofertas.push({ id, productoId, proveedorId: prov.id, precio: precioCaja, porUnidad, unidades, nombre, formato, estado });
    filasOferta.push({
      id, producto_id: productoId, proveedor_id: prov.id, precio_unitario: precioCaja, unidades_por_caja: unidades,
      cajas_disponibles: cajas - entre(0, 15), cajas_iniciales: cajas, minimo_compra: 1, plazo_horas: prov.plazoHoras,
      modalidad_entrega: prov.modalidad, notas_cliente: prov.puntoRetiro ? `Retiro en ${prov.puntoRetiro.nombre}` : null, estado,
      actualizada_en: new Date(DESDE.getTime() - entre(0, 10) * DIA)
    });
    return id;
  };

  productos.forEach((p, i) => {
    const candidatos = ACTIVOS.filter((pr) => pr.rubros.includes(p.rubro));
    const pesca = PROV.get(1004)!;
    const def = PRODUCTOS[i]!;
    if (p.rubro === "pescados") {
      // La pesquera en revision deja sus ofertas en borrador; FrigoSur y
      // Carnes Austral venden pescado mientras tanto.
      agregarOferta(p.fila.id as number, pesca, p.ref, p.nombre, p.formato, def[6], def[5], "borrador");
      for (const pr of [PROV.get(4)!, PROV.get(1003)!]) agregarOferta(p.fila.id as number, pr, p.ref, p.nombre, p.formato, def[6], def[5], p.publicado ? "publicada" : "borrador");
      return;
    }
    const n = Math.min(candidatos.length, i % 5 === 0 ? 1 : i % 3 === 0 ? 3 : 2);
    const elegidos = [...candidatos].sort((a, b) => ((a.id * 7 + i * 13) % 11) - ((b.id * 7 + i * 13) % 11)).slice(0, n);
    for (const pr of elegidos) agregarOferta(p.fila.id as number, pr, p.ref, p.nombre, p.formato, def[6], def[5], p.publicado ? "publicada" : "borrador");
  });

  // Competencia nueva sobre productos del seed.
  const extra: [number, number][] = [[14, 1000], [15, 1000], [5, 1001], [6, 1001], [10, 1001], [16, 1002], [17, 1002], [12, 1003], [13, 1003], [9, 1002]];
  for (const [productoId, provId] of extra) {
    const ps = productosSeed.find((x) => x.id === productoId)!;
    agregarOferta(productoId, PROV.get(provId)!, ps.precioReferencia, ps.nombre, ps.formato, ps.unidad, ps.contenido);
  }
  // Una oferta por sobre el tope de referencia (genera caso de moderacion) y
  // dos pausadas por quiebre de stock.
  // Primer par (producto publicado, proveedor activo del rubro) sin oferta.
  let caraProducto: (typeof productos)[number] | undefined;
  let caraProveedor: Prov | undefined;
  for (const p of productos.filter((x) => x.publicado)) {
    caraProveedor = ACTIVOS.find((pr) => pr.rubros.includes(p.rubro) && !ofertas.some((o) => o.productoId === p.fila.id && o.proveedorId === pr.id));
    if (caraProveedor) { caraProducto = p; break; }
  }
  if (!caraProducto || !caraProveedor) throw new Error("No hay par libre para la oferta fuera de rango");
  const defCara = PRODUCTOS[(caraProducto.fila.id as number) - 1000]!;
  const ofertaCara = agregarOferta(caraProducto.fila.id as number, caraProveedor, caraProducto.ref, caraProducto.nombre, caraProducto.formato, defCara[6], defCara[5], "publicada", 1.38);
  const pausadas = [ofertas.find((o) => o.proveedorId === 1002 && o.estado === "publicada")!, ofertas.find((o) => o.proveedorId === 1000 && o.estado === "publicada" && o.productoId > 1040)!];
  for (const o of pausadas) {
    o.estado = "pausada";
    const f = filasOferta.find((x) => x.id === o.id)!;
    f.estado = "pausada";
    f.cajas_disponibles = 0;
  }

  // Historial de precios: algunos ajustes recientes.
  const historial: Fila[] = ofertas
    .filter((o, i) => o.estado === "publicada" && i % 9 === 0)
    .slice(0, 14)
    .map((o, i) => ({
      id: 1000 + i, oferta_id: o.id, precio_anterior: precio(o.porUnidad * 1.06) * o.unidades, precio_nuevo: o.precio, cajas_anteriores: null, cajas_nuevas: null,
      motivo: elegir(["Ajuste por costo de proveedor", "Promoción mensual", "Precio por volumen", "Ajuste de temporada"]),
      cambiado_por: USUARIO_DE_PROVEEDOR[o.proveedorId]!, cambiado_en: new Date(HOY.getTime() - entre(2, 60) * DIA)
    }));
  for (const o of pausadas) {
    historial.push({ id: 1000 + historial.length, oferta_id: o.id, precio_anterior: null, precio_nuevo: null, cajas_anteriores: 8, cajas_nuevas: 0, motivo: "Quiebre de stock, oferta pausada", cambiado_por: USUARIO_DE_PROVEEDOR[o.proveedorId]!, cambiado_en: new Date(HOY.getTime() - 4 * DIA) });
  }

  // Catalogo solo con alimentos (KAN-222): las fichas que no son alimentos
  // quedan archivadas (arriba; la categoria ya viene oculta desde el seed, aca
  // no se tocan categorias) y todas sus ofertas, tambien las que compiten
  // sobre productos del seed, se escriben pausadas. El arreglo `ofertas` se
  // queda con el estado que tenian en el periodo de las ordenes y la
  // analitica (agosto-noviembre), que es lo que usan generar03 y generar04.
  const categoriaDe = (productoId: number) =>
    productoId >= 1000 ? PRODUCTOS[productoId - 1000]![0] : productosSeed.find((x) => x.id === productoId)!.categoriaId;
  const archivadas: Fila[] = [];
  for (const f of filasOferta) {
    if (!CATEGORIAS_ARCHIVADAS.has(categoriaDe(f.producto_id as number))) continue;
    f.estado = "pausada";
    archivadas.push(f);
  }
  const archivados = productos.filter((p) => p.fila.estado === "archivado");
  // IDs: los de "Aseo y desechables" siguen en 1030+ (KAN-222); los de las
  // categorias archivadas despues (frutas y verduras, 2026-12-12) van desde
  // 4900, para no pisar filas de auditoria creadas a mano en QA si se vuelve a
  // aplicar el archivo sobre una base viva.
  let otroArchivo = 0;
  let aseoArchivo = 0;
  const auditoriaArchivo: Fila[] = archivados.map((p) => ({
    id: p.fila.categoria_id === 7 ? 1030 + aseoArchivo++ : 4900 + otroArchivo++, usuario_id: USR_SEED.editor, entidad: "producto", entidad_id: p.fila.id, accion: "editar",
    datos_antes: { sku: p.fila.sku, estado: "publicado" },
    datos_despues: { sku: p.fila.sku, estado: "archivado", motivo: motivoArchivo(p.fila.categoria_id as number) },
    ip: null, creado_en: new Date(HOY.getTime() - 1 * DIA)
  }));

  const ofertaCaraDef = ofertas.find((o) => o.id === ofertaCara)!;
  const moderacion: Fila[] = [
    { id: 1001, tipo: "precio_fuera_rango", entidad: "oferta", entidad_id: ofertaCara, detalle: `Precio por unidad $${ofertaCaraDef.porUnidad.toLocaleString("es-CL")} (caja de ${ofertaCaraDef.unidades} a $${ofertaCaraDef.precio.toLocaleString("es-CL")}) supera en más de 30% la referencia de $${caraProducto.ref.toLocaleString("es-CL")} (${caraProducto.nombre})`, estado: "abierto", asignado_a: USR_SEED.soporte, creado_en: new Date(HOY.getTime() - 6 * DIA), resuelto_en: null },
    { id: 1002, tipo: "ficha_duplicada", entidad: "producto", entidad_id: 1019, detalle: "Posible duplicado de otra ficha de queso de cabra cargada por catálogo", estado: "descartado", asignado_a: USR_SEED.editor, creado_en: new Date(HOY.getTime() - 25 * DIA), resuelto_en: new Date(HOY.getTime() - 24 * DIA) }
  ];
  const auditoria: Fila[] = productos.filter((_, i) => i % 12 === 0).map((p, i) => ({
    id: 1010 + i, usuario_id: USR_SEED.editor, entidad: "producto", entidad_id: p.fila.id, accion: "crear", datos_antes: null,
    datos_despues: { sku: p.fila.sku, estado: p.publicado ? "publicado" : "borrador" }, ip: null, creado_en: p.fila.creado_en
  }));

  archivo("02-productos-y-ofertas.sql", "Datos de QA 02: fichas de producto y ofertas de los proveedores", [
    insert("producto", productos.map((p) => p.fila)),
    insert("oferta", filasOferta),
    insert("oferta_precio_historial", historial),
    insert("moderacion_caso", moderacion),
    insert("auditoria_log", [...auditoria, ...auditoriaArchivo])
  ]);
  console.log(`archivados: ${archivados.length} productos, ${archivadas.length} ofertas pausadas`);
  return { productos, ofertas: ofertas.filter((o) => o.estado === "publicada"), archivadas: new Set(archivadas.map((f) => f.id as number)) };
}

// --------------------------------------------- 03: ordenes y lo que cuelga

const COMENTARIOS: Record<number, (string | null)[]> = {
  5: ["Excelente, todo llegó perfecto y a la hora.", "Muy buena calidad, repetiremos.", "Puntuales como siempre.", null, null],
  4: ["Buen servicio, llegó dentro del plazo.", "Todo bien, solo faltó avisar la hora de llegada.", "Calidad correcta.", null, null],
  3: ["Llegó con un día de atraso.", "Un par de productos con fecha de vencimiento corta.", "Faltó una caja; la repusieron después.", null],
  2: ["Llegó tarde y con productos dañados.", "Tuvimos que reclamar dos veces."],
  1: ["No llegó en la fecha comprometida."]
};

// Semanas lun-dom en UTC (como el seed y como agrupa SQL).
function inicioSemana(d: Date): Date {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  return new Date(x.getTime() - ((x.getUTCDay() + 6) % 7) * DIA);
}
// Semanas que el seed ya liquido para sus proveedores (31-ago a 18-oct): las
// entregas de proveedores del seed no caen ahi, para no repetir cortes.
const SEMANAS_SEED = { desde: new Date("2026-08-31T00:00:00Z"), hasta: new Date("2026-10-19T00:00:00Z") };

function generar03(ofertas: Oferta[], puntos: Fila[], archivadas: ReadonlySet<number>) {
  const porProveedor = new Map<number, Oferta[]>();
  for (const o of ofertas) porProveedor.set(o.proveedorId, [...(porProveedor.get(o.proveedorId) ?? []), o]);

  // Fechas de las ordenes: 32 repartidas entre el 21-ago y el 9-nov y 10 en
  // los ultimos 10 dias, para que haya pedidos en curso en todos los estados.
  const ordenesDef: { creada: Date; cliente: Comprador }[] = [];
  const pesos = COMPRADORES.flatMap((c) => Array(Math.round(c.frecuencia * 2)).fill(c) as Comprador[]);
  const N = 42;
  for (let i = 0; i < N; i++) {
    const diaOffset = i < 32 ? Math.floor((i / 31) * 80) : 81 + Math.floor(((i - 32) / 9) * 8.9);
    const dia = new Date(DESDE.getTime() + diaOffset * DIA);
    const creada = new Date(dia.getTime() + (12 + entre(0, 10)) * HORA + entre(0, 59) * 60 * 1000);
    ordenesDef.push({ creada, cliente: pesos[(i * 7 + entre(0, pesos.length - 1)) % pesos.length]! });
  }
  ordenesDef.sort((a, b) => a.creada.getTime() - b.creada.getTime());

  const ordenes: Fila[] = [];
  const envios: (Fila & { _entregado?: Date; _rut?: string })[] = [];
  const lineas: Fila[] = [];
  const calificaciones: Fila[] = [];
  let idEnvio = 1000;
  let idLinea = 1000;
  let idCalif = 1000;

  ordenesDef.forEach(({ creada, cliente }, i) => {
    const id = 1000 + i;
    const edad = (HOY.getTime() - creada.getTime()) / DIA;
    // Estado segun antiguedad, con algunos casos especiales.
    // Las 32 primeras ya se entregaron (salvo una reembolsada); las 10 de los
    // ultimos dias cubren todo el ciclo, de la mas antigua a la mas nueva.
    const RECIENTES: [string, string][] = [
      ["entregada", "pagado"], ["entregada", "pagado"], ["despachada", "pagado"], ["entregada", "pagado"], ["despachada", "pagado"],
      ["en_preparacion", "pagado"], ["pendiente_pago", "fallido"], ["en_preparacion", "pagado"], ["pagada", "pagado"], ["pendiente_pago", "autorizado"]
    ];
    let [estado, estadoPago] = i >= 32 ? RECIENTES[i - 32]! : ["entregada", "pagado"];
    if (i === 12) [estado, estadoPago] = ["reembolsada", "reembolsado"];
    if (estado === "entregada" && edad < 2.5) throw new Error(`Orden ${id} entregada demasiado reciente`);

    // Proveedores de la orden: 1-3 del rubro del cliente.
    const fueraSemanasSeed = (p: Prov) =>
      !p.seed || (() => { const e = new Date(creada.getTime() + p.plazoHoras * HORA); return e < SEMANAS_SEED.desde || e >= SEMANAS_SEED.hasta; })();
    const candidatos = ACTIVOS.filter((p) => p.rubros.some((r) => cliente.rubros.includes(r)) && fueraSemanasSeed(p) && (porProveedor.get(p.id)?.length ?? 0) > 0);
    const nProv = Math.min(candidatos.length, 1 + (i % 3 === 0 ? 2 : i % 2));
    if (candidatos.length === 0) throw new Error(`Orden ${id} sin proveedores posibles para ${cliente.nombre}`);
    const provs = [...candidatos].sort((a, b) => ((a.id * 31 + i * 17) % 13) - ((b.id * 31 + i * 17) % 13)).slice(0, nProv);

    let subtotalOrden = 0;
    let despachoOrden = 0;
    let comisionOrden = 0;
    provs.forEach((p) => {
      const envioId = idEnvio++;
      const disponibles = porProveedor.get(p.id)!.filter((o) => cliente.rubros.includes(PRODUCTOS[o.productoId - 1000]?.[1] ?? p.rubros[0]!) || o.productoId < 1000);
      const pool = disponibles.length ? disponibles : porProveedor.get(p.id)!;
      const nLineas = Math.min(pool.length, entre(1, 4));
      const elegidas = [...pool].sort(() => azar() - 0.5).slice(0, nLineas);
      let subtotal = 0;
      for (const o of elegidas) {
        // Cantidades en cajas (KAN-212), segun el precio de la caja.
        const cantidad = o.precio < 30000 ? entre(2, 6) : o.precio < 100000 ? entre(1, 3) : entre(1, 2);
        const total = o.precio * cantidad;
        subtotal += total;
        lineas.push({ id: idLinea++, orden_envio_id: envioId, oferta_id: o.id, producto_id: o.productoId, nombre_producto: o.nombre, formato: o.formato, precio_unitario: o.precio, cantidad, total_linea: total });
      }
      const retiro = !!p.puntoRetiro && i % 4 === 1;
      const puntoRetiroId = retiro ? (puntos.find((x) => x.proveedor_id === p.id)!.id as number) : null;
      const costoDespacho = retiro || subtotal >= p.gratisDesde ? 0 : p.costoDespachoRM;
      const comisionMonto = Math.round((subtotal * p.comisionPct) / 100);
      const entregado = new Date(creada.getTime() + p.plazoHoras * HORA);
      const estadoEnvio =
        estado === "entregada" ? "entregado"
        : estado === "despachada" ? "despachado"
        : estado === "en_preparacion" ? (retiro ? "listo_retiro" : "en_preparacion")
        : estado === "reembolsada" ? "cancelado"
        : "por_despachar";
      envios.push({
        id: envioId, orden_id: id, proveedor_id: p.id, modalidad: retiro ? "retiro" : "despacho", punto_retiro_id: puntoRetiroId,
        direccion_entrega_id: retiro ? null : cliente.direccionId, plazo_horas: p.plazoHoras, costo_despacho: costoDespacho, subtotal,
        comision_pct: p.comisionPct.toFixed(2), comision_monto: comisionMonto, estado: estadoEnvio, liquidacion_id: null,
        monto_bruto_liquidado: null, comision_liquidada: null, monto_neto_liquidado: null,
        actualizado_en: estadoEnvio === "entregado" ? entregado : new Date(creada.getTime() + 2 * HORA),
        _entregado: estadoEnvio === "entregado" ? entregado : undefined
      });
      // ~80% de los envios entregados (hace mas de un dia) tienen calificacion.
      if (estadoEnvio === "entregado" && HOY.getTime() - entregado.getTime() > DIA && azar() < 0.82) {
        const puntaje = Math.max(1, Math.min(5, Math.round(p.calidad + (azar() - 0.5) * 1.8)));
        calificaciones.push({
          id: idCalif++, orden_envio_id: envioId, usuario_id: cliente.usuarioId, puntaje, comentario: elegir(COMENTARIOS[puntaje]!),
          creada_en: new Date(entregado.getTime() + (6 + entre(0, 40)) * HORA)
        });
      }
      subtotalOrden += subtotal;
      despachoOrden += costoDespacho;
      comisionOrden += comisionMonto;
    });

    ordenes.push({
      id, codigo: `CM-${11001 + i}`, usuario_id: cliente.usuarioId, organizacion_id: cliente.id, direccion_entrega_id: cliente.direccionId,
      subtotal: subtotalOrden, costo_despacho_total: despachoOrden, comision_total: comisionOrden, total: subtotalOrden + despachoOrden,
      requiere_factura: cliente.requiereFactura ? 1 : 0, estado, medio_pago: elegir(["tarjeta", "tarjeta", "transferencia", "linea_credito"]),
      estado_pago: estadoPago, referencia_pasarela: estadoPago === "fallido" ? null : `SIM-CM-${11001 + i}`, creada_en: creada,
      pagado_en: estadoPago === "pagado" || estadoPago === "reembolsado" ? new Date(creada.getTime() + 2 * 60 * 1000) : null
    });
  });

  // Liquidaciones: corte semanal por proveedor de lo entregado, cuando el
  // martes siguiente ya paso. El corte mas reciente queda pendiente de pago.
  const cortes = new Map<string, { proveedorId: number; desde: Date; envios: typeof envios }>();
  for (const e of envios.filter((x) => x._entregado)) {
    const desde = inicioSemana(e._entregado!);
    if (desde.getTime() + 8 * DIA > HOY.getTime()) continue;
    const clave = `${desde.getTime()}-${e.proveedor_id}`;
    if (!cortes.has(clave)) cortes.set(clave, { proveedorId: e.proveedor_id as number, desde, envios: [] });
    cortes.get(clave)!.envios.push(e);
  }
  const ultimo = Math.max(...[...cortes.values()].map((c) => c.desde.getTime()));
  const liquidaciones: Fila[] = [...cortes.values()]
    .sort((a, b) => a.desde.getTime() - b.desde.getTime() || a.proveedorId - b.proveedorId)
    .map((c, i) => {
      const id = 1000 + i;
      let bruto = 0;
      let comision = 0;
      for (const e of c.envios) {
        const b = (e.subtotal as number) + ((e.costo_despacho as number) ?? 0);
        Object.assign(e, { liquidacion_id: id, monto_bruto_liquidado: b, comision_liquidada: e.comision_monto, monto_neto_liquidado: b - (e.comision_monto as number) });
        bruto += b;
        comision += e.comision_monto as number;
      }
      const pagada = c.desde.getTime() !== ultimo;
      return {
        id, proveedor_id: c.proveedorId, periodo_desde: fecha(c.desde), periodo_hasta: fecha(new Date(c.desde.getTime() + 6 * DIA)),
        monto_bruto: bruto, comision, monto_neto: bruto - comision, estado: pagada ? "pagada" : "pendiente",
        pagada_en: pagada ? new Date(c.desde.getTime() + 8 * DIA + 14 * HORA) : null
      };
    });

  // DTE: guia (52) por envio entregado, factura (33) por orden que la pide y
  // nota de credito (61) para la reembolsada. Folios propios de QA (2001+ /
  // 6001+) para no chocar con el seed.
  const rutDe = (orgId: number) => RUT_SEED[orgId] ?? rut((PROV.get(orgId) ?? COMPRADORES.find((c) => c.id === orgId)!).rutCuerpo);
  const conIva = (total: number) => ({ neto: Math.round(total / 1.19), iva: total - Math.round(total / 1.19), total });
  const ordenPorId = new Map(ordenes.map((o) => [o.id as number, o]));
  const folio = new Map<string, number>();
  const siguiente = (clave: string, base: number) => { const f = (folio.get(clave) ?? base) + 1; folio.set(clave, f); return f; };
  const dte: Fila[] = [];
  let idDte = 1000;
  for (const e of envios.filter((x) => x._entregado)) {
    const o = ordenPorId.get(e.orden_id as number)!;
    dte.push({
      id: idDte++, tipo_dte: 52, folio: siguiente(`52-${e.proveedor_id}`, 2000), orden_id: null, orden_envio_id: e.id, emisor_rut: rutDe(e.proveedor_id as number),
      receptor_rut: rutDe(o.organizacion_id as number), ...conIva((e.subtotal as number) + ((e.costo_despacho as number) ?? 0)), track_id_sii: null,
      estado_sii: "aceptado", xml_url: null, pdf_url: null, emitido_en: new Date(e._entregado!.getTime() - 3 * HORA)
    });
  }
  for (const o of ordenes.filter((x) => x.requiere_factura && x.estado_pago !== "fallido" && x.estado_pago !== "autorizado")) {
    dte.push({
      id: idDte++, tipo_dte: 33, folio: siguiente("33", 6000), orden_id: o.id, orden_envio_id: null, emisor_rut: RUT_SEED[ORG_SEED.cotizapp]!,
      receptor_rut: rutDe(o.organizacion_id as number), ...conIva(o.total as number), track_id_sii: null,
      estado_sii: o.estado === "entregada" || o.estado === "reembolsada" ? "aceptado" : "enviado", xml_url: null, pdf_url: null,
      emitido_en: new Date((o.creada_en as Date).getTime() + 5 * 60 * 1000)
    });
  }
  const reembolsada = ordenes.find((o) => o.estado === "reembolsada")!;
  // Nota de credito solo si la orden tenia factura que anular.
  if (reembolsada.requiere_factura) dte.push({
    id: idDte++, tipo_dte: 61, folio: siguiente("61", 7000), orden_id: reembolsada.id, orden_envio_id: null, emisor_rut: RUT_SEED[ORG_SEED.cotizapp]!,
    receptor_rut: rutDe(reembolsada.organizacion_id as number), ...conIva(reembolsada.total as number), track_id_sii: null, estado_sii: "aceptado",
    xml_url: null, pdf_url: null, emitido_en: new Date((reembolsada.creada_en as Date).getTime() + 3 * DIA)
  });

  const reembolsoAuditoria: Fila[] = [{
    id: 1020, usuario_id: USR_SEED.soporte, entidad: "orden", entidad_id: reembolsada.id, accion: "reembolsar",
    datos_antes: { estado: "pagada", estado_pago: "pagado" }, datos_despues: { estado: "reembolsada", estado_pago: "reembolsado" }, ip: null,
    creado_en: new Date((reembolsada.creada_en as Date).getTime() + 3 * DIA)
  }];
  const reembolsoCaso: Fila[] = [{
    id: 1003, tipo: "reembolso", entidad: "orden", entidad_id: reembolsada.id, detalle: `Cliente anuló el pedido ${reembolsada.codigo} antes del despacho`,
    estado: "resuelto", asignado_a: USR_SEED.soporte, creado_en: new Date((reembolsada.creada_en as Date).getTime() + 1 * DIA),
    resuelto_en: new Date((reembolsada.creada_en as Date).getTime() + 3 * DIA)
  }];

  // Dos carros abiertos de compradores nuevos. Un carro abierto es de hoy:
  // nunca lleva ofertas pausadas por producto archivado (KAN-222).
  const carros: Fila[] = [1005, 1007].map((usuarioId, i) => {
    const items = ofertas.filter((o, k) => k % 23 === i * 5 && !archivadas.has(o.id)).slice(0, 3).map((o, k) => ({ oferta_id: o.id, cantidad: [2, 1, 3][k], precio_visto: o.precio }));
    return { id: 1000 + i, usuario_id: usuarioId, estado: "abierto", items, actualizado_en: new Date(HOY.getTime() - (i + 1) * 5 * HORA) };
  });

  const limpiar = (f: Fila) => Object.fromEntries(Object.entries(f).filter(([k]) => !k.startsWith("_")));
  archivo("03-ordenes.sql", "Datos de QA 03: ordenes de los ultimos 3 meses con envios, lineas, liquidaciones, DTE y calificaciones", [
    insert("orden", ordenes),
    insert("liquidacion", liquidaciones),
    insert("orden_envio", envios.map(limpiar)),
    insert("orden_linea", lineas),
    insert("calificacion", calificaciones),
    insert("documento_tributario", dte),
    insert("carro", carros),
    insert("moderacion_caso", reembolsoCaso),
    insert("auditoria_log", reembolsoAuditoria)
  ]);
  return { ordenes: ordenes.length, envios: envios.length, lineas: lineas.length, calificaciones: calificaciones.length, liquidaciones: liquidaciones.length, dte: dte.length };
}

// --------------------------------------------- 04: analitica

const BUSQUEDAS: [string, number][] = [
  ["aceite", 6], ["arroz", 3], ["queso", 6], ["pollo", 5], ["carne molida", 1], ["papa", 1], ["lomo", 2], ["harina", 3],
  ["salmon", 1], ["detergente", 1], ["cafe", 1], ["huevos", 3], ["agua mineral", 2], ["servilletas", 1], ["chocolate", 1],
  ["levadura", 0], ["mantequilla", 0], ["leche sin lactosa", 0], ["harina integral", 0], ["quinoa", 0], ["merken", 0]
];

function generar04(productos: { fila: Fila; publicado: boolean }[], ofertas: Oferta[]) {
  const publicados = [...productos.filter((p) => p.publicado).map((p) => p.fila.id as number), ...productosSeed.map((p) => p.id)];
  const ofertasDe = new Map<number, Oferta[]>();
  // La mas barata es por unidad, no por caja (KAN-212).
  for (const o of ofertas) ofertasDe.set(o.productoId, [...(ofertasDe.get(o.productoId) ?? []), o].sort((a, b) => a.porUnidad - b.porUnidad));
  const comunas = ["13101", "13105", "13110", "13114", "13119", "13120", "13123", "13125", "13128", "13201"].map(comunaId);
  const usuarios = [...COMPRADORES.map((c) => c.usuarioId)];

  const eventos: Fila[] = [];
  let id = 10000;
  for (let dia = new Date(DESDE); dia < new Date(HOY.getTime() - 12 * HORA); dia = new Date(dia.getTime() + DIA)) {
    const finde = dia.getUTCDay() === 0 || dia.getUTCDay() === 6;
    const crecimiento = 1 + (dia.getTime() - DESDE.getTime()) / (90 * DIA); // el trafico crece en el periodo
    const sesiones = Math.round((finde ? 5 : 12) * crecimiento) + entre(0, 4);
    for (let s = 0; s < sesiones; s++) {
      let t = dia.getTime() + (11 + azar() * 12) * HORA;
      const sesion = { sesion_id: uuid(), usuario_id: azar() < 0.3 ? elegir(usuarios) : null, comuna_id: elegir(comunas) };
      const evento = (e: Fila) => {
        t += (1 + azar() * 4) * 60 * 1000;
        eventos.push({
          id: id++, tipo_evento: e.tipo_evento, producto_id: e.producto_id ?? null, oferta_id: e.oferta_id ?? null, usuario_id: sesion.usuario_id,
          sesion_id: sesion.sesion_id, comuna_id: sesion.comuna_id, origen: e.origen ?? null, convirtio: e.convirtio ?? null,
          termino: e.termino ?? null, resultados: e.resultados ?? null, detalle: null, creado_en: new Date(t)
        });
      };
      const busco = azar() < 0.45;
      if (busco) {
        const [termino, resultados] = elegir(BUSQUEDAS);
        evento({ tipo_evento: "busqueda", termino, resultados });
        if (resultados === 0) continue;
      }
      const vistas = 1 + Math.floor(azar() * 3);
      for (let v = 0; v < vistas; v++) {
        const productoId = elegir(publicados);
        evento({ tipo_evento: "vista_producto", producto_id: productoId, origen: busco && v === 0 ? "busqueda" : elegir(["catalogo", "catalogo", "directo"]) });
        const delProducto = ofertasDe.get(productoId);
        if (!delProducto?.length || azar() >= 0.38) continue;
        const o = azar() < 0.6 ? delProducto[0]! : elegir(delProducto);
        evento({ tipo_evento: "click_oferta", producto_id: productoId, oferta_id: o.id, convirtio: azar() < (sesion.usuario_id ? 0.3 : 0.12) ? 1 : 0 });
      }
    }
  }
  archivo("04-analitica.sql", "Datos de QA 04: vistas, clicks y busquedas del 21-ago al 19-nov de 2026", [insert("evento_analitico", eventos, 500)]);
  return eventos.length;
}

// --------------------------------------------------------------------- main

const { puntos } = generar01();
const { productos, ofertas, archivadas } = generar02();
const resumen = generar03(ofertas, puntos, archivadas);
const eventos = generar04(productos, ofertas);
console.log({ productos: productos.length, ofertasPublicadas: ofertas.length, ...resumen, eventos });
