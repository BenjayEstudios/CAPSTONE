import 'lista_ia.dart';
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

  // Cargar la lista con IA (KAN-236). leer = POST /ofertas/importar-ia
  // ?simular=true: no guarda nada. Errores del backend con su code:
  // IA_NO_CONFIGURADA (503), RATE_LIMIT (429), ARCHIVO_DEMASIADO_GRANDE o
  // FST_REQ_FILE_TOO_LARGE (413), LISTA_SIN_FILAS (422), ARCHIVO_INVALIDO
  // (400), PROVEEDOR_EN_REVISION (403).
  Future<ResultadoImportacionIA> leerListaConIA(EntradaListaIA entrada);

  // simular=false con las filas que el distribuidor dejó marcadas.
  Future<ResultadoImportacionIA> aplicarListaConIA(List<FilaConfirmadaIA> filas);
}
