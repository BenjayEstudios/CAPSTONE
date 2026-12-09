import '../../../core/error/failure.dart';
import '../domain/perfil.dart';
import '../domain/sesion.dart';

// Mapeo entre la respuesta de /auth/login y la entidad Sesion. Es también
// el formato en que se guarda la sesión en el dispositivo.
Sesion sesionDesdeJson(Map<String, dynamic> json) {
  final usuario = json['usuario'] as Map<String, dynamic>;
  final organizacion = usuario['organizacion'] as Map<String, dynamic>;
  final rol = usuario['rol'] as String;

  final perfil = Perfil.desdeOrganizacion(organizacion['tipo'] as String);
  if (perfil == null) {
    throw const ForbiddenFailure(
      'Esta app es para compradores y distribuidores. El equipo Cotizapp usa el panel de administración.',
    );
  }

  return Sesion(
    token: json['token'] as String,
    perfil: perfil,
    usuario: UsuarioSesion(
      id: usuario['id'] as int,
      nombre: usuario['nombre'] as String,
      email: usuario['email'] as String,
      rol: rol,
      organizacion: OrganizacionSesion(
        id: organizacion['id'] as int,
        nombre: organizacion['nombre'] as String,
        tipo: organizacion['tipo'] as String,
      ),
    ),
  );
}

// GET /auth/me devuelve el usuario sin token: {id, nombre, email,
// organizacionId, rol, permisos} y, desde el 2026-12-08, también
// organizacion {id, nombre, tipo} como el login (acá aún no se usa). Se refrescan nombre,
// email y rol sobre la sesión guardada; si la organización no es la misma,
// la sesión guardada ya no corresponde.
Sesion sesionActualizada(Sesion guardada, Map<String, dynamic> yo) {
  if (yo['id'] != guardada.usuario.id || yo['organizacionId'] != guardada.usuario.organizacion.id) {
    throw const UnauthorizedFailure('La sesión guardada no corresponde a este usuario.');
  }
  return Sesion(
    token: guardada.token,
    perfil: guardada.perfil,
    usuario: UsuarioSesion(
      id: guardada.usuario.id,
      nombre: yo['nombre'] as String,
      email: yo['email'] as String,
      rol: yo['rol'] as String,
      organizacion: guardada.usuario.organizacion,
    ),
  );
}

Map<String, dynamic> sesionAJson(Sesion sesion) => {
      'token': sesion.token,
      'usuario': {
        'id': sesion.usuario.id,
        'nombre': sesion.usuario.nombre,
        'email': sesion.usuario.email,
        'rol': sesion.usuario.rol,
        'organizacion': {
          'id': sesion.usuario.organizacion.id,
          'nombre': sesion.usuario.organizacion.nombre,
          'tipo': sesion.usuario.organizacion.tipo,
        },
      },
    };
