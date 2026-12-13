import 'package:cotizapp_mobile/core/app.dart';
import 'package:cotizapp_mobile/core/error/failure.dart';
import 'package:cotizapp_mobile/core/fake/fake_backend.dart';
import 'package:cotizapp_mobile/core/fake/fake_cuenta.dart';
import 'package:cotizapp_mobile/core/fake/seed.dart';
import 'package:cotizapp_mobile/features/cuenta/data/cuenta_datasource.dart';
import 'package:cotizapp_mobile/features/cuenta/data/cuenta_repository_impl.dart';
import 'package:cotizapp_mobile/features/cuenta/domain/perfil_cuenta.dart';
import 'package:cotizapp_mobile/features/cuenta/presentation/mensajes_cuenta.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/api_simulada.dart';
import '../../helpers/pruebas.dart';
import '../carro/carro_flujo_test.dart' show entrarComo, irA;

// Las listas se construyen a demanda: si el botón no está construido, se
// desplaza hasta encontrarlo.
Future<void> _tocar(WidgetTester tester, Finder f) async {
  // Un campo con foco vuelve a llevarse la lista hacia él: se suelta antes.
  FocusManager.instance.primaryFocus?.unfocus();
  await tester.pumpAndSettle();
  if (f.evaluate().isEmpty) {
    await tester.scrollUntilVisible(f, 300, scrollable: find.byType(Scrollable).first);
  }
  await tester.ensureVisible(f);
  await tester.pumpAndSettle();
  await tester.tap(f);
  await tester.pumpAndSettle();
}

