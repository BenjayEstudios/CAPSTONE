import '../../../core/fake/fake_backend.dart';
import '../../../core/fake/fake_ofertas.dart';
import '../../../core/fake/fake_providers.dart';
import 'ofertas_datasource.dart';

// Delega en FakeBackend (core/fake/fake_ofertas.dart): mismas reglas que la
// API, y lo que se pausa acá deja de verse en el catálogo del comprador.
class OfertasFakeDatasource implements OfertasDatasource {
  const OfertasFakeDatasource(this._backend, this._usuario, {this.latencia = Duration.zero});

  final FakeBackend _backend;
  final int Function() _usuario;
  final Duration latencia;

  @override
  Future<Map<String, dynamic>> listar(Map<String, dynamic> query) =>
      llamadaFake(latencia, () => _backend.listarMisOfertas(_usuario(), query));

  @override
  Future<Map<String, dynamic>> actualizar(int id, Map<String, dynamic> body) =>
      llamadaFake(latencia, () => _backend.actualizarOferta(_usuario(), id, body));
}
