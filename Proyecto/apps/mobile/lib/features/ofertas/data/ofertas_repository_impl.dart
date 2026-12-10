import '../../../core/network/parseo.dart';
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
