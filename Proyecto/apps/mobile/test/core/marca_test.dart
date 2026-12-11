import 'package:cotizapp_mobile/core/app.dart';
import 'package:cotizapp_mobile/core/widgets/marca.dart';
import 'package:cotizapp_mobile/features/auth/presentation/splash_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:flutter_test/flutter_test.dart';

import '../helpers/pruebas.dart';

// El logo de 2026-12-11: qué SVG usa cada variante, que ocupe su caja y que
// esté en el login, el splash y los encabezados.

Finder _logo({required bool horizontal, required bool sobreOscuro}) =>
    find.byWidgetPredicate((w) => w is LogoCotizapp && w.horizontal == horizontal && w.sobreOscuro == sobreOscuro);

void main() {
  test('cada variante apunta a su SVG con la proporción del archivo', () {
    const iso = LogoCotizapp.isotipo(alto: 34);
    expect(iso.asset, 'assets/marca/isotipo-blanco.svg');
    expect(iso.ancho, closeTo(34 * 249 / 227, 0.001));
    expect(const LogoCotizapp.isotipo(sobreOscuro: false).asset, 'assets/marca/isotipo.svg');

    const horizontal = LogoCotizapp.horizontal(alto: 64);
    expect(horizontal.asset, 'assets/marca/logo-horizontal-fondo-oscuro.svg');
    expect(horizontal.ancho, closeTo(64 * 884 / 227, 0.001));
    expect(const LogoCotizapp.horizontal(sobreOscuro: false).asset, 'assets/marca/logo-horizontal.svg');
  });

  test('los cuatro SVG están empaquetados en la app', () async {
    for (final variante in const [
      LogoCotizapp.isotipo(),
      LogoCotizapp.isotipo(sobreOscuro: false),
      LogoCotizapp.horizontal(),
      LogoCotizapp.horizontal(sobreOscuro: false),
    ]) {
      final svg = await rootBundle.loadString(variante.asset);
      expect(svg, contains('<title id="t">Cotizapp</title>'), reason: variante.asset);
    }
  });

  testWidgets('ocupa su caja aunque el SVG no haya cargado', (tester) async {
    await tester.pumpWidget(const Center(child: LogoCotizapp.horizontal(alto: 50)));
    expect(tester.getSize(find.byType(LogoCotizapp)), const Size(50 * 884 / 227, 50));
    expect(find.byType(SvgPicture), findsOneWidget);
  });

  testWidgets('el splash muestra el logo horizontal blanco', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: SplashPage()));
    expect(_logo(horizontal: true, sobreOscuro: true), findsOneWidget);
  });

  testWidgets('login, encabezado del comprador y Cuenta llevan el logo nuevo', (tester) async {
    usarPantallaDeTelefono(tester);
    await tester.pumpWidget(ProviderScope(overrides: overridesDePrueba(), child: const CotizappMobileApp()));
    await tester.pumpAndSettle();
    expect(_logo(horizontal: true, sobreOscuro: true), findsOneWidget);

    await tester.enterText(find.byKey(const Key('login-correo')), 'compras@elfogon.test');
    await tester.enterText(find.byKey(const Key('login-clave')), 'Cotizapp.2026');
    await tester.tap(find.widgetWithText(FilledButton, 'Ingresar'));
    await tester.pumpAndSettle();
    expect(_logo(horizontal: false, sobreOscuro: true), findsOneWidget);

    await tester.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text('Cuenta')));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(_logo(horizontal: true, sobreOscuro: false), 200);
    expect(_logo(horizontal: true, sobreOscuro: false), findsOneWidget);
  });
}
