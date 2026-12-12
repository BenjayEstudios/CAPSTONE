import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../features/auth/domain/perfil.dart';
import '../../features/auth/domain/sesion.dart';
import 'rutas.dart';

// Decide a dónde mandar al usuario según el estado de la sesión y la
// ubicación pedida (path + query). null = dejarlo pasar. Función pura para
// poder testearla sin levantar el router.
//
// Enlaces profundos (cotizapp://app/<ruta>, ej. la vuelta de la pasarela):
// si la app arranca en frío con un enlace, primero hay que restaurar la
// sesión. El destino viaja en ?destino= por el splash (y por el login, si no
// había sesión guardada) y se retoma al tener sesión, si el perfil puede
// verlo. Un logout desde adentro va al login sin destino.
String? redirigir(AsyncValue<Sesion?> sesion, String ubicacion) {
  final uri = Uri.parse(ubicacion);
  final ruta = uri.path.isEmpty ? Rutas.splash : uri.path;
  final destino = uri.queryParameters['destino'];

  // Restaurando la sesión guardada al abrir la app.
  if (sesion.isLoading && !sesion.hasValue) {
    if (ruta == Rutas.splash) return null;
    return Rutas.conDestino(Rutas.splash, ubicacion);
  }

  // Un error al restaurar se trata como "sin sesión".
  final actual = sesion.valueOrNull;
  final publica = ruta == Rutas.login || ruta == Rutas.conexion || ruta == Rutas.recuperarClave;

  if (actual == null) {
    if (publica) return null;
    return ruta == Rutas.splash && destino != null ? Rutas.conDestino(Rutas.login, destino) : Rutas.login;
  }

  // KAN-259: el distribuidor en revisión solo ve su pantalla (la API le
  // niega el resto); al aprobarlo, /auth/me refresca el estado y vuelve al
  // inicio. Nadie más entra a esa pantalla.
  if (actual.enRevision) return ruta == Rutas.enRevision ? null : Rutas.enRevision;

  final inicio = Rutas.inicioDe(actual.perfil);
  if (ruta == Rutas.enRevision) return inicio;
  if (ruta == Rutas.splash || ruta == Rutas.login) {
    return destino != null && _permitida(actual.perfil, Uri.parse(destino).path) ? destino : inicio;
  }
  return _permitida(actual.perfil, ruta) ? null : inicio;
}

bool _permitida(Perfil perfil, String ruta) {
  if (ruta == Rutas.splash || ruta == Rutas.login) return false;
  final prefijoAjeno = perfil == Perfil.comprador ? Rutas.proveedor : Rutas.comprador;
  return ruta != prefijoAjeno && !ruta.startsWith('$prefijoAjeno/');
}
