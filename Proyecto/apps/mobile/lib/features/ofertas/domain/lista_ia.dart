import 'dart:typed_data';

// Cargar la lista de precios con IA desde la app (KAN-236 en la web, en la
// app desde el 2026-12-12). POST /ofertas/importar-ia?simular=true|false:
// el distribuidor saca una foto (o elige una de la galería, un PDF o pega el
// texto), la IA lee cada producto con su precio por caja, el backend lo
// asocia a un producto del catálogo con una confianza y lo simula con las
// mismas reglas que "Importar desde Excel". Aplicar reenvía las filas
// marcadas, sin volver a leer el archivo. Forma de la respuesta:
// ResultadoImportacionIADto (packages/domain/src/dtos/importar-ofertas-ia.dto.ts).

// Límite del backend para la foto o el PDF (LIMITES_LISTA_IA.maxBytes y
// UPLOADS_MAX_MB): 5 MB.
const maxBytesListaIA = 5 * 1024 * 1024;

// Límite del texto pegado (LIMITES_LISTA_IA.maxCaracteresTexto).
const maxCaracteresListaIA = 60000;

enum NivelConfianza {
  alta('alta', 'Confianza alta'),
  media('media', 'Confianza media'),
  baja('baja', 'Confianza baja');

  const NivelConfianza(this.codigo, this.etiqueta);
  final String codigo;
  final String etiqueta;

  static NivelConfianza desdeCodigo(String codigo) =>
      values.firstWhere((e) => e.codigo == codigo, orElse: () => throw FormatException('confianza: $codigo'));
}

// Qué pasa (o pasaría) con la fila: la acción de la importación de KAN-227 o
// "no encontrado" si no hubo un producto parecido en el catálogo.
enum AccionFilaIA {
  crear('crear', 'Se crea', 'Creada'),
  actualizar('actualizar', 'Se actualiza', 'Actualizada'),
  sinCambios('sin_cambios', 'Sin cambios', 'Sin cambios'),
  error('error', 'Error', 'Error'),
  noEncontrado('no_encontrado', 'No encontrado', 'No encontrado');

  const AccionFilaIA(this.codigo, this.enSimulacion, this.aplicada);
  final String codigo;
  final String enSimulacion;
  final String aplicada;

  static AccionFilaIA desdeCodigo(String codigo) =>
      values.firstWhere((e) => e.codigo == codigo, orElse: () => throw FormatException('accion: $codigo'));
}

// Una fila tal como la leyó la IA. Montos en CLP enteros.
class FilaListaExtraida {
  const FilaListaExtraida({
    required this.nombre,
    required this.precioCaja,
    required this.confianza,
    this.marca,
    this.formato,
    this.unidadesPorCaja,
    this.cajasDisponibles,
    this.sku,
    this.ean,
    this.nota,
  });

  final String nombre;
  final String? marca;
  final String? formato;
  // Precio de UNA caja (o del bulto de venta).
  final int precioCaja;
  final int? unidadesPorCaja;
  // Cupo Cotizapp, si la lista lo trae.
  final int? cajasDisponibles;
  final String? sku;
  final String? ean;
  // Qué tan segura está la lectura de esta fila.
  final NivelConfianza confianza;
  // Lo que la IA quiere advertir (ej. "precio por unidad convertido a caja").
  final String? nota;

  // Viaja de vuelta tal cual al aplicar (filaListaExtraidaSchema).
  Map<String, dynamic> toJson() => {
        'nombre': nombre,
        'marca': marca,
        'formato': formato,
        'precioCaja': precioCaja,
        'unidadesPorCaja': unidadesPorCaja,
        'cajasDisponibles': cajasDisponibles,
        'sku': sku,
        'ean': ean,
        'confianza': confianza.codigo,
        'nota': nota,
      };
}

// El producto del catálogo maestro al que se asoció la fila.
class ProductoAsociadoIA {
  const ProductoAsociadoIA({required this.id, required this.sku, required this.nombre, this.marca, this.formato});
  final int id;
  final String sku;
  final String nombre;
  final String? marca;
  final String? formato;
}

class FilaImportacionIA {
  const FilaImportacionIA({
    required this.fila,
    required this.accion,
    required this.extraida,
    this.productoAsociado,
    this.confianza,
    this.cambios = const [],
    this.aviso,
    this.revisionPrecio = false,
    this.error,
  });

