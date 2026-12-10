import 'package:cotizapp_mobile/core/format/precio_caja.dart';
import 'package:flutter_test/flutter_test.dart';

// Precio por mayor (KAN-212): la oferta tiene el precio de la caja y el
// precio por unidad se calcula, con las mismas reglas que el backend.
void main() {
  test('unidadesDeCaja: null o <= 0 cuentan como 1', () {
    expect(unidadesDeCaja(4), 4);
    expect(unidadesDeCaja(null), 1);
    expect(unidadesDeCaja(0), 1);
    expect(unidadesDeCaja(-2), 1);
  });

  test('precioPorUnidadDeCaja divide por las unidades y redondea al peso', () {
    expect(precioPorUnidadDeCaja(49960, 4), 12490);
    expect(precioPorUnidadDeCaja(38670, 3), 12890);
    expect(precioPorUnidadDeCaja(10000, 3), 3333);
    expect(precioPorUnidadDeCaja(10001, 2), 5001); // 5000,5 -> 5001
    expect(precioPorUnidadDeCaja(20990, null), 20990);
    expect(precioPorUnidadDeCaja(20990, 0), 20990);
  });

  test('cajasMinimasDe: el mínimo de compra va en cajas; sin mínimo, 1', () {
    expect(cajasMinimasDe(null), 1);
    expect(cajasMinimasDe(0), 1);
    expect(cajasMinimasDe(1), 1);
    expect(cajasMinimasDe(3), 3);
  });

  test('formatearPrecioCaja: precio por caja con el precio por unidad al lado', () {
    expect(formatearPrecioCaja(49960, 4), r'$49.960 por caja (4 un.) · $12.490 c/u');
    expect(formatearPrecioCaja(20990, 1), r'$20.990 por caja');
    expect(formatearPrecioCaja(20990, null), r'$20.990 por caja');
    expect(etiquetaCaja(12), 'por caja (12 un.)');
    expect(cajas(1), '1 caja');
    expect(cajas(3), '3 cajas');
  });
}
