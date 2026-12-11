import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../core/config/app_config.dart';
import '../../../core/fake/fake_backend.dart';
import '../../../core/fake/fake_providers.dart';
import '../../../core/network/api_client.dart';
import '../data/checkout_datasource.dart';
import '../data/checkout_fake_datasource.dart';
import '../data/checkout_remote_datasource.dart';
import '../data/checkout_repository_impl.dart';
import '../domain/checkout.dart';
import '../domain/checkout_repository.dart';

// POST /carro/confirmar existe; opciones de entrega, comunas e inicio de
// pago no (API_CONTRACT.md). Con USE_FAKES=true todo va a FakeBackend.
final checkoutDatasourceProvider = Provider<CheckoutDatasource>((ref) {
  if (ref.watch(appConfigProvider).usarFakes) {
    return CheckoutFakeDatasource(ref.watch(fakeBackendProvider), ref.watch(usuarioFakeProvider),
        latencia: ref.watch(latenciaFakeProvider));
  }
  return CheckoutRemoteDatasource(ref.watch(apiClientProvider));
});

final checkoutRepositoryProvider = Provider<CheckoutRepository>((ref) {
  return CheckoutRepositoryImpl(ref.watch(checkoutDatasourceProvider));
});

final opcionesEntregaProvider = FutureProvider.autoDispose<OpcionesEntrega>((ref) {
  return ref.watch(checkoutRepositoryProvider).opcionesEntrega();
});

// Pasarelas habilitadas (GET /pagos/metodos, KAN-233). Si la lectura falla
// (backend anterior, sin red), el checkout no muestra el selector y el pago
// sigue como antes, con la pasarela por defecto del backend.
final metodosPagoProvider = FutureProvider.autoDispose<MetodosPago>((ref) {
  return ref.watch(checkoutRepositoryProvider).metodosPago();
});

// Abre la pasarela en el navegador externo; los tests lo reemplazan para ver
// qué URL se abrió.
final abrirEnNavegadorProvider = Provider<Future<bool> Function(Uri)>(
  (ref) => (url) => launchUrl(url, mode: LaunchMode.externalApplication),
);

final comunasProvider = FutureProvider<List<Comuna>>((ref) => ref.watch(checkoutRepositoryProvider).comunas());

// La pasarela simulada resuelve el pago directo en FakeBackend (lo que haría
// la pasarela real al volver). null contra la API real.
final pasarelaSimuladaProvider = Provider<FakeBackend?>((ref) {
  return ref.watch(appConfigProvider).usarFakes ? ref.watch(fakeBackendProvider) : null;
});
