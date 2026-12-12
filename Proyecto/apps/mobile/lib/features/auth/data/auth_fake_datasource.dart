import '../../../core/error/failure.dart';
import '../../../core/fake/fake_backend.dart';
import '../../../core/fake/fake_cuenta.dart';
import '../../../core/fake/seed.dart';
import 'auth_datasource.dart';

// Reemplaza POST /auth/login mientras el backend no lo tenga. Valida contra
// los usuarios del seed y responde con los mismos errores (tipo y mensaje)
// que debería dar la API.
class AuthFakeDatasource implements AuthDatasource {
  const AuthFakeDatasource({this.latencia = const Duration(milliseconds: 400), this.backend});

  final Duration latencia;
  // Con backend, la clave es la vigente (la que se cambió en Cuenta →
  // Cambiar contraseña); sin él, la del seed.
  final FakeBackend? backend;

  @override
  Future<Map<String, dynamic>?> yo(String token) async => null;

  @override
  Future<Map<String, dynamic>> login({required String email, required String clave}) async {
    await Future<void>.delayed(latencia);

    final usuario = seedUsuarios.where((u) => u.email == email.trim().toLowerCase()).firstOrNull;
    if (usuario == null || clave != (backend?.claveDe(usuario.id) ?? claveSeed)) {
      throw const UnauthorizedFailure('Credenciales invalidas', code: 'CREDENCIALES_INVALIDAS');
    }
    final organizacion = seedOrganizacion(usuario.organizacionId);
    // Mismas reglas que el login del backend (KAN-259): el usuario invitado
    // entra (su primer acceso lo activa) y el distribuidor en revisión
    // también, con acceso restringido; suspendidos no.
    final orgPuedeEntrar = organizacion.estado == 'activa' ||
        (organizacion.tipo == 'proveedor' && organizacion.estado == 'en_revision');
    if (usuario.estado == 'suspendido' || !orgPuedeEntrar) {
      throw const ForbiddenFailure('Usuario no activo', code: 'USUARIO_NO_ACTIVO');
    }

    return {
      'token': 'fake-token-${usuario.id}',
      'usuario': {
        'id': usuario.id,
        'nombre': usuario.nombre,
        'email': usuario.email,
        // Misma forma que UsuarioSesionDto de POST /auth/admin/login, más
        // el objeto organizacion (API_CONTRACT.md).
        'organizacionId': organizacion.id,
        'rol': usuario.rol,
        'permisos': const <String, String>{},
        'organizacion': {
          'id': organizacion.id,
          'nombre': organizacion.nombre,
          'tipo': organizacion.tipo,
          'estado': organizacion.estado,
        },
      },
    };
  }
}
