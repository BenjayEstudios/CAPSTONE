// Documentos de la empresa del distribuidor (GET /proveedor/documentos,
// contrato "documentos y liquidaciones" del 2026-12-12). Desde esa fecha el
// tipo "carpeta_tributaria" no existe: lo reemplaza "inicio_actividades".
// Los nombres y textos de ayuda vienen de la API; la app no los copia.

// Vigencia del documento (no su revisión).
enum VigenciaDocumento {
  falta,
  alDia,
  porVencer,
  vencido;

  static VigenciaDocumento desdeCodigo(String? c) => switch (c) {
        'al_dia' => alDia,
        'por_vencer' => porVencer,
        'vencido' => vencido,
        _ => falta,
      };
}

// Revisión del equipo Cotizapp sobre el último documento subido.
enum RevisionEmpresa {
  sinSubir('Sin subir'),
  pendiente('En revisión'),
  aprobado('Aprobado'),
  rechazado('Rechazado');

  const RevisionEmpresa(this.etiqueta);
  final String etiqueta;

  static RevisionEmpresa desdeCodigo(String? c) => switch (c) {
        'pendiente' => pendiente,
        'aprobado' => aprobado,
        'rechazado' => rechazado,
        _ => sinSubir,
      };
}

class DocumentoEmpresa {
  const DocumentoEmpresa({
    required this.tipo,
    required this.nombre,
    required this.requiereVencimiento,
    required this.vigencia,
    required this.revision,
    this.descripcion,
    this.dondeObtener,
    this.venceEn,
    this.diasParaVencer,
    this.motivoRechazo,
    this.revisadoEn,
  });

  // inicio_actividades | resolucion_sanitaria | vigencia
  final String tipo;
  final String nombre;
  final String? descripcion;
  final String? dondeObtener;
  final bool requiereVencimiento;
  final VigenciaDocumento vigencia;
  final RevisionEmpresa revision;
  final DateTime? venceEn;
  final int? diasParaVencer;
  final String? motivoRechazo;
  final DateTime? revisadoEn;
}

class ResumenDocumentos {
  const ResumenDocumentos({
    required this.aprobados,
    required this.pendientes,
    required this.rechazados,
    required this.sinSubir,
    required this.completo,
  });

  final int aprobados;
  final int pendientes;
  final int rechazados;
  final int sinSubir;
  // Los tres aprobados: el equipo ya puede aprobar la empresa.
  final bool completo;

  static ResumenDocumentos de(List<DocumentoEmpresa> docs) {
    int contar(RevisionEmpresa r) => docs.where((d) => d.revision == r).length;
    return ResumenDocumentos(
      aprobados: contar(RevisionEmpresa.aprobado),
      pendientes: contar(RevisionEmpresa.pendiente),
      rechazados: contar(RevisionEmpresa.rechazado),
      sinSubir: contar(RevisionEmpresa.sinSubir),
      completo: docs.isNotEmpty && docs.every((d) => d.revision == RevisionEmpresa.aprobado),
    );
  }
}

class DocumentosEmpresa {
  const DocumentosEmpresa({required this.items, required this.resumen});

  final List<DocumentoEmpresa> items;
  final ResumenDocumentos resumen;
}

abstract interface class DocumentosRepository {
  Future<DocumentosEmpresa> listar();
}
