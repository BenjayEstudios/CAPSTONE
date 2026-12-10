import 'sesion.dart';

abstract interface class AuthRepository {
  // Lanza UnauthorizedFailure si las credenciales no calzan y
  // ForbiddenFailure si la cuenta no está activa o el rol no usa esta app.
  Future<Sesion> iniciarSesion({required String email, required String clave});

  // Sesión guardada en el dispositivo, o null si no hay (o está corrupta).
  Future<Sesion?> sesionGuardada();

  // Pregunta al backend si la sesión sigue vigente y la devuelve con los
  // datos al día (y la guarda), o null si no hay a quién preguntar. Lanza
  // UnauthorizedFailure si expiró; NetworkFailure si no hay conexión.
  Future<Sesion?> validar(Sesion sesion);

  Future<void> cerrarSesion();
}
