import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/config/app_config.dart';
import '../../../core/fake/fake_providers.dart';
import '../../../core/network/api_client.dart';
import '../../alertas/presentation/alertas_providers.dart';
import '../data/ofertas_datasource.dart';
import '../data/ofertas_fake_datasource.dart';
import '../data/ofertas_remote_datasource.dart';
import '../data/ofertas_repository_impl.dart';
import '../domain/oferta_proveedor.dart';
import '../domain/ofertas_repository.dart';

// Composition root de la feature (KAN-229): GET /ofertas y PATCH
// /ofertas/:id existen en el backend (KAN-146); con USE_FAKES=true se usa
// FakeBackend, con las mismas reglas.
final ofertasDatasourceProvider = Provider<OfertasDatasource>((ref) {
  if (ref.watch(appConfigProvider).usarFakes) {
    return OfertasFakeDatasource(ref.watch(fakeBackendProvider), ref.watch(usuarioFakeProvider),
        latencia: ref.watch(latenciaFakeProvider));
  }
  return OfertasRemoteDatasource(ref.watch(apiClientProvider));
});

final ofertasRepositoryProvider = Provider<OfertasRepository>((ref) {
  return OfertasRepositoryImpl(ref.watch(ofertasDatasourceProvider));
});

// Mis ofertas: se piden todas de una vez (hasta 100, el máximo de la API) y
// el filtro por estado y la búsqueda se aplican en la app, así los contadores
// de cada estado salen de la misma lista y buscar no espera a la red.
class MisOfertasController extends AutoDisposeAsyncNotifier<PaginaOfertas> {
  @override
  Future<PaginaOfertas> build() => ref.watch(ofertasRepositoryProvider).listar();

  // PATCH y reemplazo de la oferta en la lista con lo que respondió el
  // backend (sin volver a pedir todo). Los errores (Failure) suben a quien
  // llama, que los muestra. Las alertas dependen del estado, el precio y el
  // cupo de las ofertas (stock bajo, precio sobre la competencia).
  Future<ResultadoCambioOferta> actualizar(int ofertaId, CambiosOferta cambios) async {
    final r = await ref.read(ofertasRepositoryProvider).actualizar(ofertaId, cambios);
    final actual = state.valueOrNull;
    if (actual != null) {
      state = AsyncData(PaginaOfertas(
        items: [for (final o in actual.items) o.id == ofertaId ? r.oferta : o],
        total: actual.total,
      ));
    }
    ref.invalidate(alertasProveedorProvider);
    return r;
  }
}

final misOfertasProvider =
    AsyncNotifierProvider.autoDispose<MisOfertasController, PaginaOfertas>(MisOfertasController.new);

// Filtro de la pantalla: estado (null = todas) y texto (nombre o SKU, sin
// distinguir mayúsculas ni tildes, como el LIKE del backend).
typedef FiltroOfertas = ({EstadoOferta? estado, String texto});

final filtroOfertasProvider = StateProvider.autoDispose<FiltroOfertas>((ref) => (estado: null, texto: ''));

List<OfertaProveedor> filtrarOfertas(List<OfertaProveedor> ofertas, FiltroOfertas f) {
  final texto = normalizarBusqueda(f.texto);
  return [
    for (final o in ofertas)
      if ((f.estado == null || o.estado == f.estado) &&
          (texto.isEmpty ||
              normalizarBusqueda(o.nombreProducto).contains(texto) ||
              normalizarBusqueda(o.sku).contains(texto)))
        o,
  ];
}

String normalizarBusqueda(String s) {
  const conTilde = 'áéíóúüñ';
  const sinTilde = 'aeiouun';
  final buffer = StringBuffer();
  for (final ch in s.trim().toLowerCase().split('')) {
    final i = conTilde.indexOf(ch);
    buffer.write(i >= 0 ? sinTilde[i] : ch);
  }
  return buffer.toString();
}
