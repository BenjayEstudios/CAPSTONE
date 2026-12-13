import '../../../core/fake/fake_backend.dart';
import '../../../core/fake/fake_cuenta.dart';
import '../../../core/fake/fake_providers.dart';
import '../../../core/network/api_client.dart';

// Datasources de cuenta y seguridad. Devuelven el JSON del contrato "Cuenta
// y seguridad" (2026-12-12); el repositorio lo convierte en entidades.
abstract interface class CuentaDatasource {
  Future<void> solicitarRecuperacion(Map<String, dynamic> body);
  Future<Map<String, dynamic>> perfil();
  Future<Map<String, dynamic>> actualizarPerfil(Map<String, dynamic> body);
  Future<void> cambiarClave(Map<String, dynamic> body);
}

class CuentaRemoteDatasource implements CuentaDatasource {
  const CuentaRemoteDatasource(this._api);

  final ApiClient _api;

  @override
  Future<void> solicitarRecuperacion(Map<String, dynamic> body) => _api.post('/auth/recuperar', body: body);

  @override
  Future<Map<String, dynamic>> perfil() async =>
      Map<String, dynamic>.from(await _api.get('/cuenta/perfil') as Map);

  @override
  Future<Map<String, dynamic>> actualizarPerfil(Map<String, dynamic> body) async =>
      Map<String, dynamic>.from(await _api.patch('/cuenta/perfil', body: body) as Map);

  @override
  Future<void> cambiarClave(Map<String, dynamic> body) => _api.post('/cuenta/contrasena', body: body);
}

// Delega en FakeBackend (core/fake/fake_cuenta.dart), con las mismas
// validaciones y errores que la API.
class CuentaFakeDatasource implements CuentaDatasource {
  const CuentaFakeDatasource(this._backend, this._usuario, {this.latencia = Duration.zero});

  final FakeBackend _backend;
  final int Function() _usuario;
  final Duration latencia;

  @override
  Future<void> solicitarRecuperacion(Map<String, dynamic> body) =>
      llamadaFake(latencia, () => _backend.solicitarRecuperacion(body));

  @override
  Future<Map<String, dynamic>> perfil() => llamadaFake(latencia, () => _backend.perfil(_usuario()));

  @override
  Future<Map<String, dynamic>> actualizarPerfil(Map<String, dynamic> body) =>
      llamadaFake(latencia, () => _backend.actualizarPerfil(_usuario(), body));

  @override
  Future<void> cambiarClave(Map<String, dynamic> body) =>
      llamadaFake(latencia, () => _backend.cambiarClave(_usuario(), body));
}