void main() {
  group('pantallas', () {
    testWidgets('¿Olvidaste tu contraseña? lleva el correo escrito y confirma sin decir si existe', (tester) async {
      usarPantallaDeTelefono(tester);
      await tester.pumpWidget(ProviderScope(overrides: overridesDePrueba(), child: const CotizappMobileApp()));
      await tester.pumpAndSettle();
      await tester.enterText(find.byKey(const Key('login-correo')), 'compras@elfogon.test');
      await _tocar(tester, find.byKey(const Key('login-olvide-clave')));

      expect(find.text('Recuperar contraseña'), findsOneWidget);
      final campo = tester.widget<TextFormField>(find.byKey(const Key('recuperar-correo')));
      expect(campo.controller!.text, 'compras@elfogon.test');
      await _tocar(tester, find.text('Enviar enlace'));
      expect(find.text('Revisa tu correo'), findsOneWidget);
      expect(find.textContaining('vence en 30 minutos'), findsOneWidget);

      await _tocar(tester, find.text('Volver a ingresar'));
      expect(find.widgetWithText(FilledButton, 'Ingresar'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('el ojito muestra y oculta la contraseña del login', (tester) async {
      usarPantallaDeTelefono(tester);
      await tester.pumpWidget(ProviderScope(overrides: overridesDePrueba(), child: const CotizappMobileApp()));
      await tester.pumpAndSettle();
      bool oculta() => tester
          .widget<EditableText>(
              find.descendant(of: find.byKey(const Key('login-clave')), matching: find.byType(EditableText)))
          .obscureText;
      expect(oculta(), isTrue);
      await tester.tap(find.byTooltip('Mostrar contraseña'));
      await tester.pump();
      expect(oculta(), isFalse);
      await tester.tap(find.byTooltip('Ocultar contraseña'));
      await tester.pump();
      expect(oculta(), isTrue);
    });

    testWidgets('cambiar contraseña: indicador en vivo, clave actual mala y cambio exitoso', (tester) async {
      await entrarComo(tester, 'Comprador');
      await irA(tester, 'Cuenta');
      await _tocar(tester, find.text('Cambiar contraseña'));
      expect(find.text('Cambiar contraseña'), findsOneWidget);

      // Indicador en vivo: con "Cotizapp" faltan número, símbolo y largo.
      await tester.enterText(find.byKey(const Key('clave-nueva')), 'Cotizapp');
      await tester.pump();
      expect(find.byKey(const Key('requisito-mayuscula-ok')), findsOneWidget);
      expect(find.byKey(const Key('requisito-numero-falta')), findsOneWidget);
      expect(find.byKey(const Key('requisito-largo-falta')), findsOneWidget);
      await tester.enterText(find.byKey(const Key('clave-nueva')), 'Cotizapp#2027');
      await tester.pump();
      for (final r in ['largo', 'mayuscula', 'minuscula', 'numero', 'simbolo']) {
        expect(find.byKey(Key('requisito-$r-ok')), findsOneWidget, reason: r);
      }

      await tester.enterText(find.byKey(const Key('clave-actual')), 'otra-clave');
      await tester.enterText(find.byKey(const Key('clave-repetir')), 'Cotizapp#2027');
      await _tocar(tester, find.text('Guardar contraseña'));
      expect(find.text('La contraseña actual no es correcta.'), findsOneWidget);

      await tester.enterText(find.byKey(const Key('clave-actual')), claveSeed);
      await _tocar(tester, find.text('Guardar contraseña'));
      expect(find.text('Tu contraseña se cambió.'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('mi perfil del comprador: RUT con formato, validación y guardado', (tester) async {
      await entrarComo(tester, 'Comprador');
      await irA(tester, 'Cuenta');
      await _tocar(tester, find.text('Mi perfil'));

      // RUT de El Fogón (seed: 76111222) con puntos y guion.
      final rut = '76.111.222-${digitoVerificadorSeed('76111222')}';
      expect(find.text(rut), findsOneWidget);
      expect(find.text('compras@elfogon.test'), findsWidgets);

      await tester.enterText(find.byKey(const Key('perfil-rut-empresa')), '761112220');
      await tester.enterText(find.byKey(const Key('perfil-telefono')), '9123');
      await _tocar(tester, find.text('Guardar cambios'));
      expect(find.text('Teléfono inválido: usa el formato +56 9 1234 5678'), findsOneWidget);

      await tester.enterText(find.byKey(const Key('perfil-telefono')), '987654321');
      await tester.enterText(find.byKey(const Key('perfil-rut-empresa')), rut.replaceAll(RegExp(r'[.-]'), ''));
      await tester.enterText(find.byKey(const Key('perfil-nombre')), 'Ana Pérez');
      await _tocar(tester, find.text('Guardar cambios'));
      expect(find.text('Tus datos se guardaron.'), findsOneWidget);
      expect(find.text('9 8765 4321'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  });

  group('fake', () {
    late FakeBackend backend;
    const elFogon = 8; // usuario compras@elfogon.test
    setUp(() => backend = FakeBackend(ahora: () => DateTime.utc(2026, 11, 18, 12)));

    test('cambiar clave: política, clave actual y repetida, como la API', () {
      expect(() => backend.cambiarClave(elFogon, {'claveActual': claveSeed, 'claveNueva': 'corta'}),
          throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'VALIDACION')));
      expect(() => backend.cambiarClave(elFogon, {'claveActual': 'mala', 'claveNueva': 'Cotizapp#2027'}),
          throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'CLAVE_ACTUAL_INCORRECTA')));
      expect(() => backend.cambiarClave(elFogon, {'claveActual': claveSeed, 'claveNueva': claveSeed}),
          throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'CLAVE_REPETIDA')));
      backend.cambiarClave(elFogon, {'claveActual': claveSeed, 'claveNueva': 'Cotizapp#2027'});
      expect(backend.claveDe(elFogon), 'Cotizapp#2027');
    });

    test('perfil: el distribuidor no edita la empresa y un RUT ajeno choca', () {
      expect(backend.perfil(4)['organizacion']['editable'], isFalse);
      expect(() => backend.actualizarPerfil(4, {'empresa': {'razonSocial': 'X'}}),
          throwsA(isA<ForbiddenFailure>().having((f) => f.code, 'code', 'ORGANIZACION_NO_EDITABLE')));
      // RUT de Los Andes (76543210) para El Fogón.
      expect(
          () => backend.actualizarPerfil(elFogon, {
                'empresa': {'rut': '76543210-${digitoVerificadorSeed('76543210')}'}
              }),
          throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'RUT_EN_USO')));
    });
  });

  group('API', () {
    test('GET y PATCH /cuenta/perfil con la forma del contrato', () async {
      final perfil = {
        'usuario': {'id': 12, 'nombre': 'Ana Pérez', 'email': 'compras@elfogon.test', 'rut': null, 'telefono': '+56 9 1234 5678'},
        'organizacion': {
          'id': 7,
          'tipo': 'cliente',
          'estado': 'activa',
          'razonSocial': 'Restaurante El Fogón SpA',
          'rut': '76086428-5',
          'nombreFantasia': 'El Fogón',
          'giro': null,
          'telefono': null,
          'emailContacto': 'compras@elfogon.test',
          'editable': true,
        },
        'direccion': {
          'id': 31,
          'calle': 'Av. Irarrázaval',
          'numero': '3450',
          'complemento': 'Local 2',
          'referencia': null,
          'comunaId': 20,
          'comuna': 'Ñuñoa',
          'region': 'Metropolitana de Santiago',
        },
        'direcciones': [],
      };
      final api = ApiSimulada({'GET /cuenta/perfil': (200, perfil), 'PATCH /cuenta/perfil': (200, perfil)});
      final repo = CuentaRepositoryImpl(CuentaRemoteDatasource(api.cliente()));
      final p = await repo.obtenerPerfil();
      expect(p.organizacion.editable, isTrue);
      expect(p.direccion!.texto, 'Av. Irarrázaval 3450, Local 2, Ñuñoa');

      await repo.actualizarPerfil(const CambiosPerfil(
        nombre: 'Ana Pérez',
        telefono: null,
        empresa: CambiosEmpresa(razonSocial: 'Restaurante El Fogón SpA', rut: '76086428-5'),
      ));
      final body = api.pedidos.last.data as Map;
      expect(body['telefono'], isNull);
      expect(body.containsKey('telefono'), isTrue, reason: 'null borra el teléfono');
      expect(body['empresa']['rut'], '76086428-5');
    });

    test('POST /auth/recuperar y POST /cuenta/contrasena; los errores se leen bien', () async {
      final api = ApiSimulada({
        'POST /auth/recuperar': (202, {'ok': true}),
        'POST /cuenta/contrasena': (
          400,
          {
            'error': {
              'code': 'VALIDACION',
              'message': 'claveNueva: La contraseña debe tener al menos 12 caracteres; claveNueva: Un número'
            }
          }
        ),
      });
      final repo = CuentaRepositoryImpl(CuentaRemoteDatasource(api.cliente(token: null)));
      await repo.solicitarRecuperacion(' compras@elfogon.test ');
      expect((api.pedidos.last.data as Map)['email'], 'compras@elfogon.test');
      try {
        await repo.cambiarClave(actual: 'x', nueva: 'y');
        fail('debía fallar');
      } on Failure catch (f) {
        expect(mensajeCuenta(f), 'La contraseña debe tener al menos 12 caracteres\nUn número');
      }
    });
  });
}

String digitoVerificadorSeed(String cuerpo) {
  var suma = 0;
  var factor = 2;
  for (final d in cuerpo.split('').reversed) {
    suma += int.parse(d) * factor;
    factor = factor == 7 ? 2 : factor + 1;
  }
  final dv = 11 - (suma % 11);
  return dv == 11 ? '0' : (dv == 10 ? 'K' : '$dv');
}
