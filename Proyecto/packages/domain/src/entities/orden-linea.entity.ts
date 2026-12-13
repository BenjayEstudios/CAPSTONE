/** Motivos con que el proveedor anula una linea de su parte del pedido (2026-12-12). */
export const MOTIVOS_ANULACION = ["sin_stock", "producto_danado", "error_precio", "otro"] as const;
export type MotivoAnulacion = (typeof MOTIVOS_ANULACION)[number];

/** Texto para el comprador y el panel ("Sin stock", "Producto dañado"...). */
export const TEXTO_MOTIVO_ANULACION: Record<MotivoAnulacion, string> = {
  sin_stock: "Sin stock",
  producto_danado: "Producto dañado",
  error_precio: "Error de precio",
  otro: "Otro motivo"
};

// Ver DataBase/dbDiagram.sql -> Table orden_linea (valores congelados al comprar).
// La linea anulada se conserva (cantidad y total originales) con la fecha, el
// motivo y el detalle; el subtotal del envio deja de contarla.
export interface OrdenLinea {
  id: number;
  ordenEnvioId: number;
  ofertaId: number;
  productoId: number;
  nombreProducto: string;
  formato: string | null;
  precioUnitario: number;
  cantidad: number;
  totalLinea: number;
  /** null o ausente = vigente. */
  anuladaEn?: Date | null;
  motivoAnulacion?: MotivoAnulacion | null;
  detalleAnulacion?: string | null;
}
