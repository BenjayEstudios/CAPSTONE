import 'orden.dart';

abstract interface class OrdenesRepository {
  // GET /ordenes?estado&pagina&tamano. estado filtra la orden (cliente) o el
  // envío (proveedor).
  Future<PaginaOrdenes> listar({String? estado, int pagina = 1, int tamano = 50});

  // GET /ordenes/:id, con líneas y dirección.
  Future<Orden> obtener(int id);

  // PATCH /ordenes/envios/:id/estado. Devuelve el estado nuevo del envío, el
  // de la orden recalculado y, al despachar, el código de seguimiento del
  // courier (envioCourier, KAN-215; null si no hubo).
  Future<({EstadoEnvio envio, EstadoOrden orden, String? codigoSeguimiento})> cambiarEstadoEnvio(
      int envioId, EstadoEnvio estado);

  // POST /ordenes/envios/:id/calificacion (pendiente en el backend).
  Future<void> calificarEnvio(int envioId, {required int puntaje, String? comentario});
}
