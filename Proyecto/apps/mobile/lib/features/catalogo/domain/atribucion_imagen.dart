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

  // Solo las licencias que exigen atribución traen licenciaUrl (las CC BY-SA
  // de Open Food Facts). Las fotos referenciales (Jumbo.cl, Unsplash) no la
  // traen y no se muestran, igual que en la web.
  bool get exigida => licenciaUrl?.trim().isNotEmpty ?? false;

  // El autor solo si viene y no repite la fuente (autor "Jumbo.cl" con fuente
  // "Jumbo.cl" no se repite).
  String? get autorVisible {
    final a = autor?.trim();
    if (a == null || a.isEmpty || a.toLowerCase() == fuente.trim().toLowerCase()) return null;
    return a;
  }

  // "Foto: Open Food Facts (autor) · CC BY-SA 3.0"
  String get texto => [
        'Foto: $fuente${autorVisible != null ? ' ($autorVisible)' : ''}',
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
