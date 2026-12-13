import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/config/app_config.dart';
import '../../../core/fake/fake_providers.dart';
import '../../../core/network/api_client.dart';
import '../data/cuenta_datasource.dart';
import '../data/cuenta_repository_impl.dart';
import '../domain/cuenta_repository.dart';
import '../domain/perfil_cuenta.dart';

// Composition root de la feature: POST /auth/recuperar, GET/PATCH
// /cuenta/perfil y POST /cuenta/contrasena con la API; con USE_FAKES=true,
// FakeBackend con las mismas reglas.
final cuentaDatasourceProvider = Provider<CuentaDatasource>((ref) {
  if (ref.watch(appConfigProvider).usarFakes) {
    return CuentaFakeDatasource(ref.watch(fakeBackendProvider), ref.watch(usuarioFakeProvider),
        latencia: ref.watch(latenciaFakeProvider));
  }
  return CuentaRemoteDatasource(ref.watch(apiClientProvider));
});

final cuentaRepositoryProvider = Provider<CuentaRepository>((ref) {
  return CuentaRepositoryImpl(ref.watch(cuentaDatasourceProvider));
});

final perfilCuentaProvider = FutureProvider.autoDispose<PerfilCuenta>((ref) {
  return ref.watch(cuentaRepositoryProvider).obtenerPerfil();
});
