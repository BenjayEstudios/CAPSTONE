import '../../../core/network/parseo.dart';
import '../domain/lista_ia.dart';
import '../domain/oferta_proveedor.dart';
import '../domain/ofertas_repository.dart';
import 'ofertas_datasource.dart';

class OfertasRepositoryImpl implements OfertasRepository {
  const OfertasRepositoryImpl(this._datasource);

  final OfertasDatasource _datasource;

  @override
  Future<PaginaOfertas> listar({EstadoOferta? estado, String? texto, int pagina = 1, int tamano = 100}) async {
    final q = texto?.trim();
    final json = await _datasource.listar({
      if (estado != null) 'estado': estado.codigo,
      if (q != null && q.isNotEmpty) 'q': q,
      'pagina': pagina,
      'tamano': tamano,
    });
    return parsear(() => PaginaOfertas(
          items: [for (final o in json['items'] as List) ofertaDesdeJson(Map<String, dynamic>.from(o as Map))],
          total: json['total'] as int,
        ));
  }

  @override
  Future<ResultadoCambioOferta> actualizar(int id, CambiosOferta cambios) async {
    final json = await _datasource.actualizar(id, cambios.toJson());
    return parsear(() {
      final revision = json['revisionPrecio'] as Map?;
      return ResultadoCambioOferta(
        oferta: ofertaDesdeJson(Map<String, dynamic>.from(json['oferta'] as Map)),
        revisionPrecio: revision == null
            ? null
            : RevisionPrecio(
                casoId: revision['casoId'] as int,
                precioMaximoPorCaja: (revision['precioMaximoPorCaja'] as num?)?.toInt(),
              ),
      );
    });
  }

  @override
  Future<ResultadoImportacionIA> leerListaConIA(EntradaListaIA entrada) async {
    final json = await _datasource.leerListaIA(entrada);
    return parsear(() => resultadoIADesdeJson(json));
  }

  @override
  Future<ResultadoImportacionIA> aplicarListaConIA(List<FilaConfirmadaIA> filas) async {
    final json = await _datasource.aplicarListaIA([for (final f in filas) f.toJson()]);
    return parsear(() => resultadoIADesdeJson(json));
  }
}

// OfertaProveedorDto (packages/domain/src/dtos/oferta.dto.ts). Los montos
// llegan como enteros; topeSobreReferenciaPct y precioReferencia pueden venir
// como número decimal desde MySQL, por eso num -> int.
OfertaProveedor ofertaDesdeJson(Map<String, dynamic> j) {
  final p = Map<String, dynamic>.from(j['producto'] as Map);
  return OfertaProveedor(
    id: j['id'] as int,
    productoId: j['productoId'] as int,
    nombreProducto: p['nombre'] as String,
    sku: p['sku'] as String,
    formato: p['formato'] as String?,
    imagenUrl: p['imagenUrl'] as String?,
    estado: EstadoOferta.desdeCodigo(j['estado'] as String),
    precioCaja: j['precioUnitario'] as int,
    unidadesPorCaja: j['unidadesPorCaja'] as int?,
    cajasDisponibles: j['cajasDisponibles'] as int?,
    cajasIniciales: j['cajasIniciales'] as int?,
    minimoCompra: j['minimoCompra'] as int?,
    plazoHoras: j['plazoHoras'] as int?,
    precioReferencia: (p['precioReferencia'] as num?)?.toInt(),
    topeSobreReferenciaPct: (p['topeSobreReferenciaPct'] as num?)?.toInt(),
    actualizadaEn: DateTime.parse(j['actualizadaEn'] as String),
  );
}

// ResultadoImportacionIADto (packages/domain/src/dtos/importar-ofertas-ia.dto.ts).
// Los montos de la IA pueden llegar como número decimal: num -> int.
ResultadoImportacionIA resultadoIADesdeJson(Map<String, dynamic> j) {
  final r = Map<String, dynamic>.from(j['resumen'] as Map);
  return ResultadoImportacionIA(
    simulacion: j['simulacion'] as bool,
    totalFilas: j['totalFilas'] as int,
    resumen: ResumenImportacionIA(
      creadas: r['creadas'] as int,
      actualizadas: r['actualizadas'] as int,
      sinCambios: r['sinCambios'] as int,
      errores: r['errores'] as int,
      noEncontradas: r['noEncontradas'] as int? ?? 0,
    ),
    filas: [for (final f in j['filas'] as List) _filaIA(Map<String, dynamic>.from(f as Map))],
    modelo: j['modelo'] as String?,
  );
}

FilaImportacionIA _filaIA(Map<String, dynamic> j) {
  final p = j['productoAsociado'] as Map?;
  final error = j['error'] as Map?;
  final confianza = j['confianza'] as String?;
  return FilaImportacionIA(
    fila: j['fila'] as int,
    accion: AccionFilaIA.desdeCodigo(j['accion'] as String),
    extraida: filaExtraidaDesdeJson(Map<String, dynamic>.from(j['extraida'] as Map)),
    productoAsociado: p == null
        ? null
        : ProductoAsociadoIA(
            id: p['id'] as int,
            sku: p['sku'] as String,
            nombre: p['nombre'] as String,
            marca: p['marca'] as String?,
            formato: p['formato'] as String?,
          ),
    confianza: confianza == null ? null : NivelConfianza.desdeCodigo(confianza),
    cambios: [for (final c in (j['cambios'] as List?) ?? const []) c as String],
    aviso: j['aviso'] as String?,
    revisionPrecio: j['revisionPrecio'] as bool? ?? false,
    error: error?['mensaje'] as String?,
  );
}

FilaListaExtraida filaExtraidaDesdeJson(Map<String, dynamic> j) => FilaListaExtraida(
      nombre: j['nombre'] as String,
      marca: j['marca'] as String?,
      formato: j['formato'] as String?,
      precioCaja: (j['precioCaja'] as num).round(),
      unidadesPorCaja: (j['unidadesPorCaja'] as num?)?.round(),
      cajasDisponibles: (j['cajasDisponibles'] as num?)?.round(),
      sku: j['sku'] as String?,
      ean: j['ean'] as String?,
      confianza: NivelConfianza.desdeCodigo(j['confianza'] as String),
      nota: j['nota'] as String?,
    );
