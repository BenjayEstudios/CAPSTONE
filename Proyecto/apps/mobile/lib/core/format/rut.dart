import 'package:flutter/services.dart';

// RUT chileno: dígito verificador módulo 11 (mismo cálculo que rut() en
// packages/infrastructure/src/db/seed/seed.ts y normalizarRut en
// packages/domain/src/dtos/cuenta.dto.ts).

String _limpiar(String rut) => rut.replaceAll(RegExp(r'[^0-9kK]'), '').toUpperCase();

String digitoVerificador(String cuerpo) {
  var suma = 0;
  var factor = 2;
  for (final d in cuerpo.split('').reversed) {
    suma += int.parse(d) * factor;
    factor = factor == 7 ? 2 : factor + 1;
  }
  final dv = 11 - (suma % 11);
  return dv == 11 ? '0' : (dv == 10 ? 'K' : '$dv');
}

// Cuerpo de 7 u 8 dígitos más el DV (0-9 o K), con o sin puntos y guion.
bool rutValido(String rut) => normalizarRut(rut) != null;

// Forma canónica que guarda y devuelve el backend: "12345678-5" (sin puntos,
// DV en mayúscula), o null si el RUT no es válido.
String? normalizarRut(String rut) {
  final limpio = _limpiar(rut);
  if (!RegExp(r'^\d{7,8}[\dK]$').hasMatch(limpio)) return null;
  final cuerpo = limpio.substring(0, limpio.length - 1);
  final dv = limpio.substring(limpio.length - 1);
  return digitoVerificador(cuerpo) == dv ? '$cuerpo-$dv' : null;
}

// "761112225" -> "76.111.222-5"
String formatearRut(String rut) {
  final limpio = _limpiar(rut);
  if (limpio.length < 2) return limpio;
  final cuerpo = limpio.substring(0, limpio.length - 1);
  final dv = limpio.substring(limpio.length - 1);
  final conPuntos = cuerpo.replaceAllMapped(RegExp(r'(\d)(?=(\d{3})+$)'), (m) => '${m[1]}.');
  return '$conPuntos-$dv';
}

// Validador de formulario. [obligatorio] = false acepta el campo vacío.
String? validarRut(String? valor, {bool obligatorio = true}) {
  final v = valor?.trim() ?? '';
  if (v.isEmpty) return obligatorio ? 'Ingresa el RUT' : null;
  return rutValido(v) ? null : 'RUT inválido: revisa el dígito verificador';
}

// Da formato al RUT mientras se escribe ("123456785" -> "12.345.678-5"):
// deja solo dígitos y K (la K solo al final), hasta 9 caracteres, y pone
// puntos y guion. El cursor queda al final.
class RutInputFormatter extends TextInputFormatter {
  const RutInputFormatter();

  @override
  TextEditingValue formatEditUpdate(TextEditingValue oldValue, TextEditingValue newValue) {
    var limpio = _limpiar(newValue.text);
    // La K solo vale como dígito verificador.
    final k = limpio.indexOf('K');
    if (k >= 0) limpio = limpio.substring(0, k + 1);
    if (limpio.length > 9) limpio = limpio.substring(0, 9);
    final texto = formatearRut(limpio);
    return TextEditingValue(text: texto, selection: TextSelection.collapsed(offset: texto.length));
  }
}
