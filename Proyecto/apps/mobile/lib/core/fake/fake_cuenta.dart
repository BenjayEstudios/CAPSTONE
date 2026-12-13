import '../format/politica_clave.dart';
import '../format/rut.dart';
import '../format/telefono.dart';
import 'fake_backend.dart';
import 'seed.dart';
import 'seed_operacion.dart';

// Cuenta y seguridad sobre FakeBackend (contrato "Cuenta y seguridad" del
// 2026-12-12): POST /auth/recuperar, GET/PATCH /cuenta/perfil y
// POST /cuenta/contrasena, con las mismas validaciones y errores que la API.

// Datos de la organización que el resto del fake no usa (seed.ts: RUT,
// giro, teléfono y correo de contacto).
const _datosOrganizacion = <int, ({int rutCuerpo, String giro, String telefono, String email})>{
  2: (rutCuerpo: 76543210, giro: 'Distribución mayorista de alimentos', telefono: '+56 2 2600 4100', email: 'ventas@losandes.test'),
  3: (rutCuerpo: 76987654, giro: 'Venta al por mayor de abarrotes', telefono: '+56 2 2745 3300', email: 'pedidos@vallecentral.test'),
  4: (rutCuerpo: 96555444, giro: 'Faenadora y distribuidora de carnes y lácteos', telefono: '+56 2 2641 8800', email: 'comercial@frigosur.test'),
  5: (rutCuerpo: 77888999, giro: 'Producción y venta de frutas y hortalizas', telefono: '+56 9 8765 4321', email: 'contacto@laspalmas.test'),
  6: (rutCuerpo: 76111222, giro: 'Restaurante', telefono: '+56 2 2274 5566', email: 'compras@elfogon.test'),
  7: (rutCuerpo: 77333444, giro: 'Elaboración de productos de pastelería', telefono: '+56 2 2228 9900', email: 'compras@dulcehogar.test'),
};

final _formatoEmail = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

extension CuentaFake on FakeBackend {
  // Contraseña vigente del usuario (la del seed si no la cambió).
  String claveDe(int usuarioId) => clavesUsuario[usuarioId] ?? claveSeed;

  // POST /auth/recuperar: 202 { ok: true } exista o no la cuenta.
  Map<String, dynamic> solicitarRecuperacion(Map<String, dynamic> body) {
    final email = (body['email'] as String? ?? '').trim();
    if (!_formatoEmail.hasMatch(email)) FakeBackend.error(400, 'VALIDACION', 'email: Correo inválido');
    return {'ok': true};
  }

  // GET /cuenta/perfil
  Map<String, dynamic> perfil(int usuarioId) {
    final u = usuario(usuarioId);
    final org = seedOrganizacion(u.organizacionId);
    final datos = _datosOrganizacion[org.id];
    final pu = perfilUsuario[usuarioId] ?? const {};
    final po = perfilOrganizacion[org.id] ?? const {};
    final rutOrg = datos == null ? null : '${datos.rutCuerpo}-${digitoVerificador('${datos.rutCuerpo}')}';
    final dirId = seedDireccionDeCliente[org.id];
    final dir = dirId == null ? null : seedDirecciones.where((d) => d.id == dirId).firstOrNull;
    return {
      'usuario': {
        'id': u.id,
        'nombre': pu.containsKey('nombre') ? pu['nombre'] : u.nombre,
        'email': u.email,
        'rut': pu['rut'],
        'telefono': pu['telefono'],
      },
      'organizacion': {
        'id': org.id,
        'tipo': org.tipo,
        'estado': org.estado,
        'razonSocial': po.containsKey('razonSocial') ? po['razonSocial'] : org.razonSocial,
        'rut': po.containsKey('rut') ? po['rut'] : rutOrg,
        'nombreFantasia': po.containsKey('nombreFantasia') ? po['nombreFantasia'] : org.nombre,
        'giro': po.containsKey('giro') ? po['giro'] : datos?.giro,
        'telefono': po.containsKey('telefono') ? po['telefono'] : datos?.telefono,
        'emailContacto': datos?.email,
        'editable': org.tipo == 'cliente',
      },
      'direccion': dir == null ? null : FakeBackend.direccionJson(dir),
      'direcciones': [
        if (dir != null) {...FakeBackend.direccionJson(dir), 'principal': true},
      ],
    };
  }

