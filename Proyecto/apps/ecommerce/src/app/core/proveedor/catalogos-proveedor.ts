import { TipoCuentaBancaria, TipoDocumento } from "./panel-proveedor.service";

// Copias de los catalogos de @cotizapp/domain que usa el panel del proveedor
// (2026-12-12). Las apps web no dependen del paquete domain: el build de
// nginx (infra/nginx/Dockerfile) compila solo ecommerce y admin-site, sin
// packages/domain, y su dist no esta en el repo. Mantener alineado con:
// - packages/domain/src/entities/proveedor-documento.entity.ts (TIPOS_DOCUMENTO_PROVEEDOR, nombres)
// - packages/domain/src/entities/banco.entity.ts (BANCOS_CHILE, TIPOS_CUENTA_BANCARIA, ETIQUETA_TIPO_CUENTA)
// Los textos de ayuda de cada documento (descripcion, dondeObtener) NO se
// copian: llegan en GET /proveedor/documentos.

/** Los tres documentos exigidos, en el orden en que se muestran. */
export const TIPOS_DOCUMENTO_PROVEEDOR: readonly TipoDocumento[] = ["inicio_actividades", "resolucion_sanitaria", "vigencia"];

export const NOMBRE_DOCUMENTO: Readonly<Record<TipoDocumento, string>> = {
  inicio_actividades: "Inicio de actividades",
  resolucion_sanitaria: "Resolución sanitaria",
  vigencia: "Certificado de vigencia"
};

export const TIPOS_CUENTA_BANCARIA: readonly TipoCuentaBancaria[] = ["corriente", "vista", "ahorro", "rut"];

export const ETIQUETA_TIPO_CUENTA: Readonly<Record<TipoCuentaBancaria, string>> = {
  corriente: "Cuenta corriente",
  vista: "Cuenta vista",
  ahorro: "Cuenta de ahorro",
  rut: "CuentaRUT"
};

/** Bancos con codigo de institucion financiera (el banco se guarda por su nombre). */
export const BANCOS_CHILE: ReadonlyArray<{ codigo: string; nombre: string }> = [
  { codigo: "001", nombre: "Banco de Chile" },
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
