// Órdenes de venta del distribuidor (contrato "órdenes del proveedor" del
// 2026-12-12): el resumen para el badge de la pestaña y el aviso de orden
// nueva, el detalle de su parte de un pedido (con anulaciones, historial y
// calificación) y la anulación de productos con motivo.

enum MotivoAnulacion {
  sinStock('sin_stock', 'Sin stock'),
  productoDanado('producto_danado', 'Producto dañado'),
  errorPrecio('error_precio', 'Error de precio'),
  otro('otro', 'Otro');

  const MotivoAnulacion(this.codigo, this.etiqueta);
  final String codigo;
  final String etiqueta;
}

class UltimaVenta {
  const UltimaVenta({required this.envioId, required this.ordenId, required this.folio, required this.cliente});

  final int envioId;
  final int ordenId;
  final String folio;
  final String cliente;
}

// GET /proveedor/ventas/resumen
class ResumenVentas {
  const ResumenVentas({required this.porDespachar, required this.enPreparacion, this.ultima});

  // El número del badge ("por preparar").
  final int porDespachar;
  final int enPreparacion;
  final UltimaVenta? ultima;
}

class AnulacionLinea {
  const AnulacionLinea({required this.motivo, this.detalle, this.en});

  final String motivo;
  final String? detalle;
  final DateTime? en;
}

class LineaVenta {
  const LineaVenta({
    required this.id,
    required this.nombreProducto,
    required this.precioUnitario,
    required this.cantidad,
    required this.totalLinea,
    this.formato,
    this.anulada,
  });

  final int id;
  final String nombreProducto;
  final String? formato;
  final int precioUnitario;
  final int cantidad;
  final int totalLinea;
  final AnulacionLinea? anulada;
}

class MontosVenta {
  const MontosVenta({
    required this.productos,
    required this.anulado,
    required this.despacho,
    required this.despachoDevuelto,
    required this.comision,
    required this.recibes,
  });

  // Subtotal vigente (sin lo anulado).
  final int productos;
  final int anulado;
  final int despacho;
  final int despachoDevuelto;
  final int comision;
  final int recibes;
}

class EventoVenta {
  const EventoVenta({required this.fecha, required this.tipo, required this.texto, this.usuario});

  final DateTime fecha;
  // creada | pagada | estado | anulacion | courier | correo | calificacion
  final String tipo;
  final String texto;
  final String? usuario;
}

class CalificacionVenta {
  const CalificacionVenta({required this.puntaje, this.comentario});

  final int puntaje;
  final String? comentario;
}

class ContactoCliente {
  const ContactoCliente({this.nombre, this.email, this.telefono});

  final String? nombre;
  final String? email;
  final String? telefono;
}

// GET /proveedor/ventas/:envioId
class VentaDetalle {
  const VentaDetalle({
    required this.envioId,
    required this.ordenId,
    required this.folio,
    required this.puedeAnular,
    required this.lineas,
    required this.montos,
    required this.historial,
    this.contacto,
    this.calificacion,
  });

  final int envioId;
  final int ordenId;
  final String folio;
  // Solo antes de despachar (por despachar o en preparación).
  final bool puedeAnular;
  final List<LineaVenta> lineas;
  final MontosVenta montos;
  final List<EventoVenta> historial;
  final ContactoCliente? contacto;
  final CalificacionVenta? calificacion;

  List<LineaVenta> get vigentes => [for (final l in lineas) if (l.anulada == null) l];
}

// Respuesta de POST /proveedor/ventas/:envioId/anular.
class ResultadoAnulacion {
  const ResultadoAnulacion({
    required this.monto,
    required this.envioCancelado,
    required this.reembolsoOk,
    required this.correoOk,
  });

  // Lo que se devuelve al comprador (más el despacho si se anuló todo).
  final int monto;
  final bool envioCancelado;
  // false: la anulación quedó, pero el reembolso lo completa el admin.
  final bool reembolsoOk;
  final bool correoOk;
}

abstract interface class VentasProveedorRepository {
  Future<ResumenVentas> resumen();
  Future<VentaDetalle> detalle(int envioId);
  Future<ResultadoAnulacion> anular(int envioId,
      {required List<int> lineas, required MotivoAnulacion motivo, String? detalle});
}
