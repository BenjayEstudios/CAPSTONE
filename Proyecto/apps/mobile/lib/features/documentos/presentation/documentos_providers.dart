import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/config/app_config.dart';
import '../../../core/fake/fake_providers.dart';
import '../../../core/network/api_client.dart';
import '../data/documentos_data.dart';
import '../domain/documentos.dart';

// Composition root: GET /proveedor/documentos con la API; con fakes,
// FakeBackend (fake_proveedor_extra.dart).
final documentosRepositoryProvider = Provider<DocumentosRepository>((ref) {
  final DocumentosDatasource ds = ref.watch(appConfigProvider).usarFakes
      ? DocumentosFakeDatasource(ref.watch(fakeBackendProvider), ref.watch(usuarioFakeProvider),
          latencia: ref.watch(latenciaFakeProvider))
      : DocumentosRemoteDatasource(ref.watch(apiClientProvider));
  return DocumentosRepositoryImpl(ds);
});

final documentosEmpresaProvider = FutureProvider.autoDispose<DocumentosEmpresa>((ref) {
  return ref.watch(documentosRepositoryProvider).listar();
});
