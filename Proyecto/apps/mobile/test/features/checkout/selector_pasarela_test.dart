import 'dart:async';

import 'package:cotizapp_mobile/core/app.dart';
import 'package:cotizapp_mobile/core/error/failure.dart';
import 'package:cotizapp_mobile/core/fake/fake_backend.dart';
import 'package:cotizapp_mobile/core/fake/fake_providers.dart';
import 'package:cotizapp_mobile/features/checkout/data/checkout_datasource.dart';
import 'package:cotizapp_mobile/features/checkout/data/checkout_fake_datasource.dart';
import 'package:cotizapp_mobile/features/checkout/data/checkout_remote_datasource.dart';
import 'package:cotizapp_mobile/features/checkout/data/checkout_repository_impl.dart';
import 'package:cotizapp_mobile/features/checkout/presentation/checkout_providers.dart';
import 'package:cotizapp_mobile/features/ordenes/domain/orden.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/api_simulada.dart';
import '../../helpers/pruebas.dart';
import '../carro/carro_flujo_test.dart' show irA, tocarEnLinea;
import 'checkout_flujo_test.dart' show pagar;

// KAN-233: el comprador elige la pasarela (Webpay Plus o PayPal) con
// GET /pagos/metodos; la elegida va como `pasarela` en POST /ordenes/:id/pago.
// Con una sola pasarela, o si la lectura falla, no hay selector ni `pasarela`.

const _paypal = 'https://www.sandbox.paypal.com/checkoutnow?token=5O190127TN364715T';

// Datasource del fake con GET /pagos/metodos y POST /ordenes/:id/pago
// reemplazables; guarda los bodies del inicio de pago.
class _CheckoutEspia implements CheckoutDatasource {
  _CheckoutEspia(this._fake, {this.metodos, this.inicio});

  final CheckoutDatasource _fake;
  final FutureOr<Map<String, dynamic>> Function()? metodos;
  final Map<String, dynamic> Function(int ordenId)? inicio;
  final cuerposPago = <Map<String, dynamic>>[];

  @override
  Future<Map<String, dynamic>> opcionesEntrega() => _fake.opcionesEntrega();

  @override
  Future<List<Map<String, dynamic>>> comunas() => _fake.comunas();

  @override
  Future<Map<String, dynamic>> confirmar(Map<String, dynamic> body) => _fake.confirmar(body);

  @override
  Future<Map<String, dynamic>> metodosPago() async => metodos == null ? _fake.metodosPago() : await metodos!();

  @override
  Future<Map<String, dynamic>> iniciarPago(int ordenId, Map<String, dynamic> body) async {
    cuerposPago.add(body);
    return inicio == null ? _fake.iniciarPago(ordenId, body) : inicio!(ordenId);
  }
}

class _Prueba {
  late _CheckoutEspia espia;
  late FakeBackend backend;
  final abiertas = <Uri>[];
}

Future<_Prueba> _irAlCheckout(
  WidgetTester tester, {
  FutureOr<Map<String, dynamic>> Function()? metodos,
  Map<String, dynamic> Function(int ordenId)? inicio,
}) async {
  final prueba = _Prueba();
  usarPantallaDeTelefono(tester);
  await tester.pumpWidget(ProviderScope(
    overrides: [
      ...overridesDePrueba(),
      checkoutDatasourceProvider.overrideWith((ref) {
        prueba.backend = ref.watch(fakeBackendProvider);
        return prueba.espia = _CheckoutEspia(
          CheckoutFakeDatasource(prueba.backend, ref.watch(usuarioFakeProvider)),
          metodos: metodos,
          inicio: inicio,
        );
      }),
      abrirEnNavegadorProvider.overrideWithValue((url) async {
        prueba.abiertas.add(url);
        return true;
      }),
    ],
    child: const CotizappMobileApp(),
  ));
  await tester.pumpAndSettle();
  await tester.tap(find.text('Comprador'));
  await tester.pumpAndSettle();
  await irA(tester, 'Carro');
  await tocarEnLinea(tester, 'Leche entera', 'Quitar del carro');
  await tester.tap(find.text('Ir a pagar'));
  await tester.pumpAndSettle();
  return prueba;
}

