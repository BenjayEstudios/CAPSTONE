// Contadores de pendientes del menu del admin (2026-12-12): el numero que sale
// al lado de cada modulo. GET /admin/pendientes.
export type ModuloPendiente = "moderacion" | "proveedores" | "ordenes" | "reembolsos" | "liquidaciones" | "anticipos";

/** Solo trae las claves de los modulos que el usuario puede ver. */
export type ResumenPendientes = Partial<Record<ModuloPendiente, number>>;

export interface PendientesRepository {
  /**
   * Cuenta los pendientes de los modulos pedidos (consultas COUNT livianas):
   * - moderacion: casos abiertos;
   * - proveedores: proveedores en revision o con documentos por revisar;
   * - ordenes: con problema (pago fallido sin pagar, o pagadas hace mas de
   *   `horasAtraso` horas y aun sin despachar);
   * - reembolsos: solicitudes de reembolso abiertas en moderacion + notas de
   *   credito cuya devolucion en la pasarela fallo;
   * - liquidaciones: por pagar;
   * - anticipos: solicitudes de deposito anticipado pendientes de aprobacion (2026-12-12).
   */
  contar(modulos: ModuloPendiente[], opciones: { horasAtraso: number; ahora: Date }): Promise<ResumenPendientes>;
}
