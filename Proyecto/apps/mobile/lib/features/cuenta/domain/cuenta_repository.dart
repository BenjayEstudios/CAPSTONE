import 'perfil_cuenta.dart';

// Cuenta y seguridad (contrato del 2026-12-12). Los errores llegan como
// Failure con el code del backend (VALIDACION, CLAVE_ACTUAL_INCORRECTA,
// CLAVE_REPETIDA, RUT_EN_USO, RATE_LIMIT...).
abstract interface class CuentaRepository {
  // POST /auth/recuperar: siempre "ok" (exista o no la cuenta); el enlace del
  // correo se abre en el navegador (la web fija la clave nueva).
  Future<void> solicitarRecuperacion(String email);

  // GET /cuenta/perfil
  Future<PerfilCuenta> obtenerPerfil();

  // PATCH /cuenta/perfil: devuelve el perfil actualizado.
  Future<PerfilCuenta> actualizarPerfil(CambiosPerfil cambios);

  // POST /cuenta/contrasena (la sesión sigue válida).
  Future<void> cambiarClave({required String actual, required String nueva});
}