Future<void> _verPaso3(WidgetTester tester) async {
  await tester.scrollUntilVisible(find.text('Transferencia bancaria'), 300, scrollable: find.byType(Scrollable).first);
  await tester.pumpAndSettle();
}

bool _elegido(WidgetTester tester, String nombre) =>
    tester.widget<ChoiceChip>(find.widgetWithText(ChoiceChip, nombre)).selected;

// El enlace del botón "Volver a Cotizapp" de la página de retorno del backend.
Future<void> _abrirEnlace(WidgetTester tester, String enlace) async {
  final mensaje = const JSONMethodCodec()
      .encodeMethodCall(MethodCall('pushRouteInformation', {'location': enlace, 'state': null}));
  await tester.binding.defaultBinaryMessenger.handlePlatformMessage('flutter/navigation', mensaje, (_) {});
  await tester.pumpAndSettle();
}

void main() {
  group('datos', () {
    test('GET /pagos/metodos se lee con porDefecto', () async {
      final api = ApiSimulada({
        'GET /pagos/metodos': (
          200,
          {
            'metodos': [
              {'codigo': 'paypal', 'nombre': 'PayPal'},
              {'codigo': 'webpay', 'nombre': 'Webpay Plus'},
            ],
            'porDefecto': 'paypal',
          }
        ),
      });
      final m = await CheckoutRepositoryImpl(CheckoutRemoteDatasource(api.cliente())).metodosPago();
      expect([for (final p in m.metodos) p.nombre], ['PayPal', 'Webpay Plus']);
      expect(m.hayEleccion, isTrue);
      expect(m.preseleccionada, 'paypal');
    });

    test('POST /ordenes/:id/pago manda pasarela solo si se eligió', () async {
      final api = ApiSimulada({
        'POST /ordenes/12/pago': (
          201,
          {'ordenId': 12, 'codigo': 'CM-90012', 'total': 80150, 'pasarela': 'paypal', 'urlPago': _paypal, 'token': 'x', 'metodo': 'GET'}
        ),
      });
      final repo = CheckoutRepositoryImpl(CheckoutRemoteDatasource(api.cliente()));
      await repo.iniciarPago(12, MedioPago.tarjeta, pasarela: 'paypal');
      await repo.iniciarPago(12, MedioPago.tarjeta);
      expect(api.pedidos[0].data, {
        'medioPago': 'tarjeta',
        'urlRetorno': 'cotizapp://app/comprador/pedidos/12/pago',
        'pasarela': 'paypal',
      });
      expect(api.pedidos[1].data, {'medioPago': 'tarjeta', 'urlRetorno': 'cotizapp://app/comprador/pedidos/12/pago'});
    });

    // QA antes del deploy de KAN-233: la ruta no existe y Fastify responde 404.
    test('GET /pagos/metodos con 404 de Fastify (backend anterior) da NotFoundFailure sin cerrar la sesión', () async {
      var sesionCerrada = false;
      final api = ApiSimulada({});
      final repo = CheckoutRepositoryImpl(CheckoutRemoteDatasource(api.cliente(alExpirar: () => sesionCerrada = true)));
      await expectLater(repo.metodosPago(), throwsA(isA<NotFoundFailure>()));
      expect(api.pedidos.single.path, '/pagos/metodos');
      expect(sesionCerrada, isFalse);
    });
  });

  testWidgets('con dos pasarelas: selector con Webpay preseleccionado y se manda la elegida', (tester) async {
    final p = await _irAlCheckout(tester);
    await _verPaso3(tester);
    expect(find.text('Pagar con'), findsOneWidget);
    expect(_elegido(tester, 'Webpay Plus'), isTrue);
    expect(_elegido(tester, 'PayPal'), isFalse);

    await tester.tap(find.text('PayPal'));
    await tester.pumpAndSettle();
    expect(_elegido(tester, 'PayPal'), isTrue);

    await pagar(tester);
    expect(p.espia.cuerposPago.single['pasarela'], 'paypal');
    // En el fake cualquier pasarela sigue en la pasarela simulada de la app.
    expect(find.text('Pasarela de pago'), findsOneWidget);
    expect(p.backend.ordenes.firstWhere((o) => o.codigo == 'CM-90012').pasarela, 'paypal');
    expect(tester.takeException(), isNull);
  });

  testWidgets('sin tocar el selector se manda la por defecto', (tester) async {
    final p = await _irAlCheckout(tester);
    await pagar(tester);
    expect(p.espia.cuerposPago.single['pasarela'], 'webpay');
  });

  testWidgets('con una sola pasarela no hay selector ni pasarela en el body', (tester) async {
    final p = await _irAlCheckout(tester, metodos: () => {
          'metodos': [
            {'codigo': 'webpay', 'nombre': 'Webpay Plus'},
          ],
          'porDefecto': 'webpay',
        });
    await _verPaso3(tester);
    expect(find.text('Pagar con'), findsNothing);
    expect(find.widgetWithText(ChoiceChip, 'Webpay Plus'), findsNothing);

    await pagar(tester);
    expect(p.espia.cuerposPago.single.containsKey('pasarela'), isFalse);
    expect(find.text('Pasarela de pago'), findsOneWidget);
  });

  testWidgets('si GET /pagos/metodos falla, el checkout sigue como antes', (tester) async {
    final p = await _irAlCheckout(tester, metodos: () => throw const NotFoundFailure('Not Found'));
    await _verPaso3(tester);
    expect(find.text('Pagar con'), findsNothing);
    await pagar(tester);
    expect(p.espia.cuerposPago.single.containsKey('pasarela'), isFalse);
    expect(find.text('Pasarela de pago'), findsOneWidget);
  });

  testWidgets('con el backend anterior (404 real de GET /pagos/metodos) no hay selector y paga con la por defecto',
      (tester) async {
    // La lectura pasa por ApiClient y el datasource remoto, como en el APK de QA.
    final remoto = CheckoutRemoteDatasource(ApiSimulada({}).cliente());
    final p = await _irAlCheckout(tester, metodos: remoto.metodosPago);
    await _verPaso3(tester);
    expect(find.text('Pagar con'), findsNothing);
    expect(find.byType(ChoiceChip), findsNothing);
    await pagar(tester);
    expect(p.espia.cuerposPago.single, {'medioPago': 'tarjeta', 'urlRetorno': startsWith('cotizapp://app/comprador/pedidos/')});
    expect(find.text('Pasarela de pago'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('PayPal (metodo GET) abre urlPago tal cual y el enlace de vuelta muestra el resultado', (tester) async {
    final p = await _irAlCheckout(tester, inicio: (id) => {
          'ordenId': id,
          'codigo': 'CM-90012',
          'total': 118970,
          'pasarela': 'paypal',
          'urlPago': _paypal,
          'token': '5O190127TN364715T',
          'metodo': 'GET',
        });
    await _verPaso3(tester);
    await tester.tap(find.text('PayPal'));
    await tester.pumpAndSettle();
    await pagar(tester);

    expect(p.espia.cuerposPago.single['pasarela'], 'paypal');
    expect(p.abiertas.single.toString(), _paypal);
    // Mientras paga en el navegador, la app espera en el resultado.
    expect(find.text('Tu pedido'), findsOneWidget);
    expect(find.text('¡Pago aprobado!'), findsNothing);

    // PayPal aprueba; el comprador sale a Mis pedidos y vuelve por el botón
    // "Volver a Cotizapp" de la página de retorno del backend.
    final orden = p.backend.ordenes.firstWhere((o) => o.codigo == 'CM-90012');
    await tester.ensureVisible(find.text('Ver mis pedidos'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Ver mis pedidos'));
    await tester.pumpAndSettle();
    p.backend.resolverPago(orden.id, aprobado: true);
    await _abrirEnlace(tester, 'cotizapp://app/comprador/pedidos/${orden.id}/pago');
    expect(find.text('¡Pago aprobado!'), findsOneWidget);
    expect(find.text('Folio CM-90012'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
