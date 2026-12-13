import 'package:cotizapp_mobile/core/error/failure.dart';
import 'package:cotizapp_mobile/features/auth/data/auth_datasource.dart';
import 'package:cotizapp_mobile/features/auth/data/auth_fake_datasource.dart';
import 'package:cotizapp_mobile/features/auth/data/auth_remote_datasource.dart';
import 'package:cotizapp_mobile/features/auth/data/auth_repository_impl.dart';
import 'package:cotizapp_mobile/features/auth/data/sesion_json.dart';
import 'package:cotizapp_mobile/features/auth/domain/perfil.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/api_simulada.dart';
import '../../helpers/pruebas.dart';

class _RespuestaFija implements AuthDatasource {
  const _RespuestaFija(this.json);
  final Map<String, dynamic> json;

  @override
  Future<Map<String, dynamic>> login({required String email, required String clave}) async => json;

  @override
  Future<Map<String, dynamic>?> yo(String token) async => null;
}

void main() {
  late SesionEnMemoria local;
  late AuthRepositoryImpl repo;

  setUp(() {
    local = SesionEnMemoria();
    repo = AuthRepositoryImpl(const AuthFakeDatasource(latencia: Duration.zero), local);
  });

  test('comprador del seed entra con perfil comprador', () async {
    final sesion = await repo.iniciarSesion(email: 'compras@elfogon.test', clave: 'Cotizapp.2026');
    expect(sesion.perfil, Perfil.comprador);
    expect(sesion.usuario.id, 8);
    expect(sesion.usuario.organizacion.nombre, 'El Fogón');
  });

  test('proveedor del seed entra con perfil proveedor (ignora mayúsculas y espacios)', () async {
    final sesion = await repo.iniciarSesion(email: '  Ventas@LosAndes.test ', clave: 'Cotizapp.2026');
    expect(sesion.perfil, Perfil.proveedor);
    expect(sesion.usuario.organizacion.id, 2);
  });

  test('clave incorrecta es UnauthorizedFailure', () {
    expect(
      repo.iniciarSesion(email: 'compras@elfogon.test', clave: 'otra'),
      throwsA(isA<UnauthorizedFailure>()),
    );
  });

  test('proveedor en revisión (Las Palmas) entra con la organización en_revision (KAN-259)', () async {
    final sesion = await repo.iniciarSesion(email: 'contacto@laspalmas.test', clave: 'Cotizapp.2026');
    expect(sesion.perfil, Perfil.proveedor);
    expect(sesion.usuario.organizacion.estado, 'en_revision');
    expect(sesion.enRevision, isTrue);
    // El estado se guarda y vuelve al restaurar.
    expect((await repo.sesionGuardada())!.enRevision, isTrue);
  });

  group('organizacion.estado (KAN-259)', () {
    Map<String, dynamic> login(String tipo, [String? estado]) => {
          'token': 't',
          'usuario': {
            'id': 1,
            'nombre': 'x',
            'email': 'x@x.cl',
            'rol': 'x',
            'organizacion': {'id': 2, 'nombre': 'Org', 'tipo': tipo, if (estado != null) 'estado': estado},
          },
        };

    test('se lee del login; sin el campo (sesión guardada antes) queda activa', () {
      expect(sesionDesdeJson(login('proveedor', 'en_revision')).enRevision, isTrue);
      final antigua = sesionDesdeJson(login('proveedor'));
      expect(antigua.usuario.organizacion.estado, 'activa');
      expect(antigua.enRevision, isFalse);
      // Solo el distribuidor queda restringido.
      expect(sesionDesdeJson(login('cliente', 'en_revision')).enRevision, isFalse);
    });

    test('sobrevive al guardado y se refresca con /auth/me', () {
      final guardada = sesionDesdeJson(sesionAJson(sesionDesdeJson(login('proveedor', 'en_revision'))));
      expect(guardada.enRevision, isTrue);
      Map<String, dynamic> yo(Map<String, dynamic>? org) => {
            'id': 1,
            'nombre': 'x',
            'email': 'x@x.cl',
            'organizacionId': 2,
            'rol': 'x',
            if (org != null) 'organizacion': org,
          };
      expect(sesionActualizada(guardada, yo({'id': 2, 'nombre': 'Org', 'tipo': 'proveedor', 'estado': 'activa'}))
          .enRevision, isFalse);
      // Sin estado (o sin organizacion) en /auth/me se mantiene el guardado.
      expect(sesionActualizada(guardada, yo({'id': 2, 'nombre': 'Org', 'tipo': 'proveedor'})).enRevision, isTrue);
      expect(sesionActualizada(guardada, yo(null)).enRevision, isTrue);
    });
  });

  test('roles internos se rechazan y no se guarda nada', () async {
    await expectLater(
      repo.iniciarSesion(email: 'admin@cotizapp.test', clave: 'Cotizapp.2026'),
      throwsA(isA<ForbiddenFailure>()),
    );
    expect(local.guardada, isNull);
  });

  test('la sesión queda guardada y se restaura; logout la borra', () async {
    await repo.iniciarSesion(email: 'compras@dulcehogar.test', clave: 'Cotizapp.2026');

    final otraApertura = AuthRepositoryImpl(const AuthFakeDatasource(latencia: Duration.zero), local);
    final restaurada = await otraApertura.sesionGuardada();
    expect(restaurada?.usuario.email, 'compras@dulcehogar.test');
    expect(restaurada?.perfil, Perfil.comprador);

    await otraApertura.cerrarSesion();
    expect(await otraApertura.sesionGuardada(), isNull);
  });

  test('sesión guardada corrupta se descarta', () async {
    local.guardada = {'token': 'x'};
    expect(await repo.sesionGuardada(), isNull);
    expect(local.guardada, isNull);
  });

  test('respuesta de login con forma inesperada es ServerFailure', () {
    final roto = AuthRepositoryImpl(const _RespuestaFija({'token': 1}), local);
    expect(roto.iniciarSesion(email: 'a@b.cl', clave: 'x'), throwsA(isA<ServerFailure>()));
  });

  group('validar la sesión guardada con GET /auth/me', () {
    Future<(AuthRepositoryImpl, ApiSimulada)> conApi((int, Object?) respuesta) async {
      final api = ApiSimulada({'GET /auth/me': respuesta});
      final guardado = SesionEnMemoria();
      // La sesión se guarda con el fake y se valida contra la API simulada.
      await AuthRepositoryImpl(const AuthFakeDatasource(latencia: Duration.zero), guardado)
          .iniciarSesion(email: 'compras@elfogon.test', clave: 'Cotizapp.2026');
      return (AuthRepositoryImpl(AuthRemoteDatasource(api.cliente(token: null)), guardado), api);
    }

    test('200: refresca nombre y rol, conserva token y organización, y lo guarda', () async {
      final (repo, api) = await conApi((
        200,
        {
          'id': 8,
          'nombre': 'Compras Fogón',
          'email': 'compras@elfogon.test',
          'organizacionId': 6,
          'rol': 'comprador',
          'permisos': {}
        }
      ));
      final guardada = (await repo.sesionGuardada())!;
      final validada = (await repo.validar(guardada))!;
      expect(validada.usuario.nombre, 'Compras Fogón');
      expect(validada.token, guardada.token);
      expect(validada.usuario.organizacion.nombre, 'El Fogón');
      expect(validada.perfil, Perfil.comprador);
      expect((await repo.sesionGuardada())!.usuario.nombre, 'Compras Fogón');
      // El token va explícito: al restaurar todavía no está en la sesión.
      expect(api.pedidos.single.headers['Authorization'], 'Bearer ${guardada.token}');
    });

    test('401: la sesión expiró', () async {
      final (repo, _) = await conApi((
        401,
        {
          'error': {'code': 'UNAUTHORIZED', 'message': 'Token expirado'}
        }
      ));
      final guardada = (await repo.sesionGuardada())!;
      expect(repo.validar(guardada), throwsA(isA<UnauthorizedFailure>()));
    });

    test('con organizacion (desde el 2026-12-08): refresca su nombre; otro tipo de perfil invalida la sesión',
        () async {
      Map<String, dynamic> yo(Map<String, dynamic> org) => {
            'id': 8,
            'nombre': 'Compras',
            'email': 'compras@elfogon.test',
            'organizacionId': 6,
            'rol': 'comprador',
            'permisos': {},
            'organizacion': org
          };
      final (repo, _) = await conApi((200, yo({'id': 6, 'nombre': 'El Fogón Ñuñoa', 'tipo': 'cliente'})));
      final guardada = (await repo.sesionGuardada())!;
      final validada = (await repo.validar(guardada))!;
      expect(validada.usuario.organizacion.nombre, 'El Fogón Ñuñoa');
      expect(validada.usuario.organizacion.tipo, 'cliente');
      expect((await repo.sesionGuardada())!.usuario.organizacion.nombre, 'El Fogón Ñuñoa');

      final (otroTipo, _) = await conApi((200, yo({'id': 6, 'nombre': 'El Fogón', 'tipo': 'proveedor'})));
      expect(otroTipo.validar((await otroTipo.sesionGuardada())!), throwsA(isA<UnauthorizedFailure>()));
      final (otraOrg, _) = await conApi((200, yo({'id': 7, 'nombre': 'Otra', 'tipo': 'cliente'})));
      expect(otraOrg.validar((await otraOrg.sesionGuardada())!), throwsA(isA<UnauthorizedFailure>()));
    });

    test('otro usuario u otra organización: la sesión guardada no corresponde', () async {
      final (repo, _) = await conApi(
          (200, {'id': 8, 'nombre': 'x', 'email': 'x', 'organizacionId': 99, 'rol': 'comprador', 'permisos': {}}));
      final guardada = (await repo.sesionGuardada())!;
      expect(repo.validar(guardada), throwsA(isA<UnauthorizedFailure>()));
    });

    test('con fakes no hay a quién preguntar', () async {
      await repo.iniciarSesion(email: 'compras@elfogon.test', clave: 'Cotizapp.2026');
      expect(await repo.validar((await repo.sesionGuardada())!), isNull);
    });
  });

  test('el perfil sale del tipo de organización, no del código de rol', () {
    expect(Perfil.desdeOrganizacion('cliente'), Perfil.comprador);
    expect(Perfil.desdeOrganizacion('proveedor'), Perfil.proveedor);
    expect(Perfil.desdeOrganizacion('interna'), isNull);
  });
}
