import '../../../core/network/parseo.dart';
import '../domain/cuenta_repository.dart';
import '../domain/perfil_cuenta.dart';
import 'cuenta_datasource.dart';

class CuentaRepositoryImpl implements CuentaRepository {
  const CuentaRepositoryImpl(this._ds);

  final CuentaDatasource _ds;

  @override
  Future<void> solicitarRecuperacion(String email) => _ds.solicitarRecuperacion({'email': email.trim()});

  @override
  Future<PerfilCuenta> obtenerPerfil() async {
    final json = await _ds.perfil();
    return parsear(() => perfilDesdeJson(json));
  }

  @override
  Future<PerfilCuenta> actualizarPerfil(CambiosPerfil cambios) async {
    final json = await _ds.actualizarPerfil(perfilAJson(cambios));
    return parsear(() => perfilDesdeJson(json));
  }

  @override
  Future<void> cambiarClave({required String actual, required String nueva}) =>
      _ds.cambiarClave({'claveActual': actual, 'claveNueva': nueva});
}

PerfilCuenta perfilDesdeJson(Map<String, dynamic> j) {
  final u = j['usuario'] as Map<String, dynamic>;
  final o = j['organizacion'] as Map<String, dynamic>;
  final d = j['direccion'] as Map<String, dynamic>?;
  return PerfilCuenta(
    usuario: UsuarioPerfil(
      id: u['id'] as int,
      nombre: u['nombre'] as String,
      email: u['email'] as String,
      rut: u['rut'] as String?,
      telefono: u['telefono'] as String?,
    ),
    organizacion: OrganizacionPerfil(
      id: o['id'] as int,
      tipo: o['tipo'] as String,
      razonSocial: o['razonSocial'] as String,
      rut: o['rut'] as String?,
      nombreFantasia: o['nombreFantasia'] as String?,
      giro: o['giro'] as String?,
      telefono: o['telefono'] as String?,
      emailContacto: o['emailContacto'] as String?,
      editable: o['editable'] as bool? ?? false,
    ),
    direccion: d == null
        ? null
        : DireccionPerfil(
            calle: d['calle'] as String,
            numero: d['numero'] as String?,
            complemento: d['complemento'] as String?,
            comuna: d['comuna'] as String,
            region: d['region'] as String?,
          ),
  );
}

Map<String, dynamic> perfilAJson(CambiosPerfil c) => {
      'nombre': c.nombre,
      'telefono': c.telefono,
      if (c.empresa case final e?)
        'empresa': {
          'razonSocial': e.razonSocial,
          'rut': e.rut,
          'nombreFantasia': e.nombreFantasia,
          'giro': e.giro,
          'telefono': e.telefono,
        },
    };
