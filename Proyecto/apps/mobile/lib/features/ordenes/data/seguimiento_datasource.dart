import '../../../core/fake/fake_backend.dart';
import '../../../core/fake/fake_courier.dart';
import '../../../core/fake/fake_providers.dart';
import '../../../core/network/api_client.dart';

// GET /ordenes/envios/:id/seguimiento (KAN-215).
abstract interface class SeguimientoDatasource {
  Future<Map<String, dynamic>> obtener(int envioId);
}

class SeguimientoRemoteDatasource implements SeguimientoDatasource {
  const SeguimientoRemoteDatasource(this._api);

  final ApiClient _api;

  @override
  Future<Map<String, dynamic>> obtener(int envioId) async =>
      Map<String, dynamic>.from(await _api.get('/ordenes/envios/$envioId/seguimiento') as Map);
}

class SeguimientoFakeDatasource implements SeguimientoDatasource {
  const SeguimientoFakeDatasource(this._backend, this._usuario, {this.latencia = Duration.zero});

  final FakeBackend _backend;
  final int Function() _usuario;
  final Duration latencia;

  @override
  Future<Map<String, dynamic>> obtener(int envioId) =>
      llamadaFake(latencia, () => _backend.seguimientoEnvio(_usuario(), envioId));
}
