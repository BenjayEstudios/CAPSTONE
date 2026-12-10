import 'dart:io';

import 'package:cotizapp_mobile/core/app.dart';
import 'package:cotizapp_mobile/core/config/app_config.dart';
import 'package:cotizapp_mobile/core/error/failure.dart';
import 'package:cotizapp_mobile/core/network/api_client.dart';
import 'package:cotizapp_mobile/features/auth/presentation/auth_providers.dart';
import 'package:cotizapp_mobile/features/ofertas/data/ofertas_remote_datasource.dart';
import 'package:cotizapp_mobile/features/ofertas/data/ofertas_repository_impl.dart';
import 'package:cotizapp_mobile/features/ofertas/domain/oferta_proveedor.dart';
import 'package:cotizapp_mobile/features/ofertas/presentation/acciones_oferta.dart';
import 'package:cotizapp_mobile/features/ofertas/presentation/mis_ofertas_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import '../helpers/pruebas.dart';

// Ofertas del proveedor (KAN-229) contra un backend LOCAL de verdad, con el
// seed recién cargado. No corre por defecto; para correrlo:
//
//   flutter test test/integracion --dart-define=API_LOCAL=http://127.0.0.1:8129
//
// Nunca apuntarlo a QA ni a una base compartida: pausa y edita la oferta 1
// (aceite de Los Andes) y la deja como estaba al terminar.
const apiLocal = String.fromEnvironment('API_LOCAL');
const _skip = apiLocal == '' ? 'Solo con --dart-define=API_LOCAL=<backend local sembrado>' : null;

Future<ApiClient> sesionLosAndes() async {
  final anonimo = ApiClient(baseUrl: apiLocal);
  final login = await anonimo.post('/auth/login', body: {'email': 'ventas@losandes.test', 'clave': 'Cotizapp.2026'});
  final token = (login as Map)['token'] as String;
  return ApiClient(baseUrl: apiLocal, leerToken: () => token);
}

void main() {
  // flutter test reemplaza HttpClient por uno que responde 400 a todo; acá
  // se quiere la red de verdad.
  setUp(() => HttpOverrides.global = null);

  test('repositorio: listar, pausar, reanudar, cupo y tope contra la API', () async {
    final repo = OfertasRepositoryImpl(OfertasRemoteDatasource(await sesionLosAndes()));

    final todas = await repo.listar();
    expect(todas.total, 13);
    final aceite = todas.items.firstWhere((o) => o.id == 1);
    expect(aceite.nombreProducto, 'Aceite vegetal maravilla');
    expect(aceite.precioCaja, 49960);
    expect(aceite.precioMaximoPorCaja, 67548);

    try {
      expect((await repo.actualizar(1, const CambiosOferta.estado(EstadoOferta.pausada))).oferta.estado,
          EstadoOferta.pausada);
      expect((await repo.listar(estado: EstadoOferta.pausada, texto: 'aceite')).items.single.id, 1);
      expect((await repo.actualizar(1, const CambiosOferta.estado(EstadoOferta.publicada))).oferta.estado,
          EstadoOferta.publicada);

      expect((await repo.actualizar(1, const CambiosOferta(cambiaCupo: true))).oferta.sinCifra, isTrue);
      expect((await repo.actualizar(1, const CambiosOferta(cambiaCupo: true, cajasDisponibles: 7))).oferta.cajasDisponibles,
          7);

      try {
        await repo.actualizar(1, const CambiosOferta(precioCaja: 70000));
        fail('debía rechazar el precio sobre el tope');
      } on ValidationFailure catch (f) {
        expect(f.code, 'PRECIO_SOBRE_TOPE');
        expect(mensajeErrorOferta(f), r'Ese precio supera el tope de publicación de la ficha: máximo $67.548 por caja.');
      }
      await expectLater(repo.actualizar(9, const CambiosOferta.estado(EstadoOferta.pausada)),
          throwsA(isA<NotFoundFailure>()));
    } finally {
      await repo.actualizar(1,
          const CambiosOferta(precioCaja: 49960, cambiaCupo: true, cajasDisponibles: 40, estado: EstadoOferta.publicada));
    }
  }, skip: _skip);

  // La app completa (login real, pestaña Ofertas, pausar y reanudar) contra
  // la API. El HTTP real corre fuera del reloj falso de testWidgets.
  testWidgets('la app pausa y reanuda contra la API', (tester) async {
    usarPantallaDeTelefono(tester);
    Future<void> esperarRed() async {
      for (var i = 0; i < 6; i++) {
        await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 150)));
        await tester.pump(const Duration(milliseconds: 50));
      }
      // Animaciones (diálogo, SnackBar que reemplaza al anterior).
      await tester.pump(const Duration(seconds: 1));
    }

    await tester.pumpWidget(ProviderScope(
      overrides: [
        appConfigProvider.overrideWithValue(const AppConfig(apiUrl: apiLocal, usarFakes: false)),
        sesionLocalDatasourceProvider.overrideWithValue(SesionEnMemoria()),
      ],
      child: const CotizappMobileApp(),
    ));
    await esperarRed();
    await tester.enterText(find.byKey(const Key('login-correo')), 'ventas@losandes.test');
    await tester.enterText(find.byKey(const Key('login-clave')), 'Cotizapp.2026');
    await tester.tap(find.widgetWithText(FilledButton, 'Ingresar'));
    await esperarRed();

    await tester.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text('Ofertas')));
    await esperarRed();
    expect(find.text('Todas (13)'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('ofertas-buscar')), 'aceite vegetal');
    await tester.pump();
    final aceite = find.byType(TarjetaOferta);
    expect(find.descendant(of: aceite, matching: find.text('40 cajas')), findsOneWidget);

    await tester.tap(find.descendant(of: aceite, matching: find.text('Pausar')));
    await tester.pump(const Duration(milliseconds: 300));
    await tester.tap(find.descendant(of: find.byType(AlertDialog), matching: find.text('Pausar')));
    await esperarRed();
    expect(find.text('Aceite vegetal maravilla quedó pausada: ya no se muestra a los compradores.'), findsOneWidget);
    expect(find.descendant(of: aceite, matching: find.text('Pausada')), findsOneWidget);

    await tester.tap(find.descendant(of: aceite, matching: find.text('Reanudar')));
    await tester.pump(const Duration(milliseconds: 300));
    await tester.tap(find.descendant(of: find.byType(AlertDialog), matching: find.text('Reanudar')));
    await esperarRed();
    expect(find.text('Aceite vegetal maravilla está publicada otra vez.'), findsOneWidget);
    expect(find.descendant(of: aceite, matching: find.text('Publicada')), findsOneWidget);
    // Deja vencer el SnackBar antes de cerrar.
    await tester.pump(const Duration(seconds: 5));
  }, skip: _skip != null);
}
