import 'package:dio/dio.dart';
import '../../../core/network/api_client.dart';
import '../domain/lista_ia.dart';
import 'ofertas_datasource.dart';

// La lectura con IA puede tardar hasta un minuto: el backend corta a los 55 s
// (IA_TIMEOUT_MS) y Nginx a los 60 s. El resto de la app espera 15 s.
const tiempoMaximoListaIA = Duration(seconds: 75);

class OfertasRemoteDatasource implements OfertasDatasource {
  const OfertasRemoteDatasource(this._api);

  final ApiClient _api;

  Map<String, dynamic> _mapa(Object? data) => Map<String, dynamic>.from(data as Map);

  @override
  Future<Map<String, dynamic>> listar(Map<String, dynamic> query) async =>
      _mapa(await _api.get('/ofertas', query: query));

  @override
  Future<Map<String, dynamic>> actualizar(int id, Map<String, dynamic> body) async =>
      _mapa(await _api.patch('/ofertas/$id', body: body));

  @override
  Future<Map<String, dynamic>> leerListaIA(EntradaListaIA entrada) async {
    final Object body = switch (entrada) {
      TextoListaIA(:final texto) => {'texto': texto},
      // Mismo campo que la web: "archivo". El backend reconoce el tipo por
      // los primeros bytes, no por el nombre ni por el content-type.
      ArchivoListaIA a => FormData.fromMap({
          'archivo': MultipartFile.fromBytes(a.bytes, filename: a.nombre, contentType: DioMediaType.parse(a.tipo.mime)),
        }),
    };
    return _mapa(await _api.post('/ofertas/importar-ia',
        query: {'simular': 'true'}, body: body, tiempoMaximo: tiempoMaximoListaIA));
  }

  @override
  Future<Map<String, dynamic>> aplicarListaIA(List<Map<String, dynamic>> filas) async =>
      _mapa(await _api.post('/ofertas/importar-ia',
          query: {'simular': 'false'}, body: {'filas': filas}, tiempoMaximo: tiempoMaximoListaIA));
}
