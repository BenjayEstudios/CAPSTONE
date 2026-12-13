import '../../../core/fake/fake_backend.dart';
import '../../../core/fake/fake_lista_ia.dart';
import '../../../core/fake/fake_ofertas.dart';
import '../../../core/fake/fake_providers.dart';
import '../domain/lista_ia.dart';
import 'ofertas_datasource.dart';

// Delega en FakeBackend (core/fake/fake_ofertas.dart): mismas reglas que la
// API, y lo que se pausa acá deja de verse en el catálogo del comprador. La
// lista con IA (core/fake/fake_lista_ia.dart) imita IA_EXTRACTOR=falso: la
// foto o el PDF "leen" siempre la lista de ejemplo y el texto se lee sin IA.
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

  // La IA real tarda de 10 a 20 s; el fake, unas veces la latencia normal,
  // para que en la demo sin red se vea la carga.
  @override
  Future<Map<String, dynamic>> leerListaIA(EntradaListaIA entrada) => llamadaFake(latencia * 5, () {
        final usuario = _usuario();
        return switch (entrada) {
          TextoListaIA(:final texto) => _backend.importarListaIA(usuario, texto: texto, simular: true),
          ArchivoListaIA a => _backend.importarListaIA(usuario, archivo: a.bytes, nombreArchivo: a.nombre, simular: true),
        };
      });

  @override
  Future<Map<String, dynamic>> aplicarListaIA(List<Map<String, dynamic>> filas) =>
      llamadaFake(latencia, () => _backend.importarListaIA(_usuario(), filas: filas, simular: false));
}
