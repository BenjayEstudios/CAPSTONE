import 'seguimiento.dart';

abstract interface class SeguimientoRepository {
  // GET /ordenes/envios/:id/seguimiento. null si el envío no se despachó por
  // courier (404 SIN_ENVIO_COURIER); los demás errores suben como Failure.
  Future<SeguimientoEnvio?> obtener(int envioId);
}
