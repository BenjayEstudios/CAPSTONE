import '../../../core/network/api_client.dart';
import 'auth_datasource.dart';

class AuthRemoteDatasource implements AuthDatasource {
  const AuthRemoteDatasource(this._api);

  final ApiClient _api;

  @override
  Future<Map<String, dynamic>> login({required String email, required String clave}) async {
    final data = await _api.post('/auth/login', body: {'email': email, 'clave': clave});
    return Map<String, dynamic>.from(data as Map);
  }

  // El token va explícito: al restaurar, la sesión todavía no está en
  // sesionProvider y el ApiClient no lo tendría.
  @override
  Future<Map<String, dynamic>?> yo(String token) async {
    final data = await _api.get('/auth/me', token: token);
    return Map<String, dynamic>.from(data as Map);
  }
}
