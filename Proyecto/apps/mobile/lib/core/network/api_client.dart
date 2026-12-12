import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../config/app_config.dart';
import '../error/failure.dart';

// Cliente HTTP compartido hacia apps/backend. Agrega el header
// Authorization con el token de la sesión (si hay) y traduce los errores de
// Dio a Failure, así los datasources no conocen DioException. Un 401 a un
// request que llevaba token avisa por alExpirarSesion.
class ApiClient {
  ApiClient({required String baseUrl, String? Function()? leerToken, this.alExpirarSesion, Dio? dio})
      : dio = dio ??
            Dio(BaseOptions(
              baseUrl: baseUrl,
              connectTimeout: const Duration(seconds: 8),
              receiveTimeout: const Duration(seconds: 15),
              contentType: Headers.jsonContentType,
            )) {
    this.dio.interceptors.add(InterceptorsWrapper(
      onRequest: (options, handler) {
        final token = leerToken?.call();
        if (token != null && !options.headers.containsKey('Authorization')) {
          options.headers['Authorization'] = 'Bearer $token';
        }
        handler.next(options);
      },
    ));
  }

  final Dio dio;
  final void Function()? alExpirarSesion;

  // token: para un request con un token que todavía no está en la sesión
  // (validar la sesión guardada al abrir la app).
  Future<dynamic> get(String path, {Map<String, dynamic>? query, String? token}) => _enviar(() => dio.get<dynamic>(path,
      queryParameters: query, options: token == null ? null : Options(headers: {'Authorization': 'Bearer $token'})));

  // tiempoMaximo: para un request que tarda más que el resto (la lectura de
  // una lista con IA puede tomar hasta un minuto en el backend).
  Future<dynamic> post(String path, {Object? body, Map<String, dynamic>? query, Duration? tiempoMaximo}) =>
      _enviar(() => dio.post<dynamic>(path,
          data: body,
          queryParameters: query,
          options: tiempoMaximo == null ? null : Options(receiveTimeout: tiempoMaximo, sendTimeout: tiempoMaximo)));

  Future<dynamic> put(String path, {Object? body}) => _enviar(() => dio.put<dynamic>(path, data: body));

  Future<dynamic> patch(String path, {Object? body}) => _enviar(() => dio.patch<dynamic>(path, data: body));

  Future<dynamic> delete(String path) => _enviar(() => dio.delete<dynamic>(path));

  Future<dynamic> _enviar(Future<Response<dynamic>> Function() request) async {
    try {
      final response = await request();
      return response.data;
    } on DioException catch (e) {
      // Sin token (ej. login con clave mala) el 401 no significa sesión vencida.
      final conToken = e.requestOptions.headers.containsKey('Authorization');
      if (e.response?.statusCode == 401 && conToken) alExpirarSesion?.call();
      throw failureDesdeDio(e);
    }
  }
}

// El backend responde los errores como {"error": {"code", "message",
// "detalle"?}} (ver apps/backend/src/lib/error-handler.ts). detalle trae el
// contexto de los 409 de negocio (ej. las líneas con PRECIO_CAMBIO).
Failure failureDesdeDio(DioException e) {
  final response = e.response;
  if (response == null) {
    // El mensaje al usuario es genérico; en debug, la causa real va al log.
    if (kDebugMode) debugPrint('ApiClient ${e.requestOptions.uri}: ${e.type} ${e.error ?? e.message}');
    return NetworkFailure('No se pudo conectar con el servidor. Revisa tu conexión.',
        tiempoAgotado: e.type == DioExceptionType.receiveTimeout);
  }

  String? code;
  String? message;
  Object? detalle;
  final data = response.data;
  if (data is Map && data['error'] is Map) {
    code = data['error']['code'] as String?;
    message = data['error']['message'] as String?;
    detalle = data['error']['detalle'];
  }

  return switch (response.statusCode ?? 0) {
    401 => UnauthorizedFailure(message ?? 'Tu sesión expiró. Vuelve a ingresar.', code: code),
    403 => ForbiddenFailure(message ?? 'No tienes permiso para esto.', code: code),
    404 => NotFoundFailure(message ?? 'No encontramos lo que buscabas.', code: code, detalle: detalle),
    400 || 409 || 422 => ValidationFailure(message ?? 'Revisa los datos ingresados.', code: code, detalle: detalle),
    _ => ServerFailure(message ?? 'El servidor tuvo un problema. Intenta de nuevo.',
        code: code, status: response.statusCode),
  };
}

// Lo que el cliente necesita de la sesión, sin depender de ella. La sesión
// depende del cliente (login, /auth/me), así que el cliente no puede leer
// sesionProvider: Riverpod lo corta con CircularDependencyError. En cambio,
// SesionController deja acá el token vigente y cómo expirar la sesión.
class EnlaceSesion {
  String? token;
  void Function()? alExpirar;
}

final enlaceSesionProvider = Provider<EnlaceSesion>((ref) => EnlaceSesion());

final apiClientProvider = Provider<ApiClient>((ref) {
  final enlace = ref.watch(enlaceSesionProvider);
  return ApiClient(
    baseUrl: ref.watch(appConfigProvider).apiUrl,
    leerToken: () => enlace.token,
    alExpirarSesion: () => enlace.alExpirar?.call(),
  );
});
