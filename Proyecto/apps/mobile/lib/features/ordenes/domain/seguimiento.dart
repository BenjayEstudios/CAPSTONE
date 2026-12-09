// Seguimiento de un envío en el courier (KAN-215): GET
// /ordenes/envios/:id/seguimiento. Hoy el courier es el simulado del
// backend; con Envíame (Blue Express) la forma es la misma.

enum EstadoCourier {
  creado('creado', 'Envío creado'),
  retirado('retirado', 'Retirado en bodega'),
  enTransito('en_transito', 'En tránsito'),
  enReparto('en_reparto', 'En reparto'),
  entregado('entregado', 'Entregado'),
  incidencia('incidencia', 'Con incidencia'),
  desconocido('desconocido', 'Sin información');

  const EstadoCourier(this.codigo, this.etiqueta);
  final String codigo;
  final String etiqueta;

  static EstadoCourier desdeCodigo(String? c) => values.where((e) => e.codigo == c).firstOrNull ?? desconocido;
}

class SeguimientoEnvio {
  const SeguimientoEnvio({
    required this.envioId,
    required this.courier,
    required this.codigoSeguimiento,
    required this.estado,
    this.detalle,
    this.etiquetaUrl,
    this.actualizadoEn,
  });

  final int envioId;
  final String courier;
  final String codigoSeguimiento;
  final EstadoCourier estado;
  final String? detalle;
  final String? etiquetaUrl;
  final DateTime? actualizadoEn;
}
