import 'package:flutter/services.dart';

// Teléfono chileno (contrato "Cuenta y seguridad" del 2026-12-12): número
// nacional de 9 dígitos que empieza en 2-9 (los móviles en 9), con o sin
// +56. El backend guarda y devuelve "+56 9 1234 5678".

String _digitos(String s) => s.replaceAll(RegExp(r'\D'), '');

// Los 9 dígitos nacionales, sin el 56 del país, o null si no calza.
String? digitosNacionales(String telefono) {
  var d = _digitos(telefono);
  if (d.length == 11 && d.startsWith('56')) d = d.substring(2);
  return RegExp(r'^[2-9]\d{8}$').hasMatch(d) ? d : null;
}

// "+56912345678", "9 1234 5678" -> "+56 9 1234 5678"; null si no es válido.
String? normalizarTelefono(String telefono) {
  final d = digitosNacionales(telefono);
  if (d == null) return null;
  return '+56 ${_agrupar(d)}';
}

// "912345678" -> "9 1234 5678" (lo que se escribe después del +56).
String _agrupar(String d) {
  final b = StringBuffer();
  for (var i = 0; i < d.length; i++) {
    if (i == 1 || i == 5) b.write(' ');
    b.write(d[i]);
  }
  return b.toString();
}

// Parte nacional para el campo, que lleva "+56 " fijo como prefijo:
// "+56 9 1234 5678" -> "9 1234 5678".
String telefonoParaCampo(String? telefono) {
  if (telefono == null || telefono.isEmpty) return '';
  final d = digitosNacionales(telefono) ?? _digitos(telefono);
  return _agrupar(d.length > 9 ? d.substring(d.length - 9) : d);
}

// Validador del campo (sin el +56, que va como prefijo).
String? validarTelefono(String? valor, {bool obligatorio = false}) {
  final v = valor?.trim() ?? '';
  if (v.isEmpty) return obligatorio ? 'Ingresa un teléfono' : null;
  return normalizarTelefono(v) == null ? 'Teléfono inválido: usa el formato +56 9 1234 5678' : null;
}

// Agrupa los 9 dígitos nacionales mientras se escriben ("9 1234 5678").
class TelefonoInputFormatter extends TextInputFormatter {
  const TelefonoInputFormatter();

  @override
  TextEditingValue formatEditUpdate(TextEditingValue oldValue, TextEditingValue newValue) {
    var d = _digitos(newValue.text);
    // Si pegan el número con el 56 adelante, se descarta.
    if (d.length > 9 && d.startsWith('56')) d = d.substring(2);
    if (d.length > 9) d = d.substring(0, 9);
    final texto = _agrupar(d);
    return TextEditingValue(text: texto, selection: TextSelection.collapsed(offset: texto.length));
  }
}
