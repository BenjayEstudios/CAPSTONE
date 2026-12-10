import 'package:cotizapp_mobile/features/catalogo/data/catalogo_json.dart';
import 'package:cotizapp_mobile/features/catalogo/domain/producto.dart';
import 'package:cotizapp_mobile/features/catalogo/presentation/widgets/atribucion_foto.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

// KAN-222: atribución CC BY-SA de las fotos de Open Food Facts en la ficha.
void main() {
  const off = {
    'fuente': 'Open Food Facts',
    'autor': 'contribuidor-off',
    'licencia': 'CC BY-SA 3.0',
    'licenciaUrl': 'https://creativecommons.org/licenses/by-sa/3.0/deed.es',
    'urlFuente': 'https://world.openfoodfacts.org/product/7801234567890',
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

  testWidgets('muestra la atribución y al tocarla abre la página de origen', (tester) async {
    final abiertas = <Uri>[];
    await pintar(tester, AtribucionImagen.desdeJson(off), (u) async => abiertas.add(u));
    expect(find.text('Foto: Open Food Facts (contribuidor-off) · CC BY-SA 3.0'), findsOneWidget);
    await tester.tap(find.byKey(const Key('atribucion-foto')));
    expect(abiertas, [Uri.parse(off['urlFuente']!)]);
  });

  testWidgets('sin URL no es enlace; sin atribución no muestra nada', (tester) async {
    final abiertas = <Uri>[];
    await pintar(tester, const AtribucionImagen(fuente: 'Open Food Facts', licencia: 'CC BY-SA 3.0'), (u) async => abiertas.add(u));
    expect(find.text('Foto: Open Food Facts · CC BY-SA 3.0'), findsOneWidget);
    expect(find.byType(InkWell), findsNothing);
    await pintar(tester, null, (u) async => abiertas.add(u));
    expect(find.byKey(const Key('atribucion-foto')), findsNothing);
  });
}
