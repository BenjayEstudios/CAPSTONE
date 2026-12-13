import 'package:cotizapp_mobile/core/app.dart';
import 'package:cotizapp_mobile/core/fake/fake_providers.dart';
import 'package:cotizapp_mobile/core/widgets/cargando.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/pruebas.dart';

// Revisión de diseño del 2026-12-12 ("en una pantalla vi dos loadings"): el
// Inicio del comprador y el Resumen del distribuidor cargaban cada sección
// con su propio isotipo, y el carro mostraba la barra de guardado junto al
// RefreshIndicator. Con latencia en los fakes, se mira cuadro a cuadro que
// nunca haya más de una carga a la vez.

const _latencia = Duration(milliseconds: 300);

Future<void> _entrar(WidgetTester tester, String perfil) async {
  usarPantallaDeTelefono(tester);
  await tester.pumpWidget(ProviderScope(
    overrides: [...overridesDePrueba(), latenciaFakeProvider.overrideWithValue(_latencia)],
    child: const CotizappMobileApp(),
  ));
  await tester.pumpAndSettle();
  await tester.tap(find.text(perfil));
}

// Avanza de a 50 ms hasta que se asienta, contando las cargas visibles.
Future<int> _maximoDeCargas(WidgetTester tester) async {
  var maximo = 0;
  for (var i = 0; i < 40; i++) {
    await tester.pump(const Duration(milliseconds: 50));
    final cargas = find.byType(CargandoCotizapp).evaluate().length +
        find.byType(LinearProgressIndicator).evaluate().length +
        find.byType(RefreshProgressIndicator).evaluate().length;
    if (cargas > maximo) maximo = cargas;
  }
  await tester.pumpAndSettle();
  return maximo;
}

void main() {
  testWidgets('inicio del comprador: una sola carga para categorías y destacados', (tester) async {
    await _entrar(tester, 'Comprador');
    expect(await _maximoDeCargas(tester), 1);
    expect(find.text('Mayor diferencia de precio hoy'), findsOneWidget);
    expect(find.byType(CargandoCotizapp), findsNothing);
  });

  testWidgets('resumen del distribuidor: una sola carga para KPIs y venta semanal', (tester) async {
    await _entrar(tester, 'Distribuidor');
    expect(await _maximoDeCargas(tester), 1);
    expect(find.text('Venta semanal'), findsOneWidget);
  });

  testWidgets('carro: tirar para refrescar no suma la barra de guardado', (tester) async {
    await _entrar(tester, 'Comprador');
    await tester.pumpAndSettle();
    await tester.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text('Carro')));
    await tester.pumpAndSettle();
    await tester.fling(find.text('Pagas una sola vez y repartimos el pedido entre cada proveedor.'),
        const Offset(0, 400), 1000);
    var vioRefresh = false;
    for (var i = 0; i < 20; i++) {
      await tester.pump(const Duration(milliseconds: 50));
      if (find.byType(RefreshProgressIndicator).evaluate().isNotEmpty) vioRefresh = true;
      expect(find.byType(LinearProgressIndicator), findsNothing);
    }
    await tester.pumpAndSettle();
    expect(vioRefresh, isTrue);
  });
}