  // PATCH /cuenta/perfil
  Map<String, dynamic> actualizarPerfil(int usuarioId, Map<String, dynamic> body) {
    final u = usuario(usuarioId);
    final org = seedOrganizacion(u.organizacionId);
    if (body.isEmpty) FakeBackend.error(400, 'VALIDACION', 'Indica al menos un campo a modificar');
    final errores = <String>[];
    final cambiosUsuario = <String, Object?>{};
    final cambiosOrg = <String, Object?>{};

    if (body.containsKey('nombre')) {
      final nombre = (body['nombre'] as String? ?? '').trim();
      if (nombre.isEmpty || nombre.length > 120) {
        errores.add('nombre: Ingresa tu nombre');
      } else {
        cambiosUsuario['nombre'] = nombre;
      }
    }
    String? telefonoValido(String campo, Object? valor) {
      if (valor == null) return null;
      final t = normalizarTelefono(valor as String);
      if (t == null) errores.add('$campo: Teléfono inválido: usa el formato +56 9 1234 5678');
      return t;
    }

    if (body.containsKey('telefono')) cambiosUsuario['telefono'] = telefonoValido('telefono', body['telefono']);
    if (body.containsKey('rut')) {
      final r = body['rut'] == null ? null : normalizarRut(body['rut'] as String);
      if (body['rut'] != null && r == null) errores.add('rut: RUT inválido: revisa el dígito verificador');
      cambiosUsuario['rut'] = r;
    }

    final empresa = body['empresa'];
    if (empresa is Map) {
      if (org.tipo != 'cliente') {
        FakeBackend.error(403, 'ORGANIZACION_NO_EDITABLE', 'Los datos de la empresa se editan desde el panel del proveedor');
      }
      if (empresa.containsKey('razonSocial')) {
        final rs = (empresa['razonSocial'] as String? ?? '').trim();
        if (rs.isEmpty) {
          errores.add('empresa.razonSocial: Ingresa la razón social');
        } else {
          cambiosOrg['razonSocial'] = rs;
        }
      }
      if (empresa.containsKey('rut')) {
        final r = normalizarRut(empresa['rut'] as String? ?? '');
        if (r == null) {
          errores.add('empresa.rut: RUT inválido: revisa el dígito verificador');
        } else {
          // Otra organización del seed con ese RUT -> 409.
          final enUso = _datosOrganizacion.entries.any((e) =>
              e.key != org.id && '${e.value.rutCuerpo}-${digitoVerificador('${e.value.rutCuerpo}')}' == r);
          if (enUso) FakeBackend.error(409, 'RUT_EN_USO', 'Ya existe una organización con ese RUT');
          cambiosOrg['rut'] = r;
        }
      }
      for (final campo in ['nombreFantasia', 'giro']) {
        if (empresa.containsKey(campo)) {
          final v = (empresa[campo] as String?)?.trim();
          cambiosOrg[campo] = v == null || v.isEmpty ? null : v;
        }
      }
      if (empresa.containsKey('telefono')) cambiosOrg['telefono'] = telefonoValido('empresa.telefono', empresa['telefono']);
    }
    if (errores.isNotEmpty) FakeBackend.error(400, 'VALIDACION', errores.join('; '));

    (perfilUsuario[usuarioId] ??= {}).addAll(cambiosUsuario);
    (perfilOrganizacion[org.id] ??= {}).addAll(cambiosOrg);
    return perfil(usuarioId);
  }

  // POST /cuenta/contrasena
  Map<String, dynamic> cambiarClave(int usuarioId, Map<String, dynamic> body) {
    usuario(usuarioId);
    final actual = body['claveActual'] as String? ?? '';
    final nueva = body['claveNueva'] as String? ?? '';
    if (actual.isEmpty) FakeBackend.error(400, 'VALIDACION', 'claveActual: Ingresa tu contraseña actual');
    final pendientes = requisitosPendientes(nueva);
    if (pendientes.isNotEmpty) {
      FakeBackend.error(400, 'VALIDACION', pendientes.map((r) => 'claveNueva: ${r.texto}').join('; '));
    }
    if (actual != claveDe(usuarioId)) {
      FakeBackend.error(400, 'CLAVE_ACTUAL_INCORRECTA', 'La contraseña actual no es correcta');
    }
    if (nueva == actual) FakeBackend.error(400, 'CLAVE_REPETIDA', 'La contraseña nueva debe ser distinta de la actual');
    clavesUsuario[usuarioId] = nueva;
    return {'ok': true};
  }
}
