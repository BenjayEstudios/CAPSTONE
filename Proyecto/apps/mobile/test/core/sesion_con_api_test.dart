import 'package:cotizapp_mobile/core/config/app_config.dart';
import 'package:cotizapp_mobile/core/network/api_client.dart';
import 'package:cotizapp_mobile/features/auth/presentation/auth_providers.dart';
import 'package:cotizapp_mobile/features/auth/presentation/sesion_controller.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import '../helpers/api_simulada.dart';
import '../helpers/pruebas.dart';

// Con USE_FAKES=false la sesión depende del cliente HTTP (login, /auth/me) y
// el cliente necesita el token de la sesión. Antes el cliente leía
// sesionProvider y Riverpod cortaba el login con CircularDependencyError,
// que la app mostraba como "No se pudo conectar con el servidor".
void main() {
  late ProviderContainer container;
  late ApiSimulada api;

  setUp(() {
    api = ApiSimulada({
      'POST /auth/login': (
        200,
        {
          'token': 'jwt-fogon',
          'usuario': {
            'id': 8,
            'nombre': 'Compras El Fogón',
            'email': 'compras@elfogon.test',
            'organizacionId': 6,
            'rol': 'comprador',
            'permisos': {},
            'organizacion': {'id': 6, 'nombre': 'El Fogón', 'tipo': 'cliente'},
          },
        }
      ),
      'GET /carro': (200, {'id': 1, 'items': []}),
      'GET /ordenes': (401, {'error': {'code': 'UNAUTHORIZED', 'message': 'Token expirado'}}),
    });
    container = ProviderContainer(overrides: [
      appConfigProvider.overrideWithValue(const AppConfig(apiUrl: 'http://api.test', usarFakes: false)),
      sesionLocalDatasourceProvider.overrideWithValue(SesionEnMemoria()),
    ]);
    container.read(apiClientProvider).dio.httpClientAdapter = api;
    addTearDown(container.dispose);
  });

  test('el login contra la API entra y los requests siguientes llevan el token', () async {
    expect(await container.read(sesionProvider.future), isNull);

    await container.read(sesionProvider.notifier).iniciarSesion(email: 'compras@elfogon.test', clave: 'x');
    expect(container.read(sesionProvider).valueOrNull?.usuario.nombre, 'Compras El Fogón');

    await container.read(apiClientProvider).get('/carro');
    expect(api.pedidos.last.headers['Authorization'], 'Bearer jwt-fogon');
  });

  test('un 401 con token cierra la sesión', () async {
    await container.read(sesionProvider.future);
    await container.read(sesionProvider.notifier).iniciarSesion(email: 'compras@elfogon.test', clave: 'x');

    await expectLater(container.read(apiClientProvider).get('/ordenes'), throwsA(anything));
    await Future<void>.delayed(Duration.zero);
    expect(container.read(sesionProvider).valueOrNull, isNull);
  });
}
