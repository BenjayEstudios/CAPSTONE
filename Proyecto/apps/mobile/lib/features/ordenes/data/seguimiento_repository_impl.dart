import '../../../core/error/failure.dart';
import '../../../core/network/parseo.dart';
import '../domain/seguimiento.dart';
import '../domain/seguimiento_repository.dart';
import 'seguimiento_datasource.dart';

class SeguimientoRepositoryImpl implements SeguimientoRepository {
  const SeguimientoRepositoryImpl(this._datasource);

  final SeguimientoDatasource _datasource;

  @override
  Future<SeguimientoEnvio?> obtener(int envioId) async {
    final Map<String, dynamic> j;
    try {
      j = await _datasource.obtener(envioId);
    } on NotFoundFailure catch (f) {
      if (f.code == 'SIN_ENVIO_COURIER') return null;
      rethrow;
    }
    return parsear(() => seguimientoDesdeJson(j));
  }
}

SeguimientoEnvio seguimientoDesdeJson(Map<String, dynamic> j) {
  final fecha = j['actualizadoEn'] as String?;
  return SeguimientoEnvio(
    envioId: j['envioId'] as int,
    courier: j['courier'] as String,
    codigoSeguimiento: j['codigoSeguimiento'] as String,
    estado: EstadoCourier.desdeCodigo(j['estado'] as String?),
    detalle: j['detalle'] as String?,
    etiquetaUrl: j['etiquetaUrl'] as String?,
    actualizadoEn: fecha == null ? null : DateTime.tryParse(fecha),
  );
}
