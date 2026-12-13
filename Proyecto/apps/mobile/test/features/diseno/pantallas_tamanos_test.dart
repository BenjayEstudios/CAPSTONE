import 'package:cotizapp_mobile/core/app.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/pruebas.dart';

// Revisión de diseño del 2026-12-12: recorre las pantallas de los dos
// perfiles en un teléfono chico (360 x 640 dp) con la letra al 130 % y en
// una tablet (1280 x 800 dp), y falla si algo se desborda (las franjas
// amarillas y negras de Flutter) o lanza una excepción.

typedef Tamano = ({String nombre, Size logico, double escalaTexto});

const _tamanos = <Tamano>[
  (nombre: 'teléfono chico con letra grande', logico: Size(360, 640), escalaTexto: 1.3),
  (nombre: 'tablet horizontal', logico: Size(1280, 800), escalaTexto: 1.0),
];

Future<void> _abrir(WidgetTester tester, Tamano t) async {
  tester.view.devicePixelRatio = 2;
  tester.view.physicalSize = t.logico * 2;
  tester.platformDispatcher.textScaleFactorTestValue = t.escalaTexto;
  addTearDown(tester.view.reset);
  addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
  await tester.pumpWidget(ProviderScope(overrides: overridesDePrueba(), child: const CotizappMobileApp()));
  await tester.pumpAndSettle();
}

// Revisa que la pantalla actual no tenga errores de layout.
void _sinErrores(WidgetTester tester, String pantalla) {
  final e = tester.takeException();
  expect(e, isNull, reason: '$pantalla: $e');
}

Future<void> _ingresar(WidgetTester tester, String correo) async {
  await tester.enterText(find.byKey(const Key('login-correo')), correo);
  await tester.enterText(find.byKey(const Key('login-clave')), 'Cotizapp.2026');
  FocusManager.instance.primaryFocus?.unfocus();
  await tester.pumpAndSettle();
  final ingresar = find.widgetWithText(FilledButton, 'Ingresar');
  await tester.ensureVisible(ingresar);
  await tester.pumpAndSettle();
  await tester.tap(ingresar);
  await tester.pumpAndSettle();
}

Future<void> _pestana(WidgetTester tester, String nombre) async {
  await tester.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text(nombre)));
  await tester.pumpAndSettle();
}

Future<void> _tocar(WidgetTester tester, Finder f) async {
  if (f.evaluate().isEmpty) {
    await tester.scrollUntilVisible(f, 200, scrollable: find.byType(Scrollable).first);
  }
  await tester.ensureVisible(f.first);
  await tester.pumpAndSettle();
  await tester.tap(f.first);
  await tester.pumpAndSettle();
}

Future<void> _atras(WidgetTester tester) async {
  await tester.tap(find.byType(BackButton).first);
  await tester.pumpAndSettle();
}

void main() {
  for (final t in _tamanos) {
    group(t.nombre, () {
      testWidgets('login, recuperar contraseña y comprador', (tester) async {
        await _abrir(tester, t);
        _sinErrores(tester, 'login');
        await _tocar(tester, find.byKey(const Key('login-olvide-clave')));
        _sinErrores(tester, 'recuperar contraseña');
        await _atras(tester);

        await _ingresar(tester, 'compras@elfogon.test');
        _sinErrores(tester, 'inicio del comprador');
        await _tocar(tester, find.text('Abarrotes'));
        _sinErrores(tester, 'listado');
        await _tocar(tester, find.text('Aceite vegetal maravilla'));
        _sinErrores(tester, 'ficha con comparador');

        await _pestana(tester, 'Carro');
        _sinErrores(tester, 'carro');
        await _pestana(tester, 'Pedidos');
        _sinErrores(tester, 'mis pedidos');
        await _tocar(tester, find.textContaining('CM-').first);
        _sinErrores(tester, 'detalle del pedido');

        await _pestana(tester, 'Cuenta');
        _sinErrores(tester, 'cuenta');
        await _tocar(tester, find.text('Mi perfil'));
        _sinErrores(tester, 'mi perfil');
        await _atras(tester);
        await _tocar(tester, find.text('Cambiar contraseña'));
        await tester.enterText(find.byKey(const Key('clave-nueva')), 'Cotizapp#2027');
        await tester.pumpAndSettle();
        _sinErrores(tester, 'cambiar contraseña');
      });

      testWidgets('distribuidor', (tester) async {
        await _abrir(tester, t);
        await _ingresar(tester, 'ventas@losandes.test');
        _sinErrores(tester, 'resumen');
        await _tocar(tester, find.text('Visitas'));
        _sinErrores(tester, 'visitas');

        await _pestana(tester, 'Órdenes');
        _sinErrores(tester, 'órdenes');
        await _tocar(tester, find.byKey(const Key('filtro-todas')));
        _sinErrores(tester, 'órdenes, todas');
        await _tocar(tester, find.text('CM-10002'));
        _sinErrores(tester, 'detalle de la orden');

        await _pestana(tester, 'Ofertas');
        _sinErrores(tester, 'ofertas');

        await _pestana(tester, 'Alertas');
        _sinErrores(tester, 'alertas');
        await _tocar(tester, find.byKey(const Key('ir-liquidaciones')));
        _sinErrores(tester, 'liquidaciones');
        await _atras(tester);
        await _tocar(tester, find.text('Inicio de actividades'));
        _sinErrores(tester, 'documentos');

        await _pestana(tester, 'Cuenta');
        _sinErrores(tester, 'cuenta del distribuidor');
        await _tocar(tester, find.text('Mi perfil'));
        _sinErrores(tester, 'mi perfil del distribuidor');
      });

      testWidgets('distribuidor en revisión', (tester) async {
        await _abrir(tester, t);
        await _ingresar(tester, 'contacto@laspalmas.test');
        expect(find.text('Tu cuenta está en revisión'), findsOneWidget);
        _sinErrores(tester, 'en revisión');
      });
    });
  }
}
