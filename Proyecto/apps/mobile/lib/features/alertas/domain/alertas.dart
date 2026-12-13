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

  // inicio_actividades | resolucion_sanitaria | vigencia
  final String tipo;
  final DateTime? venceEn;
  final EstadoDocumento estado;
  final int? diasParaVencer;
  // null si falta.
  final RevisionDocumento? revision;

  // inicio_actividades reemplaza a carpeta_tributaria desde el 2026-12-12;
  // la carpeta queda por si un backend anterior todavía la manda.
  String get nombre => switch (tipo) {
        'inicio_actividades' => 'Inicio de actividades',
        'carpeta_tributaria' => 'Carpeta tributaria',
        'resolucion_sanitaria' => 'Resolución sanitaria',
        'vigencia' => 'Certificado de vigencia',
        _ => tipo,
      };

  // Para concordar "vencida"/"vencido" y "la"/"el".
  bool get femenino => tipo == 'resolucion_sanitaria' || tipo == 'carpeta_tributaria';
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

// Una oferta publicada cuyo precio por unidad supera al más barato del mismo
// producto por más del umbral (KAN-213). Se avisa; la oferta se sigue
// mostrando en el comparador. No dice qué distribuidor es el más barato.
class PrecioSobreCompetencia {
  const PrecioSobreCompetencia({
    required this.ofertaId,
    required this.productoId,
    required this.producto,
    required this.formato,
    required this.unidadesPorCaja,
    required this.miPrecio,
    required this.miPrecioPorUnidad,
    required this.precioMasBajoPorUnidad,
    required this.diferenciaPorUnidad,
    required this.diferenciaPct,
    required this.umbral,
    required this.posicion,
    required this.total,
  });

  final int ofertaId;
  final int productoId;
  final String producto;
  final String? formato;
  final int unidadesPorCaja;
  // Precio de mi caja.
  final int miPrecio;
  final int miPrecioPorUnidad;
  final int precioMasBajoPorUnidad;
  final int diferenciaPorUnidad;
  // Con un decimal: 7.1 = 7,1 %.
  final double diferenciaPct;
  // Por unidad: el mayor entre $1.000 y el 5 % del más barato.
  final int umbral;
  final int posicion;
  final int total;
}

class AlertasProveedor {
  const AlertasProveedor({
    required this.documentos,
    required this.stockBajo,
    required this.porCobrar,
    required this.enviosPorDespachar,
    this.preciosSobreCompetencia = const [],
    this.parcial = false,
  });

  final List<DocumentoProveedor> documentos;
  final List<StockBajo> stockBajo;
  // KAN-213 (aditivo): vacío si el backend no lo manda.
  final List<PrecioSobreCompetencia> preciosSobreCompetencia;
  final PorCobrar porCobrar;
  final int enviosPorDespachar;
  // Armado sin GET /alertas/proveedor (liquidaciones y órdenes): no trae
  // documentos, stock ni lo entregado sin liquidar.
  final bool parcial;
}

enum Severidad { critica, advertencia, informativa }

// Un aviso para la lista "Requiere atención".
class Alerta {
  const Alerta({
    required this.severidad,
    required this.titulo,
    required this.detalle,
    this.irAOrdenes = false,
    this.irADocumentos = false,
  });

  final Severidad severidad;
  final String titulo;
  final String detalle;
  final bool irAOrdenes;
  // Documento que falta, rechazado, vencido o por vencer: abre Documentos.
  final bool irADocumentos;
}

abstract interface class AlertasRepository {
  // GET /alertas/proveedor (pendiente en el backend)
  Future<AlertasProveedor> obtener();
}
