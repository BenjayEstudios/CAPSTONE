import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/config/app_config.dart';
import '../../../core/fake/fake_providers.dart';
import '../../../core/network/api_client.dart';
import '../data/liquidaciones_data.dart';
import '../domain/liquidaciones.dart';

// Composition root: GET /liquidaciones/mias y GET/POST
// /liquidaciones/anticipada con la API; con fakes, FakeBackend
// (fake_proveedor_extra.dart).
final liquidacionesRepositoryProvider = Provider<LiquidacionesRepository>((ref) {
  final LiquidacionesDatasource ds = ref.watch(appConfigProvider).usarFakes
      ? LiquidacionesFakeDatasource(ref.watch(fakeBackendProvider), ref.watch(usuarioFakeProvider),
          latencia: ref.watch(latenciaFakeProvider))
      : LiquidacionesRemoteDatasource(ref.watch(apiClientProvider));
  return LiquidacionesRepositoryImpl(ds);
});

final misLiquidacionesProvider = FutureProvider.autoDispose<List<Liquidacion>>((ref) {
  return ref.watch(liquidacionesRepositoryProvider).listar();
});

final vistaAnticipoProvider = FutureProvider.autoDispose<VistaAnticipo>((ref) {
  return ref.watch(liquidacionesRepositoryProvider).vistaAnticipo();
});
