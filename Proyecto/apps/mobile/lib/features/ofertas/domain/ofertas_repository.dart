import 'oferta_proveedor.dart';

// Puerto de las ofertas del distribuidor (KAN-229). Siempre sobre las de la
// organización de la sesión: el backend responde 404 a una oferta ajena.
abstract interface class OfertasRepository {
  // GET /ofertas?estado&q&pagina&tamano (tamano máximo 100).
  Future<PaginaOfertas> listar({EstadoOferta? estado, String? texto, int pagina = 1, int tamano = 100});

  // PATCH /ofertas/:id: pausar, reanudar o publicar (estado), precio por caja
  // y cupo. Errores del backend como ValidationFailure con su code
  // (PRECIO_SOBRE_TOPE, PROVEEDOR_NO_ACTIVO, VALIDACION).
  Future<ResultadoCambioOferta> actualizar(int id, CambiosOferta cambios);
}
