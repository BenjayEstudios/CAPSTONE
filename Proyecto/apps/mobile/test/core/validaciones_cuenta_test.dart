import 'package:cotizapp_mobile/core/fake/seed.dart';
import 'package:cotizapp_mobile/core/format/politica_clave.dart';
import 'package:cotizapp_mobile/core/format/rut.dart';
import 'package:cotizapp_mobile/core/format/telefono.dart';
import 'package:cotizapp_mobile/features/liquidaciones/domain/liquidaciones.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

// Reglas del contrato "Cuenta y seguridad" y de "documentos y liquidaciones"
// (2026-12-12), replicadas en la app para validar y mostrar en vivo.

TextEditingValue _escribir(TextInputFormatter f, String texto) =>
    f.formatEditUpdate(TextEditingValue.empty, TextEditingValue(text: texto));

void main() {
  group('política de contraseña', () {
    test('cada requisito por separado', () {
      expect(requisitosPendientes(''), RequisitoClave.values);
      expect(requisitosPendientes('cotizapp2026#'), [RequisitoClave.mayuscula]);
      expect(requisitosPendientes('COTIZAPP2026#'), [RequisitoClave.minuscula]);
      expect(requisitosPendientes('Cotizapp####'), [RequisitoClave.numero]);
      expect(requisitosPendientes('Cotizapp2026'), [RequisitoClave.simbolo]);
      expect(requisitosPendientes('Coti#2026'), [RequisitoClave.largo]);
      expect(requisitosPendientes('A' * 70 + 'a1#'), [RequisitoClave.largo], reason: 'más de 72');
    });

    test('las del contrato y la del seed cumplen; el espacio cuenta como símbolo', () {
      expect(claveCumplePolitica('Cotizapp#2026'), isTrue);
      expect(claveCumplePolitica(claveSeed), isTrue);
      expect(claveCumplePolitica('Mi clave 2026'), isTrue);
      expect(claveCumplePolitica('Ñandú#2026xy'), isTrue);
    });

    test('textos iguales a los de la web', () {
      expect(RequisitoClave.values.map((r) => r.texto), [
        'Al menos 12 caracteres',
        'Una letra mayúscula',
        'Una letra minúscula',
        'Un número',
        r'Un símbolo (por ejemplo ! ? # $ %)',
      ]);
      expect(validarClaveNueva(''), 'Ingresa una contraseña');
      expect(validarClaveNueva('corta'), isNotNull);
      expect(validarClaveNueva('Cotizapp#2026'), isNull);
    });
  });

  group('RUT', () {
    test('normaliza a la forma del backend y valida el DV', () {
      expect(normalizarRut('12.345.678-5'), '12345678-5');
      expect(normalizarRut('123456785'), '12345678-5');
      expect(normalizarRut('7.654.321-6'), '7654321-6');
      expect(normalizarRut('12.345.678-4'), isNull);
      expect(normalizarRut('1234-5'), isNull);
      expect(validarRut('12.345.678-4'), 'RUT inválido: revisa el dígito verificador');
      expect(validarRut('', obligatorio: false), isNull);
    });

    test('da formato mientras se escribe; la K solo al final', () {
      const f = RutInputFormatter();
      expect(_escribir(f, '123456785').text, '12.345.678-5');
      expect(_escribir(f, '1234').text, '123-4');
      expect(_escribir(f, '12k45').text, '12-K');
      expect(_escribir(f, '1234567890123').text, '12.345.678-9');
    });
  });

  group('teléfono', () {
    test('acepta las formas del contrato y devuelve +56 9 1234 5678', () {
      for (final t in ['+56 9 1234 5678', '+56912345678', '912345678', '9 1234 5678', '56912345678']) {
        expect(normalizarTelefono(t), '+56 9 1234 5678', reason: t);
      }
      expect(normalizarTelefono('56 2 2345 6789'), '+56 2 2345 6789');
      expect(normalizarTelefono('12345678'), isNull);
      expect(normalizarTelefono('112345678'), isNull, reason: 'empieza en 1');
      expect(validarTelefono('9 1234'), 'Teléfono inválido: usa el formato +56 9 1234 5678');
      expect(telefonoParaCampo('+56 9 1234 5678'), '9 1234 5678');
    });

    test('agrupa los 9 dígitos mientras se escriben y descarta el 56 pegado', () {
      const f = TelefonoInputFormatter();
      expect(_escribir(f, '912345678').text, '9 1234 5678');
      expect(_escribir(f, '91234').text, '9 1234');
      expect(_escribir(f, '+56912345678').text, '9 1234 5678');
    });
  });

  test('comisión del depósito anticipado por tramos (casos del contrato)', () {
    expect(comisionAnticipo(0), 0);
    expect(comisionAnticipo(299999), 3000);
    expect(comisionAnticipo(300000), 4500);
    expect(comisionAnticipo(666667), 10000);
    expect(comisionAnticipo(1999999), 10000);
    expect(comisionAnticipo(2000000), 20000);
    expect(tramoDe(479674), r'$300.000 a $1.999.999: 1,5% con tope de $10.000');
  });
}
