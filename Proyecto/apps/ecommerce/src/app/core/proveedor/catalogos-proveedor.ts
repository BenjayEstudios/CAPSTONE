import { CATALOGO_DOCUMENTOS_PROVEEDOR } from "@cotizapp/documentos-proveedor";
import { TipoDocumento } from "./panel-proveedor.service";

// Catalogos de @cotizapp/domain que usa el panel del proveedor. Desde la
// integracion del 12-12 ya no son copias: se leen por ruta de
// packages/domain/src/entities/{proveedor-documento,banco}.entity.ts con los
// alias "@cotizapp/documentos-proveedor" y "@cotizapp/bancos" de
// tsconfig.json (el mismo mecanismo que "@cotizapp/reglas-cuenta"; esos
// archivos no importan nada, asi que el build de nginx los compila sin
// compilar el paquete). Los textos de ayuda de cada documento (descripcion,
// dondeObtener) llegan en GET /proveedor/documentos.
export { TIPOS_DOCUMENTO_PROVEEDOR } from "@cotizapp/documentos-proveedor";
export { BANCOS_CHILE, ETIQUETA_TIPO_CUENTA, TIPOS_CUENTA_BANCARIA } from "@cotizapp/bancos";

export const NOMBRE_DOCUMENTO: Readonly<Record<TipoDocumento, string>> = {
  inicio_actividades: CATALOGO_DOCUMENTOS_PROVEEDOR.inicio_actividades.nombre,
  resolucion_sanitaria: CATALOGO_DOCUMENTOS_PROVEEDOR.resolucion_sanitaria.nombre,
  vigencia: CATALOGO_DOCUMENTOS_PROVEEDOR.vigencia.nombre
};
