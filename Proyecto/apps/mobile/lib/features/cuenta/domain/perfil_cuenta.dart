// "Mi perfil" (contrato "Cuenta y seguridad" del 2026-12-12, GET
// /cuenta/perfil): los datos personales del usuario y los de su
// organización. El comprador edita los dos; el distribuidor solo los suyos
// (los de la empresa se editan en el panel web, organizacion.editable).

class UsuarioPerfil {
  const UsuarioPerfil({required this.id, required this.nombre, required this.email, this.rut, this.telefono});

  final int id;
  final String nombre;
  final String email;
  // Forma canónica del backend: "12345678-5" y "+56 9 1234 5678".
  final String? rut;
  final String? telefono;
}

class OrganizacionPerfil {
  const OrganizacionPerfil({
    required this.id,
    required this.tipo,
    required this.razonSocial,
    required this.editable,
    this.rut,
    this.nombreFantasia,
    this.giro,
    this.telefono,
    this.emailContacto,
  });

  final int id;
  final String tipo;
  final String razonSocial;
  final String? rut;
  final String? nombreFantasia;
  final String? giro;
  final String? telefono;
  final String? emailContacto;
  final bool editable;
}

class DireccionPerfil {
  const DireccionPerfil({required this.calle, required this.comuna, this.numero, this.complemento, this.region});

  final String calle;
  final String? numero;
  final String? complemento;
  final String comuna;
  final String? region;

  // "Av. Irarrázaval 3450, Local 2, Ñuñoa"
  String get texto => [
        [calle, if (numero != null) numero!].join(' '),
        if (complemento != null) complemento!,
        comuna,
      ].join(', ');
}

class PerfilCuenta {
  const PerfilCuenta({required this.usuario, required this.organizacion, this.direccion});

  final UsuarioPerfil usuario;
  final OrganizacionPerfil organizacion;
  final DireccionPerfil? direccion;
}

// Datos de la empresa a guardar (PATCH /cuenta/perfil, "empresa"). null en
// un campo opcional lo borra.
class CambiosEmpresa {
  const CambiosEmpresa({required this.razonSocial, required this.rut, this.nombreFantasia, this.giro, this.telefono});

  final String razonSocial;
  final String rut;
  final String? nombreFantasia;
  final String? giro;
  final String? telefono;
}

// Lo que se manda en PATCH /cuenta/perfil. telefono null = borrarlo.
class CambiosPerfil {
  const CambiosPerfil({required this.nombre, required this.telefono, this.empresa});

  final String nombre;
  final String? telefono;
  // Solo si la organización es editable (comprador).
  final CambiosEmpresa? empresa;
}
