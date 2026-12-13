// Política de contraseña de Cotizapp (contrato "Cuenta y seguridad" del
// 2026-12-12, claveNuevaSchema en packages/domain/src/dtos/validaciones.ts).
// Aplica al crear, cambiar o restablecer una contraseña; el login NO la valida
// (las cuentas existentes siguen entrando con su clave actual).
//
// Los textos son los mismos de la web, para que el indicador en vivo diga lo
// mismo en las dos apps.

const largoMinimoClave = 12;
const largoMaximoClave = 72;

final _mayuscula = RegExp(r'[A-ZÁÉÍÓÚÑÜ]');
final _minuscula = RegExp(r'[a-záéíóúñü]');
final _numero = RegExp(r'\d');
// Cualquier carácter que no sea letra ni número (el espacio cuenta).
final _simbolo = RegExp(r'[^A-Za-z0-9ÁÉÍÓÚÑÜáéíóúñü]');

enum RequisitoClave {
  largo('Al menos 12 caracteres'),
  mayuscula('Una letra mayúscula'),
  minuscula('Una letra minúscula'),
  numero('Un número'),
  simbolo(r'Un símbolo (por ejemplo ! ? # $ %)');

  const RequisitoClave(this.texto);
  final String texto;

  bool cumple(String clave) => switch (this) {
        largo => clave.length >= largoMinimoClave && clave.length <= largoMaximoClave,
        mayuscula => _mayuscula.hasMatch(clave),
        minuscula => _minuscula.hasMatch(clave),
        numero => _numero.hasMatch(clave),
        simbolo => _simbolo.hasMatch(clave),
      };
}

// Requisitos que todavía no cumple, en el orden de la tabla del contrato.
List<RequisitoClave> requisitosPendientes(String clave) => [
      for (final r in RequisitoClave.values)
        if (!r.cumple(clave)) r,
    ];

bool claveCumplePolitica(String clave) => requisitosPendientes(clave).isEmpty;

// Validador de formulario para una contraseña nueva. El detalle de qué falta
// lo muestra el indicador en vivo; acá basta un mensaje corto.
String? validarClaveNueva(String? valor) {
  final clave = valor ?? '';
  if (clave.isEmpty) return 'Ingresa una contraseña';
  if (clave.length > largoMaximoClave) return 'Máximo $largoMaximoClave caracteres';
  if (!claveCumplePolitica(clave)) return 'La contraseña no cumple todos los requisitos';
  return null;
}
