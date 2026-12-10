// Endpoints de ofertas del proveedor (apps/backend/src/routes/ofertas,
// KAN-146) que usa la app (KAN-229).
abstract interface class OfertasDatasource {
  // GET /ofertas -> {items, total, pagina, tamano}
  Future<Map<String, dynamic>> listar(Map<String, dynamic> query);

  // PATCH /ofertas/:id -> {oferta, revisionPrecio}
  Future<Map<String, dynamic>> actualizar(int id, Map<String, dynamic> body);
}
