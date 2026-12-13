import '../../../core/error/failure.dart';

// Texto para el usuario de un error de cuenta y seguridad. Los 400
// VALIDACION del backend vienen como "campo: mensaje; campo: mensaje": se
// quita el nombre técnico del campo y va un mensaje por línea.
String mensajeCuenta(Failure f) => switch (f.code) {
      'RATE_LIMIT' => 'Hiciste demasiados intentos. Espera unos minutos y vuelve a probar.',
      'CLAVE_ACTUAL_INCORRECTA' => 'La contraseña actual no es correcta.',
      'CLAVE_REPETIDA' => 'La contraseña nueva debe ser distinta de la actual.',
      'RUT_EN_USO' => 'Ya existe una organización con ese RUT.',
      'ORGANIZACION_NO_EDITABLE' => 'Los datos de la empresa se editan desde el panel web del distribuidor.',
      'VALIDACION' => f.message
          .split(';')
          .map((p) => p.contains(': ') ? p.substring(p.indexOf(': ') + 2) : p)
          .map((p) => p.trim())
          .where((p) => p.isNotEmpty)
          .join('\n'),
      _ => f.message,
    };
