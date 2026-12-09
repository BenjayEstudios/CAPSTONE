// Avisos operativos del distribuidor (KAN-137).

// falta: el documento exigido nunca se subió.
enum EstadoDocumento { alDia, porVencer, vencido, falta }

// Revisión del admin sobre el último documento subido.
enum RevisionDocumento { pendiente, aprobado, rechazado }

class DocumentoProveedor {
  const DocumentoProveedor({
    required this.tipo,
    required this.venceEn,
    required this.estado,
    required this.diasParaVencer,
    this.revision,
  });

  // carpeta_tributaria | resolucion_sanitaria | vigencia
  final String tipo;
  final DateTime? venceEn;
  final EstadoDocumento estado;
  final int? diasParaVencer;
  // null si falta.
  final RevisionDocumento? revision;

  String get nombre => switch (tipo) {
        'carpeta_tributaria' => 'Carpeta tributaria',
        'resolucion_sanitaria' => 'Resolución sanitaria',
        'vigencia' => 'Certificado de vigencia',
        _ => tipo,
      };

  // Para concordar "vencida"/"vencido" y "la"/"el".
  bool get femenino => tipo != 'vigencia';
}

class StockBajo {
  const StockBajo(
      {required this.ofertaId, required this.producto, required this.cajasDisponibles, this.cajasIniciales});

  final int ofertaId;
  final String producto;
  final int cajasDisponibles;
  final int? cajasIniciales;
}

class PorCobrar {
  const PorCobrar({
    required this.entregadoSinLiquidar,
    required this.liquidacionesPendientes,
    required this.total,
    required this.proximaLiquidacion,
  });

  // Neto de lo entregado que todavía no entra en un corte semanal.
  final int entregadoSinLiquidar;
  // Neto de cortes ya generados que aún no se pagan.
  final int liquidacionesPendientes;
  final int total;
  final DateTime proximaLiquidacion;
}

class AlertasProveedor {
  const AlertasProveedor({
    required this.documentos,
    required this.stockBajo,
    required this.porCobrar,
    required this.enviosPorDespachar,
    this.parcial = false,
  });

  final List<DocumentoProveedor> documentos;
  final List<StockBajo> stockBajo;
  final PorCobrar porCobrar;
  final int enviosPorDespachar;
  // Armado sin GET /alertas/proveedor (liquidaciones y órdenes): no trae
  // documentos, stock ni lo entregado sin liquidar.
  final bool parcial;
}

enum Severidad { critica, advertencia, informativa }

// Un aviso para la lista "Requiere atención".
class Alerta {
  const Alerta({required this.severidad, required this.titulo, required this.detalle, this.irAOrdenes = false});

  final Severidad severidad;
  final String titulo;
  final String detalle;
  final bool irAOrdenes;
}

abstract interface class AlertasRepository {
  // GET /alertas/proveedor (pendiente en el backend)
  Future<AlertasProveedor> obtener();
}
