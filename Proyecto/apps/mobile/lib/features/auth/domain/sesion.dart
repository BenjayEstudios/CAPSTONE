import 'perfil.dart';

class OrganizacionSesion {
  const OrganizacionSesion({required this.id, required this.nombre, required this.tipo, this.estado = 'activa'});

  final int id;
  final String nombre;
  // cliente | proveedor (enum tipo de la tabla organizacion)
  final String tipo;
  // activa | en_revision | suspendida (KAN-259). Las sesiones guardadas antes
  // de este campo, y un backend que no lo mande, quedan como 'activa'.
  final String estado;
}

class UsuarioSesion {
  const UsuarioSesion({
    required this.id,
    required this.nombre,
    required this.email,
    required this.rol,
    required this.organizacion,
  });

  final int id;
  final String nombre;
  final String email;
  final String rol;
  final OrganizacionSesion organizacion;
}

// Usuario autenticado + JWT. perfil decide qué navegación ve.
class Sesion {
  const Sesion({required this.token, required this.perfil, required this.usuario});

  final String token;
  final Perfil perfil;
  final UsuarioSesion usuario;

  // KAN-259: el distribuidor en revisión entra, pero la API le responde
  // 403 PROVEEDOR_EN_REVISION en todo salvo documentos y perfil, que se
  // suben desde la web. La app le muestra solo la pantalla de revisión.
  bool get enRevision => perfil == Perfil.proveedor && usuario.organizacion.estado == 'en_revision';
}
