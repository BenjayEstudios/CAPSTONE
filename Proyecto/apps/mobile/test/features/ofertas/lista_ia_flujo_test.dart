import 'dart:typed_data';

import 'package:cotizapp_mobile/core/app.dart';
import 'package:cotizapp_mobile/core/config/app_config.dart';
import 'package:cotizapp_mobile/core/fake/fake_providers.dart';
import 'package:cotizapp_mobile/core/network/api_client.dart';
import 'package:cotizapp_mobile/core/theme/app_theme.dart';
import 'package:cotizapp_mobile/core/widgets/cargando.dart';
import 'package:cotizapp_mobile/features/ofertas/data/ofertas_remote_datasource.dart';
import 'package:cotizapp_mobile/features/ofertas/domain/lista_ia.dart';
import 'package:cotizapp_mobile/features/ofertas/presentation/cargar_lista_ia_page.dart';
import 'package:cotizapp_mobile/features/ofertas/presentation/lista_ia_providers.dart';
import 'package:cotizapp_mobile/features/ofertas/presentation/mis_ofertas_page.dart';
import 'package:cotizapp_mobile/features/ofertas/presentation/ofertas_providers.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/api_simulada.dart';
import '../../helpers/pruebas.dart';
import '../carro/carro_flujo_test.dart' show irA;
import 'lista_ia_test.dart' show fotoJpeg;

// image_picker y file_picker son plugins nativos: en los tests, el selector
// devuelve lo que se le diga (o null, como si el usuario cancelara).
class SelectorDePrueba implements SelectorArchivoListaIA {
  SelectorDePrueba([this.archivo]);

  ArchivoListaIA? archivo;
  Object? falla;
  final pedidos = <FuenteListaIA>[];

  @override
  Future<ArchivoListaIA?> elegir(FuenteListaIA fuente) async {
    pedidos.add(fuente);
    if (falla != null) throw falla!;
    return archivo;
  }
}

ArchivoListaIA fotoDePrueba([Uint8List? bytes]) =>
    ArchivoListaIA(nombre: 'lista-precios.jpg', bytes: bytes ?? fotoJpeg, tipo: TipoArchivoListaIA.jpeg);

Future<SelectorDePrueba> entrarAOfertas(WidgetTester tester,
    {ArchivoListaIA? archivo, Duration latencia = Duration.zero}) async {
  usarPantallaDeTelefono(tester);
  final selector = SelectorDePrueba(archivo ?? fotoDePrueba());
  await tester.pumpWidget(ProviderScope(overrides: [
    ...overridesDePrueba(),
    latenciaFakeProvider.overrideWithValue(latencia),
    selectorArchivoListaIAProvider.overrideWithValue(selector),
  ], child: const CotizappMobileApp()));
  await tester.pumpAndSettle();
  await tester.tap(find.text('Distribuidor'));
  await tester.pumpAndSettle();
  await irA(tester, 'Ofertas');
  return selector;
}

Future<void> elegirOpcion(WidgetTester tester, FuenteListaIA fuente) async {
  await tester.tap(find.byKey(const Key('ofertas-lista-ia')));
  await tester.pumpAndSettle();
  await tester.tap(find.byKey(Key('lista-ia-${fuente.name}')));
  await tester.pumpAndSettle();
}

Finder fila(int n) => find.byKey(ValueKey('lista-ia-fila-$n'));

