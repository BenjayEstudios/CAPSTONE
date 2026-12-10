import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../carro/carro_flujo_test.dart' show entrarComo, irA;

void main() {
  testWidgets('resumen: KPIs del mes en curso vs el mismo tramo, octubre completo y visitas', (tester) async {
    await entrarComo(tester, 'Distribuidor');
    // Noviembre todavía no tiene ventas en el seed: abre en octubre completo.
    expect(find.text('Octubre completo, comparado con septiembre.'), findsOneWidget);
    expect(find.text(r'$411.140'), findsOneWidget);

    await tester.tap(find.text('Noviembre'));
    await tester.pumpAndSettle();
    expect(find.text('Cifras al 18 de noviembre, comparadas con el mismo tramo de octubre.'), findsOneWidget);

    await tester.tap(find.text('Octubre'));
    await tester.pumpAndSettle();
    expect(find.text(r'$411.140'), findsOneWidget);
    expect(find.text(r'$378.249'), findsOneWidget);

    await tester.tap(find.text('Visitas'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Últimos 90 días'));
    await tester.pumpAndSettle();
    // Las vistas salen en la cifra del encabezado y en su KPI.
    expect(find.text('1094'), findsNWidgets(2));
    expect(find.text('213'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('reseñas y alertas del distribuidor', (tester) async {
    await entrarComo(tester, 'Distribuidor');
    // Reseñas se abre desde el encabezado del Resumen (KAN-229).
    await tester.tap(find.widgetWithText(TextButton, 'Reseñas'));
    await tester.pumpAndSettle();
    expect(find.text('4,7'), findsOneWidget);
    expect(find.text('6 calificaciones'), findsOneWidget);
    expect(find.text('96,5%'), findsOneWidget);

    await irA(tester, 'Alertas');
    expect(find.text(r'$150.733'), findsOneWidget);
    expect(find.text('Stock bajo: Leche entera'), findsOneWidget);
    // KAN-213: la harina de Los Andes supera al más barato por más del umbral.
    expect(find.text('Tu precio está sobre la competencia: Harina sin polvos de hornear'), findsOneWidget);
    expect(find.textContaining(r'$1.500 más (7,1 %), sobre el umbral de $1.049'), findsOneWidget);
    // Badge con los 3 avisos.
    expect(find.descendant(of: find.byType(Badge), matching: find.text('3')), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
