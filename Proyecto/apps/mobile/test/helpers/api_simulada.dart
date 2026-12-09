import 'dart:convert';
import 'dart:typed_data';

import 'package:cotizapp_mobile/core/network/api_client.dart';
import 'package:dio/dio.dart';

// Backend de mentira por ruta ("GET /ordenes" -> (status, body)), para probar
// datasources remotos sin levantar el backend. Lo que no está registrado
// responde 404 como Fastify (sin el sobre {error: {...}}).
class ApiSimulada implements HttpClientAdapter {
  ApiSimulada(this.rutas);

  final Map<String, (int, Object?)> rutas;
  final pedidos = <RequestOptions>[];

  @override
  Future<ResponseBody> fetch(
      RequestOptions options, Stream<Uint8List>? requestStream, Future<void>? cancelFuture) async {
    pedidos.add(options);
    final (status, body) = rutas['${options.method} ${options.path}'] ??
        (
          404,
          {'message': 'Route ${options.method}:${options.path} not found', 'error': 'Not Found', 'statusCode': 404}
        );
    return ResponseBody.fromString(body == null ? '' : jsonEncode(body), status, headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    });
  }

  @override
  void close({bool force = false}) {}

  ApiClient cliente({String? token = 't', void Function()? alExpirar}) {
    final dio = Dio(BaseOptions(baseUrl: 'http://api.test'))..httpClientAdapter = this;
    return ApiClient(baseUrl: 'http://api.test', dio: dio, leerToken: () => token, alExpirarSesion: alExpirar);
  }
}
