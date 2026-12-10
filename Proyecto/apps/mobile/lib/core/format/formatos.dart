import 'package:intl/intl.dart';

// Formatos de presentación compartidos. Los montos vienen del backend como
// enteros en CLP (sin decimales), igual que en el schema (int unsigned).

// NumberFormat.currency('es_CL') deja el símbolo al final ("12.490 $"); en
// Chile se escribe adelante, así que se arma a mano sobre el separador de miles.
final _miles = NumberFormat.decimalPattern('es_CL');
final _fecha = DateFormat('d MMM yyyy', 'es_CL');
final _fechaHora = DateFormat('d MMM yyyy, HH:mm', 'es_CL');

// 12490 -> "$12.490"
String formatearClp(int monto) => '${monto < 0 ? '-' : ''}\$${_miles.format(monto.abs())}';

// 1200 -> "1.200" (cajas, unidades)
String formatearEntero(int n) => _miles.format(n);

// 24 -> "24 h"; 72 -> "3 días" (el comparador muestra el plazo en horas
// hasta 48, como el mockup).
String formatearPlazo(int horas) {
  if (horas <= 48) return '$horas h';
  final dias = (horas / 24).ceil();
  return '$dias días';
}

// Requieren initializeDateFormatting('es_CL') (se llama en main.dart).
String formatearFecha(DateTime fecha) => _fecha.format(fecha.toLocal());
String formatearFechaHora(DateTime fecha) => _fechaHora.format(fecha.toLocal());

final _unDecimal = NumberFormat('0.0', 'es_CL');

// 2498, 'L' -> "$2.498/L"
String formatearPrecioPorUnidad(int precio, String abreviatura) => '${formatearClp(precio)}/$abreviatura';

// 4.666 -> "4,7"
String formatearPromedio(double promedio) => _unDecimal.format(promedio);

// "El Fogón" -> "EF"; "FrigoSur" -> "FR" (avatares).
String iniciales(String nombre) {
  final palabras = nombre.split(' ').where((p) => p.isNotEmpty).toList();
  if (palabras.isEmpty) return '';
  if (palabras.length >= 2) return (palabras[0][0] + palabras[1][0]).toUpperCase();
  return nombre.substring(0, nombre.length >= 2 ? 2 : nombre.length).toUpperCase();
}
