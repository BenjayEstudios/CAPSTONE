import 'package:cotizapp_mobile/features/ofertas/presentation/mis_ofertas_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/pruebas.dart' show tocarCerrarSesion;
import '../carro/carro_flujo_test.dart' show entrarComo, irA;

// Tarjeta de una oferta por el nombre del producto (la lista se construye a
// demanda: se desplaza hasta encontrarla).
Future<Finder> tarjeta(WidgetTester tester, String producto) async {
  final nombre = find.text(producto);
  if (nombre.evaluate().isEmpty) {
    await tester.scrollUntilVisible(nombre, 300,
        scrollable: find.descendant(of: find.byKey(const Key('ofertas-lista')), matching: find.byType(Scrollable)).first);
  }
  return find.ancestor(of: nombre, matching: find.byType(TarjetaOferta));
}

// La lista es perezosa: los chips de arriba no existen si se bajó hasta el final.
Future<void> verArriba(WidgetTester tester, String texto) => tester.scrollUntilVisible(find.text(texto), -300,
    scrollable: find.descendant(of: find.byKey(const Key('ofertas-lista')), matching: find.byType(Scrollable)).first);

Future<void> tocarEn(WidgetTester tester, Finder tarjeta, String boton) async {
  final b = find.descendant(of: tarjeta, matching: find.text(boton));
  await tester.ensureVisible(b);
  await tester.pumpAndSettle();
  await tester.tap(b);
  await tester.pumpAndSettle();
}

