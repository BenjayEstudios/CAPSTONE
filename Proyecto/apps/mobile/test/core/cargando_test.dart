import 'dart:math' as math;

import 'package:cotizapp_mobile/core/widgets/cargando.dart';
import 'package:cotizapp_mobile/core/widgets/estado_views.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

Widget _app(Widget hijo, {bool sinAnimaciones = false}) => MaterialApp(
      home: MediaQuery(
        data: MediaQueryData(disableAnimations: sinAnimaciones),
        child: Scaffold(body: hijo),
      ),
    );

IsotipoCargandoPainter _painter(WidgetTester tester) => tester
    .widget<CustomPaint>(find.descendant(of: find.byType(CargandoCotizapp), matching: find.byType(CustomPaint)))
    .painter! as IsotipoCargandoPainter;

void main() {
  testWidgets('la C gira: el ciclo avanza y se repite cada 1,2 s', (tester) async {
    await tester.pumpWidget(_app(const CargandoCotizapp()));
    expect(tester.hasRunningAnimations, isTrue);
    expect(_painter(tester).ciclo.value, 0);

    await tester.pump(const Duration(milliseconds: 600));
    final mitad = _painter(tester).ciclo.value;
    expect(mitad, closeTo(0.5, 0.01));
    expect(IsotipoCargandoPainter.anguloEn(mitad), greaterThan(0));

    // Sigue después de una vuelta completa (repeat, no forward).
    await tester.pump(const Duration(milliseconds: 1200));
    expect(tester.hasRunningAnimations, isTrue);
    expect(_painter(tester).ciclo.value, closeTo(0.5, 0.01));
  });

  testWidgets('con disableAnimations muestra el logo quieto', (tester) async {
    await tester.pumpWidget(_app(const CargandoCotizapp(), sinAnimaciones: true));
    expect(tester.hasRunningAnimations, isFalse);
    // pumpAndSettle termina: no hay ningún frame pendiente.
    await tester.pumpAndSettle();
    expect(_painter(tester).ciclo.value, 0);
    expect(find.byType(CargandoCotizapp), findsOneWidget);
  });

  testWidgets('tiene la semántica "Cargando" y muestra el texto', (tester) async {
    final semantica = tester.ensureSemantics();
    await tester.pumpWidget(_app(const CargandoCotizapp(texto: 'Cargando comunas…')));
    expect(find.bySemanticsLabel('Cargando'), findsOneWidget);
    expect(find.text('Cargando comunas…'), findsOneWidget);
    semantica.dispose();
  });

  testWidgets('tamaños: página de 68 dp y mini de 20 dp, con la proporción del isotipo', (tester) async {
    await tester.pumpWidget(_app(const Column(children: [CargandoCotizapp(), CargandoCotizapp.mini()])));
    final cajas = tester
        .widgetList<CustomPaint>(find.descendant(of: find.byType(CargandoCotizapp), matching: find.byType(CustomPaint)))
        .map((c) => tester.getSize(find.byWidget(c)))
        .toList();
    expect(cajas[0].width, 68);
    expect(cajas[0].height, closeTo(68 * 227 / 249, 0.01));
    expect(cajas[1].width, 20);
  });

  testWidgets('CargandoView usa el isotipo animado', (tester) async {
    await tester.pumpWidget(_app(const CargandoView()));
    expect(find.byType(CargandoCotizapp), findsOneWidget);
    expect(find.byType(CircularProgressIndicator), findsNothing);
  });

  test('el ciclo empieza y termina con el logo derecho y el check completo', () {
    expect(IsotipoCargandoPainter.anguloEn(0), 0);
    expect(IsotipoCargandoPainter.anguloEn(1), closeTo(2 * math.pi, 1e-9));
    expect(IsotipoCargandoPainter.latidoEn(0), 1);
    expect(IsotipoCargandoPainter.latidoEn(0.5), closeTo(0, 1e-9));
    expect(IsotipoCargandoPainter.latidoEn(1), closeTo(1, 1e-9));
  });

  test('la C gira sobre el centro de su arco exterior', () {
    // Los extremos del arco exterior (radio 85,5) quedan a 85,5 del pivote.
    const c = IsotipoCargandoPainter.centroC;
    expect((const Offset(220.72, 32.35) - c).distance, closeTo(85.5, 0.05));
    expect((const Offset(219.15, 158.09) - c).distance, closeTo(85.5, 0.05));
  });
}
