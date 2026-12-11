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
        // Sin el campo (sesión guardada antes de KAN-259): activa.
        estado: organizacion['estado'] as String? ?? 'activa',
      ),
    ),
  );
}

// GET /auth/me devuelve el usuario sin token: {id, nombre, email,
// organizacionId, rol, permisos} y, desde el 2026-12-08, también
// organizacion {id, nombre, tipo} como el login (y estado desde KAN-259).
// Se refrescan nombre, email, rol y el nombre y estado de la organización
// sobre la sesión guardada. Si la
// organización no es la misma, o su tipo ya no da el mismo perfil, la sesión
// guardada ya no corresponde. Sin `organizacion` (backend anterior), se
// mantiene la guardada.
Sesion sesionActualizada(Sesion guardada, Map<String, dynamic> yo) {
  if (yo['id'] != guardada.usuario.id || yo['organizacionId'] != guardada.usuario.organizacion.id) {
    throw const UnauthorizedFailure('La sesión guardada no corresponde a este usuario.');
  }
  var organizacion = guardada.usuario.organizacion;
  final org = yo['organizacion'];
  if (org is Map) {
    final tipo = org['tipo'] as String?;
    if (org['id'] != organizacion.id || tipo == null || Perfil.desdeOrganizacion(tipo) != guardada.perfil) {
      throw const UnauthorizedFailure('La sesión guardada no corresponde a este usuario.');
    }
    organizacion = OrganizacionSesion(
      id: organizacion.id,
      nombre: org['nombre'] as String? ?? organizacion.nombre,
      tipo: tipo,
      // KAN-259: si la aprueban (o la pasan a revisión) mientras la app está
      // cerrada, el router la lleva a donde corresponde al validar.
      estado: org['estado'] as String? ?? organizacion.estado,
    );
  }
  return Sesion(
    token: guardada.token,
    perfil: guardada.perfil,
    usuario: UsuarioSesion(
      id: guardada.usuario.id,
      nombre: yo['nombre'] as String,
      email: yo['email'] as String,
      rol: yo['rol'] as String,
      organizacion: organizacion,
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
          'estado': sesion.usuario.organizacion.estado,
        },
      },
    };
