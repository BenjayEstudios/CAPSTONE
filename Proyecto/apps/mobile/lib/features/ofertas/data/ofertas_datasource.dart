import '../domain/lista_ia.dart';

// Endpoints de ofertas del proveedor (apps/backend/src/routes/ofertas,
// KAN-146) que usa la app (KAN-229), y la carga de la lista con IA
// (KAN-236, en la app desde el 2026-12-12).
abstract interface class OfertasDatasource {
  // GET /ofertas -> {items, total, pagina, tamano}
  Future<Map<String, dynamic>> listar(Map<String, dynamic> query);

  // PATCH /ofertas/:id -> {oferta, revisionPrecio}
  Future<Map<String, dynamic>> actualizar(int id, Map<String, dynamic> body);

  // POST /ofertas/importar-ia?simular=true: multipart "archivo" (foto o PDF)
  // o JSON {texto} -> ResultadoImportacionIADto. No guarda nada.
  Future<Map<String, dynamic>> leerListaIA(EntradaListaIA entrada);

  // POST /ofertas/importar-ia?simular=false con JSON {filas}: aplica las
  // filas confirmadas sin volver a llamar a la IA.
  Future<Map<String, dynamic>> aplicarListaIA(List<Map<String, dynamic>> filas);
}
