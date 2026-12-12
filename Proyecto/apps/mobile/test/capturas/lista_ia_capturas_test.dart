import 'dart:io';
import 'dart:ui' as ui;

import 'package:cotizapp_mobile/core/app.dart';
import 'package:cotizapp_mobile/core/fake/fake_providers.dart';
import 'package:cotizapp_mobile/features/ofertas/domain/lista_ia.dart';
import 'package:cotizapp_mobile/features/ofertas/presentation/lista_ia_providers.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import '../features/ofertas/lista_ia_flujo_test.dart' show SelectorDePrueba, fila;
import '../helpers/pruebas.dart';

// Capturas PNG del flujo "Cargar lista con IA" (modo fake), para la
// documentación y la presentación, sin emulador. No corre por defecto:
//
//   flutter test test/capturas --dart-define=CAPTURAS=/ruta/de/salida \
//     [--dart-define=FOTO_LISTA=/ruta/lista-precios-ejemplo.png]
//
// Carga Manrope (assets de la app) y los íconos de Material del SDK de
// Flutter, que flutter test no carga solo.
const _salida = String.fromEnvironment('CAPTURAS');
const _foto = String.fromEnvironment('FOTO_LISTA');

Future<void> _cargarFuentes() async {
  final manrope = FontLoader('Manrope');
  for (final peso in ['Regular', 'Medium', 'SemiBold', 'Bold', 'ExtraBold']) {
    manrope.addFont(rootBundle.load('assets/fonts/manrope/Manrope-$peso.ttf'));
  }
  await manrope.load();
  // flutter_tester vive en <flutter>/bin/cache/artifacts/engine/<plataforma>/.
  final artefactos = File(Platform.resolvedExecutable).parent.parent.parent.path;
  final iconos = File('$artefactos/material_fonts/MaterialIcons-Regular.otf');
  if (iconos.existsSync()) {
    final l = FontLoader('MaterialIcons')..addFont(Future.value(ByteData.sublistView(iconos.readAsBytesSync())));
    await l.load();
  }
}

void main() {
  testWidgets('capturas del flujo', (tester) async {
    await tester.runAsync(_cargarFuentes);
    usarPantallaDeTelefono(tester);
    final bytes = _foto.isNotEmpty && File(_foto).existsSync()
        ? File(_foto).readAsBytesSync()
        : Uint8List.fromList([0xff, 0xd8, 0xff, 0xe0, ...List.filled(64, 0)]);
    final archivo = ArchivoListaIA(
        nombre: 'lista-precios.${_foto.endsWith('.png') ? 'png' : 'jpg'}',
        bytes: bytes,
        tipo: TipoArchivoListaIA.deBytes(bytes) ?? TipoArchivoListaIA.jpeg);
    const marco = Key('captura');
    await tester.pumpWidget(RepaintBoundary(
      key: marco,
      child: ProviderScope(overrides: [
        ...overridesDePrueba(),
        latenciaFakeProvider.overrideWithValue(Duration.zero),
        selectorArchivoListaIAProvider.overrideWithValue(SelectorDePrueba(archivo)),
      ], child: const CotizappMobileApp()),
    ));
    await tester.pumpAndSettle();

    var n = 0;
    Future<void> capturar(String nombre) async {
      await tester.pumpAndSettle();
      // Las imágenes (la foto de la lista) se decodifican fuera del reloj falso.
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 300)));
      await tester.pumpAndSettle();
      final boundary = tester.renderObject<RenderRepaintBoundary>(find.byKey(marco));
      final imagen = await tester.runAsync(() => boundary.toImage(pixelRatio: 2.625));
      final png = await tester.runAsync(() => imagen!.toByteData(format: ui.ImageByteFormat.png));
      n++;
      File('$_salida/${n.toString().padLeft(2, '0')}-$nombre.png')
        ..createSync(recursive: true)
        ..writeAsBytesSync(png!.buffer.asUint8List());
    }

    await tester.tap(find.text('Distribuidor'));
    await tester.pumpAndSettle();
    await tester.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text('Ofertas')));
    await capturar('mis-ofertas-con-boton');

    await tester.tap(find.byKey(const Key('ofertas-lista-ia')));
    await capturar('opciones');

    await tester.tap(find.byKey(const Key('lista-ia-camara')));
    await capturar('foto-elegida');

    await tester.tap(find.byKey(const Key('lista-ia-leer')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pumpAndSettle();
    await capturar('simulacion');

    final lista =
        find.descendant(of: find.byKey(const Key('lista-ia-revision')), matching: find.byType(Scrollable)).first;
    await tester.scrollUntilVisible(fila(4), 300, scrollable: lista);
    await tester.tap(find.descendant(of: fila(4), matching: find.byType(Checkbox)));
    await tester.scrollUntilVisible(fila(6), 300, scrollable: lista);
    await capturar('simulacion-fila-desmarcada-y-no-encontrada');

    await tester.tap(find.byKey(const Key('lista-ia-aplicar')));
    await capturar('aplicada');
    final aplicada =
        find.descendant(of: find.byKey(const Key('lista-ia-aplicada')), matching: find.byType(Scrollable)).first;
    await tester.scrollUntilVisible(find.byKey(const ValueKey('lista-ia-aplicada-5')), 300, scrollable: aplicada);
    await capturar('aplicada-detalle');
    await tester.scrollUntilVisible(find.byKey(const Key('lista-ia-ver-ofertas')), -300, scrollable: aplicada);
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('lista-ia-ver-ofertas')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('ofertas-buscar')), 'mozzarella');
    await capturar('mis-ofertas-con-la-nueva');
  }, skip: _salida.isEmpty);
}
