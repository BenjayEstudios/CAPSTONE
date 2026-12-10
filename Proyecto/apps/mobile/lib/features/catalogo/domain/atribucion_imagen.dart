// Origen y licencia de una foto ajena (KAN-222), p. ej. Open Food Facts
// (CC BY-SA 3.0): la licencia exige mostrarlos donde se ve la foto. Viene en
// `imagenAtribucion` de GET /catalogo/productos/:id; null si la foto es propia.
class AtribucionImagen {
  const AtribucionImagen({
    required this.fuente,
    required this.licencia,
    this.autor,
    this.licenciaUrl,
    this.urlFuente,
  });

  final String fuente;
  final String licencia;
  final String? autor;
  final String? licenciaUrl;
  final String? urlFuente;

  // "Foto: Open Food Facts (autor) · CC BY-SA 3.0"
  String get texto => [
        'Foto: $fuente${autor != null && autor!.isNotEmpty ? ' ($autor)' : ''}',
        licencia,
      ].join(' · ');

  // Null si falta o no trae fuente y licencia (no se inventa una atribución).
  static AtribucionImagen? desdeJson(Object? j) {
    if (j is! Map) return null;
    final fuente = j['fuente'];
    final licencia = j['licencia'];
    if (fuente is! String || licencia is! String) return null;
    return AtribucionImagen(
      fuente: fuente,
      licencia: licencia,
      autor: j['autor'] as String?,
      licenciaUrl: j['licenciaUrl'] as String?,
      urlFuente: j['urlFuente'] as String?,
    );
  }
}
