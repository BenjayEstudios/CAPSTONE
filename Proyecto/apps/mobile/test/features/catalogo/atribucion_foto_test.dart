import 'package:cotizapp_mobile/features/catalogo/data/catalogo_json.dart';
import 'package:cotizapp_mobile/features/catalogo/domain/producto.dart';
import 'package:cotizapp_mobile/features/catalogo/presentation/widgets/atribucion_foto.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

// KAN-222: atribución de la foto en la ficha. Solo se ve cuando la licencia la
// exige (trae licenciaUrl, las CC BY-SA de Open Food Facts), igual que en la
// web: las fotos referenciales (Jumbo.cl, Unsplash) y las propias no muestran
// nada.
void main() {
  const off = {
    'fuente': 'Open Food Facts',
    'autor': 'contribuidor-off',
    'licencia': 'CC BY-SA 3.0',
    'licenciaUrl': 'https://creativecommons.org/licenses/by-sa/3.0/deed.es',
    'urlFuente': 'https://world.openfoodfacts.org/product/7801234567890',
  };
  const jumbo = {
    'fuente': 'Jumbo.cl',
    'autor': 'Jumbo.cl',
    'licencia': 'Imagen referencial, solo demo',
    'urlFuente': 'https://www.jumbo.cl/aceite-vegetal-belmont-1-l-0-colesterol/p',
  };
  const unsplash = {
    'fuente': 'Unsplash',
    'autor': 'John Vid',
    'licencia': 'Licencia Unsplash',
    'urlFuente': 'https://unsplash.com/photos/an-avocado-cut-in-half-on-a-white-surface-G2dOfCLm4OA',
  };

  Map<String, dynamic> ficha([Object? atribucion]) => {
        'id': 1,
        'sku': 'ACE-1',
        'nombre': 'Aceite',
        'marca': null,
        'formato': null,
        'contenido': 5,
        'unidad': 'L',
        'descripcion': null,
        'imagenUrl': 'https://cotizapp.test/uploads/productos/1/a.jpg',
        if (atribucion != null) 'imagenAtribucion': atribucion,
        'categoria': {'id': 8, 'nombre': 'Aceites', 'padre': null},
        'precioReferencia': 1000,
        'ofertas': <Object>[],
      };

  test('la ficha lee imagenAtribucion; sin el campo (API antigua o foto propia) queda null', () {
    final a = productoDetalleDesdeJson(ficha(off)).atribucionImagen!;
    expect(a.fuente, 'Open Food Facts');
    expect(a.urlFuente, off['urlFuente']);
    expect(a.texto, 'Foto: Open Food Facts (contribuidor-off) · CC BY-SA 3.0');
    expect(productoDetalleDesdeJson(ficha()).atribucionImagen, isNull);
    expect(AtribucionImagen.desdeJson({'licencia': 'CC0'}), isNull);
  });

  Future<void> pintar(WidgetTester tester, AtribucionImagen? a, Future<void> Function(Uri) abrir) =>
      tester.pumpWidget(MaterialApp(home: Scaffold(body: AtribucionFoto(atribucion: a, abrir: abrir))));

  testWidgets('Open Food Facts con licenciaUrl: se ve y al tocarla abre la página de origen', (tester) async {
    final abiertas = <Uri>[];
    await pintar(tester, AtribucionImagen.desdeJson(off), (u) async => abiertas.add(u));
    expect(find.text('Foto: Open Food Facts (contribuidor-off) · CC BY-SA 3.0'), findsOneWidget);
    await tester.tap(find.byKey(const Key('atribucion-foto')));
    expect(abiertas, [Uri.parse(off['urlFuente']!)]);
  });

  testWidgets('con licenciaUrl y sin urlFuente: enlaza a la licencia; el autor igual a la fuente no se repite', (tester) async {
    final abiertas = <Uri>[];
    const a = AtribucionImagen(
      fuente: 'Open Food Facts',
      autor: ' open food facts ',
      licencia: 'CC BY-SA 3.0',
      licenciaUrl: 'https://creativecommons.org/licenses/by-sa/3.0/deed.es',
    );
    await pintar(tester, a, (u) async => abiertas.add(u));
    expect(find.text('Foto: Open Food Facts · CC BY-SA 3.0'), findsOneWidget);
    await tester.tap(find.byKey(const Key('atribucion-foto')));
    expect(abiertas, [Uri.parse(a.licenciaUrl!)]);
  });

  testWidgets('Jumbo.cl y Unsplash sin licenciaUrl: no se ve nada ni ocupa espacio', (tester) async {
    for (final j in [jumbo, unsplash]) {
      final a = AtribucionImagen.desdeJson(j)!;
      expect(a.exigida, isFalse);
      await pintar(tester, a, (u) async {});
      expect(find.byKey(const Key('atribucion-foto')), findsNothing);
      expect(find.textContaining('Foto:'), findsNothing);
      expect(find.textContaining('referencia'), findsNothing);
      expect(find.byType(InkWell), findsNothing);
      expect(tester.getSize(find.byType(AtribucionFoto)), Size.zero);
    }
    // licenciaUrl vacía cuenta como ausente.
    expect(AtribucionImagen.desdeJson({...off, 'licenciaUrl': '  '})!.exigida, isFalse);
  });

  testWidgets('sin atribución (foto propia): no se ve nada', (tester) async {
    await pintar(tester, null, (u) async {});
    expect(find.byKey(const Key('atribucion-foto')), findsNothing);
    expect(tester.getSize(find.byType(AtribucionFoto)), Size.zero);
  });
}
