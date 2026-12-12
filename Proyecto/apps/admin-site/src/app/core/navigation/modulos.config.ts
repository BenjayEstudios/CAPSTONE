// Mapeo modulo -> permiso en un solo lugar. Un modulo con `permiso: null`
// siempre es visible; el resto se muestra (y su ruta se habilita) solo si
// el permiso del usuario es "parcial" o "total".
export interface ModuloAdmin {
  path: string;
  label: string;
  permiso: string | null;
  /**
   * Contador de pendientes de GET /admin/pendientes que se muestra al lado
   * del label (2026-12-12), y como se lee en voz alta ("3 casos abiertos").
   */
  pendiente?: PendienteModulo;
  /**
   * Un segundo contador que se suma al badge del modulo (2026-12-12:
   * Liquidaciones suma las solicitudes de anticipo por aprobar). El nombre
   * accesible los dice por separado: "3 liquidaciones por pagar y 2
   * solicitudes de anticipo".
   */
  pendienteExtra?: PendienteModulo;
}

export interface PendienteModulo { clave: ClavePendiente; uno: string; varios: string }

export type ClavePendiente = "moderacion" | "proveedores" | "ordenes" | "reembolsos" | "liquidaciones" | "anticipos";

export const MODULOS: readonly ModuloAdmin[] = [
  { path: "dashboard", label: "Dashboard", permiso: null },
  { path: "catalogo-maestro", label: "Catálogo maestro", permiso: "crear_producto" },
  { path: "categorias", label: "Categorías", permiso: "crear_producto" },
  { path: "moderacion", label: "Moderación", permiso: "aprobar_proveedor", pendiente: { clave: "moderacion", uno: "caso abierto", varios: "casos abiertos" } },
  { path: "proveedores", label: "Proveedores", permiso: "aprobar_proveedor", pendiente: { clave: "proveedores", uno: "proveedor por revisar", varios: "proveedores por revisar" } },
  { path: "ordenes", label: "Órdenes", permiso: "ver_todas_ordenes", pendiente: { clave: "ordenes", uno: "orden con problema", varios: "órdenes con problema" } },
  { path: "reembolsos", label: "Reembolsos", permiso: "emitir_reembolso", pendiente: { clave: "reembolsos", uno: "reembolso pendiente", varios: "reembolsos pendientes" } },
  { path: "usuarios", label: "Usuarios", permiso: "crear_usuario" },
  { path: "roles-permisos", label: "Roles y permisos", permiso: "cambiar_permisos" },
  { path: "plantillas-correo", label: "Plantillas de correo", permiso: "cambiar_permisos" },
  { path: "liquidaciones", label: "Liquidaciones", permiso: "liquidar_proveedor", pendiente: { clave: "liquidaciones", uno: "liquidación por pagar", varios: "liquidaciones por pagar" }, pendienteExtra: { clave: "anticipos", uno: "solicitud de anticipo", varios: "solicitudes de anticipo" } },
  { path: "auditoria", label: "Auditoría", permiso: "ver_auditoria" },
  { path: "tareas-programadas", label: "Tareas programadas", permiso: "gestionar_tareas" }
];

export const RUTA_INICIO = "/dashboard";