  // Número de la fila en la lista (desde 1).
  final int fila;
  final AccionFilaIA accion;
  final FilaListaExtraida extraida;
  // null = no hubo un producto parecido en el catálogo.
  final ProductoAsociadoIA? productoAsociado;
  // La menor entre la de lectura y la de asociación. null si no se encontró.
  final NivelConfianza? confianza;
  // "precio $49.960 -> $48.960", "cajas 40 -> 35".
  final List<String> cambios;
  final String? aviso;
  // El precio por unidad supera el tope de la ficha: se abre (o abriría) un
  // caso de revisión.
  final bool revisionPrecio;
  final String? error;

  // Solo se puede aplicar lo que la importación crearía o actualizaría.
  bool get aplicable => (accion == AccionFilaIA.crear || accion == AccionFilaIA.actualizar) && productoAsociado != null;
}

class ResumenImportacionIA {
  const ResumenImportacionIA({
    required this.creadas,
    required this.actualizadas,
    required this.sinCambios,
    required this.errores,
    required this.noEncontradas,
  });
  final int creadas;
  final int actualizadas;
  final int sinCambios;
  final int errores;
  final int noEncontradas;
}

class ResultadoImportacionIA {
  const ResultadoImportacionIA({
    required this.simulacion,
    required this.totalFilas,
    required this.resumen,
    required this.filas,
    this.modelo,
  });

  // true = solo se validó; no se guardó nada.
  final bool simulacion;
  final int totalFilas;
  final ResumenImportacionIA resumen;
  final List<FilaImportacionIA> filas;
  // Quién leyó la lista (modelo de IA o "falso"); null al aplicar.
  final String? modelo;

  List<FilaImportacionIA> get aplicables => [
        for (final f in filas)
          if (f.aplicable) f
      ];
}

// La lista que se sube: una foto (JPEG o PNG), un PDF, o el texto pegado.
sealed class EntradaListaIA {
  const EntradaListaIA();
}

class ArchivoListaIA extends EntradaListaIA {
  const ArchivoListaIA({required this.nombre, required this.bytes, required this.tipo});
  final String nombre;
  final Uint8List bytes;
  final TipoArchivoListaIA tipo;

  int get tamano => bytes.length;
}

class TextoListaIA extends EntradaListaIA {
  const TextoListaIA(this.texto);
  final String texto;
}

enum TipoArchivoListaIA {
  jpeg('image/jpeg'),
  png('image/png'),
  pdf('application/pdf');

  const TipoArchivoListaIA(this.mime);
  final String mime;

  bool get esImagen => this != pdf;

  // Por los primeros bytes, como tipoDeArchivoLista del backend (no por el
  // nombre). null si no es JPEG, PNG ni PDF.
  static TipoArchivoListaIA? deBytes(Uint8List b) {
    bool empieza(List<int> firma) =>
        b.length >= firma.length && [for (var i = 0; i < firma.length; i++) b[i] == firma[i]].every((x) => x);
    if (empieza(const [0xff, 0xd8, 0xff])) return jpeg;
    if (empieza(const [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return png;
    if (empieza(const [0x25, 0x50, 0x44, 0x46, 0x2d])) return pdf;
    return null;
  }
}

// Lo que se reenvía al aplicar: la fila que el distribuidor dejó marcada,
// con el producto que se le asoció (filaConfirmadaIASchema).
class FilaConfirmadaIA {
  const FilaConfirmadaIA({required this.fila, required this.productoId, required this.extraida, this.confianza});
  final int fila;
  final int productoId;
  final FilaListaExtraida extraida;
  final NivelConfianza? confianza;

  factory FilaConfirmadaIA.de(FilaImportacionIA f) =>
      FilaConfirmadaIA(fila: f.fila, productoId: f.productoAsociado!.id, extraida: f.extraida, confianza: f.confianza);

  Map<String, dynamic> toJson() => {
        'fila': fila,
        'productoId': productoId,
        'extraida': extraida.toJson(),
        'confianza': confianza?.codigo,
      };
}

// De dónde sale la lista.
enum FuenteListaIA { camara, galeria, pdf, texto }

// Puerto para elegir la foto o el PDF en el teléfono (cámara, galería o
// archivos). La implementación usa image_picker y file_picker
// (data/selector_archivo_dispositivo.dart); los tests la reemplazan.
abstract interface class SelectorArchivoListaIA {
  // null si el usuario canceló. Lanza SeleccionArchivoFallida si no se pudo
  // (permiso de cámara negado, formato que no es JPG, PNG ni PDF).
  Future<ArchivoListaIA?> elegir(FuenteListaIA fuente);
}

class SeleccionArchivoFallida implements Exception {
  const SeleccionArchivoFallida(this.mensaje);
  final String mensaje;

  @override
  String toString() => mensaje;
}