Future<void> confirmar(WidgetTester tester, String accion) async {
  await tester.tap(find.descendant(of: find.byType(AlertDialog), matching: find.text(accion)));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('la pestaña Ofertas lista las ofertas con precio por caja, cupo, filtro y búsqueda', (tester) async {
    await entrarComo(tester, 'Distribuidor');
    await irA(tester, 'Ofertas');

    expect(find.text('Mis ofertas'), findsOneWidget);
    // Los guantes de nitrilo vienen pausados: catálogo solo de alimentos (KAN-222).
    expect(find.text('Todas (13)'), findsOneWidget);
    expect(find.text('Publicadas (12)'), findsOneWidget);
    expect(find.text('Pausadas (1)'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('ofertas-buscar')), 'aceite vegetal');
    await tester.pumpAndSettle();
    expect(find.byType(TarjetaOferta), findsOneWidget);
    final aceite = find.byType(TarjetaOferta);
    expect(find.descendant(of: aceite, matching: find.text('Aceite vegetal maravilla')), findsOneWidget);
    expect(find.descendant(of: aceite, matching: find.text('Bidón 5 L · ACE-0001')), findsOneWidget);
    expect(find.descendant(of: aceite, matching: find.text(r'$49.960')), findsOneWidget);
    expect(find.descendant(of: aceite, matching: find.text(r'4 un. · $12.490 c/u')), findsOneWidget);
    expect(find.descendant(of: aceite, matching: find.text('40 cajas')), findsOneWidget);
    expect(find.descendant(of: aceite, matching: find.text('Publicada')), findsOneWidget);

    await tester.enterText(find.byKey(const Key('ofertas-buscar')), 'nada parecido');
    await tester.pumpAndSettle();
    expect(find.text('Ninguna oferta coincide'), findsOneWidget);

    await tester.tap(find.byTooltip('Borrar búsqueda'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Pausadas (1)'));
    await tester.pumpAndSettle();
    expect(find.byType(TarjetaOferta), findsOneWidget);
    final guantes = find.byType(TarjetaOferta);
    expect(find.descendant(of: guantes, matching: find.text('Guantes de nitrilo talla M')), findsOneWidget);
    expect(find.descendant(of: guantes, matching: find.text('Pausada')), findsOneWidget);

    // Con el filtro Pausadas, una búsqueda que solo calza con publicadas no trae nada.
    await tester.enterText(find.byKey(const Key('ofertas-buscar')), 'aceite vegetal');
    await tester.pumpAndSettle();
    expect(find.text('Ninguna oferta coincide'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('pausar y reanudar con un toque, con confirmación y aviso', (tester) async {
    await entrarComo(tester, 'Distribuidor');
    await irA(tester, 'Ofertas');

    // El aceite es la última de la lista: se llega desplazándose.
    var aceite = await tarjeta(tester, 'Aceite vegetal maravilla');
    await tocarEn(tester, aceite, 'Pausar');
    expect(find.text('¿Pausar Aceite vegetal maravilla?'), findsOneWidget);
    expect(find.text('Deja de mostrarse a los compradores hasta que la reanudes. Los pedidos ya pagados no cambian.'),
        findsOneWidget);
    // Cancelar no cambia nada.
    await tester.tap(find.text('Cancelar'));
    await tester.pumpAndSettle();
    expect(find.descendant(of: aceite, matching: find.text('Publicada')), findsOneWidget);

    await tocarEn(tester, aceite, 'Pausar');
    await confirmar(tester, 'Pausar');
    expect(find.text('Aceite vegetal maravilla quedó pausada: ya no se muestra a los compradores.'), findsOneWidget);
    expect(find.descendant(of: aceite, matching: find.text('Pausada')), findsOneWidget);

    // Con el filtro Pausadas queda junto a los guantes (pausados desde el
    // seed, KAN-222).
    await verArriba(tester, 'Pausadas (2)');
    await tester.tap(find.text('Pausadas (2)'));
    await tester.pumpAndSettle();
    expect(find.byType(TarjetaOferta), findsNWidgets(2));
    expect(find.text('Guantes de nitrilo talla M'), findsOneWidget);
    expect(find.text('Aceite vegetal maravilla'), findsOneWidget);
    // Se acota con la búsqueda para dejarla sola, arriba (el aviso de abajo
    // tapa la segunda tarjeta).
    await tester.enterText(find.byKey(const Key('ofertas-buscar')), 'aceite vegetal');
    await tester.pumpAndSettle();
    expect(find.byType(TarjetaOferta), findsOneWidget);
    aceite = find.byType(TarjetaOferta);

    await tocarEn(tester, aceite, 'Reanudar');
    expect(find.text('¿Reanudar Aceite vegetal maravilla?'), findsOneWidget);
    expect(find.text(r'Se muestra a los compradores a $49.960 por caja (4 un.) · $12.490 c/u, cupo: 40 cajas.'),
        findsOneWidget);
    await confirmar(tester, 'Reanudar');
    expect(find.text('Aceite vegetal maravilla está publicada otra vez.'), findsOneWidget);
    expect(find.text('Pausadas (1)'), findsOneWidget);
    expect(find.text('Publicadas (12)'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('pausar en la app saca la oferta de la ficha que ve el comprador', (tester) async {
    await entrarComo(tester, 'Distribuidor');
    await irA(tester, 'Ofertas');
    await tocarEn(tester, await tarjeta(tester, 'Aceite vegetal maravilla'), 'Pausar');
    await confirmar(tester, 'Pausar');

    await irA(tester, 'Cuenta');
    await tocarCerrarSesion(tester);
    await tester.tap(find.text('Comprador'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Abarrotes'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Aceite vegetal maravilla'));
    await tester.pumpAndSettle();
    expect(find.text('Valle Central Mayorista'), findsWidgets);
    expect(find.text('Los Andes Food Service'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('editar cupo (sin cifra y número) y precio por caja, con validación y error del tope', (tester) async {
    await entrarComo(tester, 'Distribuidor');
    await irA(tester, 'Ofertas');
    await tester.enterText(find.byKey(const Key('ofertas-buscar')), 'aceite vegetal');
    await tester.pumpAndSettle();

    final aceite = find.byType(TarjetaOferta);
    await tocarEn(tester, aceite, 'Editar');
    expect(find.text(r'$12.490 c/u (caja de 4) · máximo para publicar $67.548'), findsOneWidget);

    // Sin cifra.
    await tester.tap(find.byKey(const Key('editar-sin-cifra')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Guardar'));
    await tester.pumpAndSettle();
    expect(find.text('Guardado: Aceite vegetal maravilla.'), findsOneWidget);
    expect(find.descendant(of: aceite, matching: find.text('Sin cifra')), findsOneWidget);

    // Volver a una cifra: vacío no se acepta.
    await tocarEn(tester, aceite, 'Editar');
    await tester.tap(find.byKey(const Key('editar-sin-cifra')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Guardar'));
    await tester.pumpAndSettle();
    expect(find.text('Ingresa las cajas o marca "Sin cifra".'), findsOneWidget);
    await tester.enterText(find.byKey(const Key('editar-cupo')), '12');
    await tester.enterText(find.byKey(const Key('editar-precio')), '52000');
    await tester.pumpAndSettle();
    expect(find.text(r'$13.000 c/u (caja de 4) · máximo para publicar $67.548'), findsOneWidget);
    await tester.tap(find.text('Guardar'));
    await tester.pumpAndSettle();
    expect(find.descendant(of: aceite, matching: find.text('12 cajas')), findsOneWidget);
    expect(find.descendant(of: aceite, matching: find.text(r'$52.000')), findsOneWidget);

    // Sobre el tope: lo frena la app antes de llamar a la API.
    await tocarEn(tester, aceite, 'Editar');
    await tester.enterText(find.byKey(const Key('editar-precio')), '70000');
    await tester.tap(find.text('Guardar'));
    await tester.pumpAndSettle();
    expect(find.text(r'Supera el tope de publicación de la ficha: máximo $67.548 por caja.'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('cupo 0 en una publicada avisa que no se puede pedir', (tester) async {
    await entrarComo(tester, 'Distribuidor');
    await irA(tester, 'Ofertas');
    await tester.enterText(find.byKey(const Key('ofertas-buscar')), 'leche');
    await tester.pumpAndSettle();
    await tocarEn(tester, find.byType(TarjetaOferta), 'Editar');
    await tester.enterText(find.byKey(const Key('editar-cupo')), '0');
    await tester.tap(find.text('Guardar'));
    await tester.pumpAndSettle();
    expect(find.text('Sin cupo (0 cajas)'), findsOneWidget);
    expect(find.textContaining('Sin cupo: los compradores no la ven'), findsOneWidget);
  });

  testWidgets('Reseñas se abre desde el Resumen y vuelve con Atrás', (tester) async {
    await entrarComo(tester, 'Distribuidor');
    await tester.tap(find.widgetWithText(TextButton, 'Reseñas'));
    await tester.pumpAndSettle();
    expect(find.text('6 calificaciones'), findsOneWidget);
    await tester.tap(find.byType(BackButton));
    await tester.pumpAndSettle();
    expect(find.text('Resumen'), findsWidgets);
  });
}
