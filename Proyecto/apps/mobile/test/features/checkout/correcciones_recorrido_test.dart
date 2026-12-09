import 'package:cotizapp_mobile/features/checkout/presentation/resultado_pago_page.dart';
import 'package:cotizapp_mobile/features/ordenes/data/ordenes_repository_impl.dart';
import 'package:cotizapp_mobile/features/ordenes/domain/orden.dart';
import 'package:cotizapp_mobile/features/ordenes/domain/ordenes_repository.dart';
import 'package:cotizapp_mobile/features/ordenes/presentation/ordenes_providers.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import '../carro/carro_flujo_test.dart' show entrarComo, irA;
import 'checkout_flujo_test.dart' show irAlCheckoutConCarroPagable, pagar;

// Orden de la API real: el pago se confirma en el navegador, no en la app.
class _RepoPago implements OrdenesRepository {
  bool pagada = false;
  int listados = 0;

  Orden _orden() => ordenDesdeJson({
        'id': 13,
        'codigo': 'CM-90013',
        'estado': pagada ? 'pagada' : 'pendiente_pago',
        'estadoPago': pagada ? 'pagado' : 'autorizado',
        'creadaEn': '2026-12-08T23:44:00Z',
        'pagadoEn': pagada ? '2026-12-08T23:46:00Z' : null,
        'medioPago': 'tarjeta',
        'subtotal': 77920,
        'costoDespachoTotal': 10980,
        'total': 88900,
        'envios': <Object>[],
      });

  @override
  Future<PaginaOrdenes> listar({String? estado, int pagina = 1, int tamano = 50}) async {
    listados++;
    return PaginaOrdenes(items: [_orden()], total: 1);
  }

  @override
  Future<Orden> obtener(int id) async => _orden();

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

// Correcciones del recorrido del 08-12-2026 (docs/cambios/2026-12-09-correcciones-del-recorrido-app.md).
void main() {
  test('el medio de pago de una orden se nombra como en la web', () {
    // Sin `pasarela`, como la web: "Tarjeta de crédito o débito".
    expect(etiquetaMedioPago(MedioPago.tarjeta), 'Tarjeta de crédito o débito');
    expect(etiquetaMedioPago(MedioPago.tarjeta, pasarela: 'simulada'), 'Tarjeta (pago de prueba)');
    expect(etiquetaMedioPago(MedioPago.tarjeta, pasarela: 'webpay'), 'Tarjeta (Webpay)');
    expect(etiquetaMedioPago(MedioPago.tarjeta, pasarela: 'paypal'), 'Tarjeta (PayPal)');
    expect(etiquetaMedioPago(MedioPago.transferencia), 'Transferencia bancaria');
    expect(etiquetaMedioPago(null), '');
    // Solo la tarjeta se puede elegir hoy (decisión abierta 16).
    expect(MedioPago.values.where((m) => m.disponible), [MedioPago.tarjeta]);
  });

  testWidgets('el carro dice "Ahorras" con el monto, en vez de un monto negativo', (tester) async {
    await entrarComo(tester, 'Comprador');
    await irA(tester, 'Carro');
    await tester.scrollUntilVisible(find.text('Frente al más caro'), 300, scrollable: find.byType(Scrollable).first);
    expect(find.textContaining(RegExp(r'^Ahorras \$')), findsOneWidget);
    expect(find.textContaining(RegExp(r'^-\$')), findsNothing);
  });

  testWidgets('la transferencia aparece deshabilitada como "Próximamente"', (tester) async {
    await irAlCheckoutConCarroPagable(tester);
    await tester.scrollUntilVisible(find.text('Transferencia bancaria'), 300, scrollable: find.byType(Scrollable).first);
    final transferencia = tester.widget<RadioListTile<MedioPago>>(
      find.ancestor(of: find.text('Transferencia bancaria'), matching: find.byType(RadioListTile<MedioPago>)),
    );
    expect(transferencia.enabled, isFalse);
    expect(find.text('Próximamente'), findsOneWidget);
    final tarjeta = tester.widget<RadioListTile<MedioPago>>(
      find.ancestor(of: find.text('Tarjeta de crédito, débito o prepago'), matching: find.byType(RadioListTile<MedioPago>)),
    );
    expect(tarjeta.enabled, isTrue);
  });

  testWidgets('después de pagar, Mis pedidos ya muestra la orden pagada sin recargar a mano', (tester) async {
    await entrarComo(tester, 'Comprador');
    // Se abre Mis pedidos antes de comprar: la pestaña queda viva con la lista vieja.
    await irA(tester, 'Pedidos');
    expect(find.textContaining('CM-90012'), findsNothing);

    await irAlCheckoutConCarroPagable(tester);
    await pagar(tester);
    await tester.tap(find.text('Aprobar pago'));
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpAndSettle();
    expect(find.text('¡Pago aprobado!'), findsOneWidget);

    await irA(tester, 'Pedidos');
    expect(find.textContaining('CM-90012'), findsOneWidget);
    expect(find.text('Pagar ahora'), findsNothing);
    expect(find.text('Tarjeta (Webpay)'), findsWidgets);
  });

  testWidgets('API real: al confirmarse el pago en el navegador, la lista de pedidos se vuelve a pedir', (tester) async {
    final repo = _RepoPago();
    final contenedor = ProviderContainer(overrides: [ordenesRepositoryProvider.overrideWithValue(repo)]);
    addTearDown(contenedor.dispose);
    // "Mis pedidos" abierto en otra pestaña: la lista queda viva con la orden pendiente.
    final lista = contenedor.listen(ordenesProvider, (_, __) {});
    await contenedor.read(ordenesProvider.future);
    expect(lista.read().value!.single.estado, EstadoOrden.pendientePago);

    await tester.pumpWidget(UncontrolledProviderScope(
      container: contenedor,
      child: const MaterialApp(home: ResultadoPagoPage(ordenId: 13)),
    ));
    await tester.pumpAndSettle();
    expect(find.text('Esperando la confirmación del pago'), findsOneWidget);

    // El comprador paga en el navegador y vuelve: "Ya pagué, verificar".
    repo.pagada = true;
    await tester.tap(find.text('Ya pagué, verificar'));
    await tester.pumpAndSettle();
    expect(find.text('¡Pago aprobado!'), findsOneWidget);
    await contenedor.read(ordenesProvider.future);
    expect(repo.listados, 2);
    expect(contenedor.read(ordenesProvider).value!.single.estado, EstadoOrden.pagada);
  });
}