Future<void> verFila(WidgetTester tester, int n) async {
  await tester.scrollUntilVisible(fila(n), 300,
      scrollable:
          find.descendant(of: find.byKey(const Key('lista-ia-revision')), matching: find.byType(Scrollable)).first);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('sacar foto, revisar la simulación, desmarcar una fila, aplicar y ver Mis ofertas actualizada',
      (tester) async {
    final selector = await entrarAOfertas(tester);
    expect(find.text('Todas (13)'), findsOneWidget);
    expect(find.text('Cargar lista con IA'), findsOneWidget);

    // Las cuatro opciones.
    await tester.tap(find.byKey(const Key('ofertas-lista-ia')));
    await tester.pumpAndSettle();
    for (final t in ['Sacar foto', 'Elegir de la galería', 'Elegir PDF', 'Pegar texto']) {
      expect(find.text(t), findsOneWidget);
    }
    await tester.tap(find.text('Sacar foto'));
    await tester.pumpAndSettle();
    expect(selector.pedidos, [FuenteListaIA.camara]);

    // La foto elegida, antes de leerla.
    expect(find.byType(CargarListaIAPage), findsOneWidget);
    expect(find.text('Foto de la lista'), findsOneWidget);
    expect(find.text('lista-precios.jpg'), findsOneWidget);
    await tester.tap(find.byKey(const Key('lista-ia-leer')));
    await tester.pumpAndSettle();

    // Simulación: lo leído, el producto con su confianza en texto y qué pasa.
    expect(find.textContaining('Simulación: todavía no se guardó nada'), findsOneWidget);
    final aceite = fila(1);
    expect(find.descendant(of: aceite, matching: find.text('Aceite vegetal maravilla · Belmont · Bidón 5 L')),
        findsOneWidget);
    expect(find.descendant(of: aceite, matching: find.text(r'$48.960 la caja · 4 un. · 35 cajas')), findsOneWidget);
    expect(find.descendant(of: aceite, matching: find.text('Confianza alta')), findsOneWidget);
    expect(find.descendant(of: aceite, matching: find.text('Se actualiza')), findsOneWidget);
    expect(
        find.descendant(of: aceite, matching: find.text(r'Precio $49.960 → $48.960 · Cajas 40 → 35')), findsOneWidget);
    expect(find.text('Aplicar 5 filas'), findsOneWidget);

    await verFila(tester, 5);
    expect(find.descendant(of: fila(5), matching: find.text('Confianza media')), findsOneWidget);
    expect(find.descendant(of: fila(5), matching: find.text('Se crea')), findsOneWidget);
    await verFila(tester, 6);
    expect(find.descendant(of: fila(6), matching: find.text('No encontrado')), findsOneWidget);
    expect(find.descendant(of: fila(6), matching: find.text('Sin producto parecido en el catálogo')), findsOneWidget);
    expect(find.descendant(of: fila(6), matching: find.byType(Checkbox)), findsNothing);

    // "Esta no la quiero publicar todavía": la crema (fila 4).
    await verFila(tester, 4);
    await tester.tap(find.descendant(of: fila(4), matching: find.byType(Checkbox)));
    await tester.pumpAndSettle();
    expect(find.text('Aplicar 4 filas'), findsOneWidget);

    await tester.tap(find.byKey(const Key('lista-ia-aplicar')));
    await tester.pumpAndSettle();
    expect(find.text('Lista aplicada: 1 oferta creada y 3 actualizadas. 2 filas omitidas.'), findsOneWidget);
    final aplicada =
        find.descendant(of: find.byKey(const Key('lista-ia-aplicada')), matching: find.byType(Scrollable)).first;
    await tester.scrollUntilVisible(find.byKey(const ValueKey('lista-ia-aplicada-1')), 300, scrollable: aplicada);
    await tester.pumpAndSettle();
    expect(find.descendant(of: find.byKey(const ValueKey('lista-ia-aplicada-1')), matching: find.text('Actualizada')),
        findsOneWidget);
    await tester.scrollUntilVisible(find.byKey(const ValueKey('lista-ia-aplicada-5')), 300, scrollable: aplicada);
    await tester.pumpAndSettle();
    expect(find.descendant(of: find.byKey(const ValueKey('lista-ia-aplicada-5')), matching: find.text('Creada')),
        findsOneWidget);
    await tester.scrollUntilVisible(find.byKey(const Key('lista-ia-ver-ofertas')), -300, scrollable: aplicada);
    await tester.pumpAndSettle();

    // Mis ofertas se recargó: la mozzarella es nueva y el aceite tiene el precio nuevo.
    await tester.tap(find.byKey(const Key('lista-ia-ver-ofertas')));
    await tester.pumpAndSettle();
    expect(find.byType(MisOfertasPage), findsOneWidget);
    expect(find.text('Todas (14)'), findsOneWidget);
    await tester.enterText(find.byKey(const Key('ofertas-buscar')), 'aceite vegetal');
    await tester.pumpAndSettle();
    expect(find.descendant(of: find.byType(TarjetaOferta), matching: find.text(r'$48.960')), findsOneWidget);
    expect(find.descendant(of: find.byType(TarjetaOferta), matching: find.text('35 cajas')), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('pegar texto: lee sin IA en el fake y propone solo lo que se puede aplicar', (tester) async {
    await entrarAOfertas(tester);
    await elegirOpcion(tester, FuenteListaIA.texto);
    final leer = find.byKey(const Key('lista-ia-leer'));
    expect(tester.widget<FilledButton>(leer).onPressed, isNull);

    await tester.enterText(
        find.byKey(const Key('lista-ia-texto')), 'Leche entera | Colún | Caja 1 L | 12.990 | 12 | 50');
    await tester.pumpAndSettle();
    await tester.tap(leer);
    await tester.pumpAndSettle();
    expect(find.descendant(of: fila(1), matching: find.text('Se actualiza')), findsOneWidget);
    expect(find.text('Aplicar 1 fila'), findsOneWidget);
    expect(find.text('Leída sin IA real (modo de prueba).'), findsOneWidget);

    // Desmarcar todas deja el botón deshabilitado.
    await tester.tap(find.text('Desmarcar todas'));
    await tester.pumpAndSettle();
    expect(tester.widget<FilledButton>(find.byKey(const Key('lista-ia-aplicar'))).onPressed, isNull);
    expect(tester.takeException(), isNull);
  });

  testWidgets('mientras la IA lee hay una sola carga, la del isotipo', (tester) async {
    await entrarAOfertas(tester, latencia: const Duration(milliseconds: 100));
    await elegirOpcion(tester, FuenteListaIA.galeria);
    await tester.tap(find.byKey(const Key('lista-ia-leer')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 200));
    expect(find.byType(CargandoCotizapp), findsOneWidget);
    expect(find.byType(CircularProgressIndicator), findsNothing);
    expect(find.textContaining('Leyendo tu lista con IA'), findsOneWidget);
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpAndSettle();
    expect(find.text('Aplicar 5 filas'), findsOneWidget);
  });

  testWidgets('cancelar la cámara no abre la pantalla; una foto de más de 5 MB no se sube', (tester) async {
    final selector = await entrarAOfertas(tester);
    selector.archivo = null;
    await elegirOpcion(tester, FuenteListaIA.camara);
    expect(find.byType(CargarListaIAPage), findsNothing);

    selector.falla = const SeleccionArchivoFallida('Cotizapp no tiene permiso para usar la cámara o tus fotos.');
    await elegirOpcion(tester, FuenteListaIA.camara);
    expect(find.text('Cotizapp no tiene permiso para usar la cámara o tus fotos.'), findsOneWidget);
    expect(find.byType(CargarListaIAPage), findsNothing);
    ScaffoldMessenger.of(tester.element(find.byType(MisOfertasPage))).clearSnackBars();
    await tester.pumpAndSettle();

    selector
      ..falla = null
      ..archivo = fotoDePrueba(Uint8List.fromList([...fotoJpeg, ...List.filled(maxBytesListaIA, 0)]));
    await elegirOpcion(tester, FuenteListaIA.galeria);
    expect(find.text(mensajeArchivoGrande), findsOneWidget);
    expect(tester.widget<FilledButton>(find.byKey(const Key('lista-ia-leer'))).onPressed, isNull);
    expect(tester.takeException(), isNull);
  });

  // La pantalla sola contra la API simulada, para los errores del backend.
  Future<void> abrirConApi(WidgetTester tester, Map<String, (int, Object?)> rutas) async {
    usarPantallaDeTelefono(tester);
    final api = ApiSimulada(rutas);
    await tester.pumpWidget(ProviderScope(
      overrides: [
        appConfigProvider.overrideWithValue(const AppConfig(apiUrl: 'http://api.test', usarFakes: false)),
        apiClientProvider.overrideWithValue(api.cliente()),
        ofertasDatasourceProvider.overrideWithValue(OfertasRemoteDatasource(api.cliente())),
      ],
      child: MaterialApp(theme: appTheme, home: CargarListaIAPage(inicial: fotoDePrueba())),
    ));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('lista-ia-leer')));
    await tester.pumpAndSettle();
  }

  Map<String, dynamic> error(String code, String message) => {
        'error': {'code': code, 'message': message}
      };

  testWidgets('sin IA configurada (503) lo dice y se puede reintentar', (tester) async {
    await abrirConApi(tester, {
      'POST /ofertas/importar-ia': (
        503,
        error('IA_NO_CONFIGURADA', 'La carga con IA no esta configurada en este entorno')
      ),
    });
    expect(find.text(mensajeIANoConfigurada), findsOneWidget);
    // La foto sigue elegida: se puede volver a intentar o elegir otra.
    expect(find.text('Foto de la lista'), findsOneWidget);
    expect(tester.widget<FilledButton>(find.byKey(const Key('lista-ia-leer'))).onPressed, isNotNull);
  });

  testWidgets('límite de lecturas (429) y foto ilegible (422)', (tester) async {
    await abrirConApi(tester, {'POST /ofertas/importar-ia': (429, error('RATE_LIMIT', 'Demasiadas solicitudes'))});
    expect(find.textContaining('límite de lecturas con IA'), findsOneWidget);

    await abrirConApi(tester, {'POST /ofertas/importar-ia': (422, error('LISTA_SIN_FILAS', 'No se encontraron'))});
    expect(find.text(mensajeListaIlegible), findsOneWidget);
  });

  testWidgets('la revisión cabe en un teléfono chico con la letra grande', (tester) async {
    tester.view.physicalSize = const Size(360 * 3, 640 * 3);
    tester.view.devicePixelRatio = 3;
    tester.platformDispatcher.textScaleFactorTestValue = 1.3;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    await tester.pumpWidget(ProviderScope(
      overrides: [
        ...overridesDePrueba(),
        selectorArchivoListaIAProvider.overrideWithValue(SelectorDePrueba(fotoDePrueba()))
      ],
      child: const CotizappMobileApp(),
    ));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Distribuidor'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Distribuidor'));
    await tester.pumpAndSettle();
    await irA(tester, 'Ofertas');
    await elegirOpcion(tester, FuenteListaIA.camara);
    expect(tester.takeException(), isNull);
    await tester.tap(find.byKey(const Key('lista-ia-leer')));
    await tester.pumpAndSettle();
    for (final n in [3, 6]) {
      await verFila(tester, n);
      expect(tester.takeException(), isNull);
    }
  });
}
