import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/config/app_config.dart';
import '../../../core/fake/fake_providers.dart';
import '../../../core/network/api_client.dart';
import '../data/seguimiento_datasource.dart';
import '../data/seguimiento_repository_impl.dart';
import '../domain/seguimiento.dart';
import '../domain/seguimiento_repository.dart';

// Seguimiento del courier por envío (KAN-215). Con USE_FAKES=true lo
// responde FakeBackend (fake_courier.dart).
final seguimientoDatasourceProvider = Provider<SeguimientoDatasource>((ref) {
  if (ref.watch(appConfigProvider).usarFakes) {
    return SeguimientoFakeDatasource(ref.watch(fakeBackendProvider), ref.watch(usuarioFakeProvider),
        latencia: ref.watch(latenciaFakeProvider));
  }
  return SeguimientoRemoteDatasource(ref.watch(apiClientProvider));
});

final seguimientoRepositoryProvider = Provider<SeguimientoRepository>((ref) {
  return SeguimientoRepositoryImpl(ref.watch(seguimientoDatasourceProvider));
});

// null = el envío no se despachó por courier.
final seguimientoEnvioProvider = FutureProvider.autoDispose.family<SeguimientoEnvio?, int>((ref, envioId) {
  return ref.watch(seguimientoRepositoryProvider).obtener(envioId);
});
