import '../../../core/network/api_client.dart';
import 'ofertas_datasource.dart';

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
}
