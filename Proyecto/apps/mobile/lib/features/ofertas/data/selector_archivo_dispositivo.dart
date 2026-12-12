import 'package:file_picker/file_picker.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import '../domain/lista_ia.dart';

// Foto (cámara o galería) con image_picker y PDF con file_picker.
//
// La foto se achica en el teléfono antes de subirla: lado mayor de 2000 px y
// JPEG al 80 %. Una foto de celular de 12 MP (4 a 8 MB) queda en unos
// 300 KB a 1 MB: entra holgada en el tope de 5 MB del backend, sube rápido
// con datos móviles y la IA la lee igual de bien (el modelo reduce las
// imágenes grandes de todas formas).
//
// Permisos: la cámara se abre con la app de cámara del sistema
// (ACTION_IMAGE_CAPTURE) y la galería con el selector de fotos de Android,
// así que la app no pide el permiso CAMERA ni el de leer el almacenamiento
// (ver AndroidManifest.xml).
class SelectorArchivoDispositivo implements SelectorArchivoListaIA {
  SelectorArchivoDispositivo({ImagePicker? picker}) : _picker = picker ?? ImagePicker();

  final ImagePicker _picker;

  static const ladoMayor = 2000.0;
  static const calidadJpeg = 80;

  @override
  Future<ArchivoListaIA?> elegir(FuenteListaIA fuente) async {
    try {
      return switch (fuente) {
        FuenteListaIA.camara => await _foto(ImageSource.camera),
        FuenteListaIA.galeria => await _foto(ImageSource.gallery),
        FuenteListaIA.pdf => await _pdf(),
        FuenteListaIA.texto => null,
      };
    } on PlatformException catch (e) {
      if (e.code.contains('camera_access_denied') || e.code.contains('photo_access_denied')) {
        throw const SeleccionArchivoFallida(
            'Cotizapp no tiene permiso para usar la cámara o tus fotos. Actívalo en los ajustes del teléfono.');
      }
      throw const SeleccionArchivoFallida('No se pudo abrir la cámara o el archivo. Inténtalo de nuevo.');
    }
  }

  Future<ArchivoListaIA?> _foto(ImageSource origen) async {
    final x = await _picker.pickImage(
      source: origen,
      maxWidth: ladoMayor,
      maxHeight: ladoMayor,
      imageQuality: calidadJpeg,
      requestFullMetadata: false,
    );
    if (x == null) return null;
    final bytes = await x.readAsBytes();
    final tipo = TipoArchivoListaIA.deBytes(bytes);
    // HEIC, WebP u otro formato que el picker no convirtió.
    if (tipo == null || tipo == TipoArchivoListaIA.pdf) {
      throw const SeleccionArchivoFallida('Esa imagen no es JPG ni PNG. Sácale una foto con la cámara o elige otra.');
    }
    return ArchivoListaIA(nombre: x.name, bytes: bytes, tipo: tipo);
  }

  Future<ArchivoListaIA?> _pdf() async {
    final f = await FilePicker.pickFile(type: FileType.custom, allowedExtensions: const ['pdf']);
    if (f == null) return null;
    final bytes = await f.readAsBytes();
    if (TipoArchivoListaIA.deBytes(bytes) != TipoArchivoListaIA.pdf) {
      throw const SeleccionArchivoFallida('Ese archivo no es un PDF. Elige otro o sácale una foto a la lista.');
    }
    return ArchivoListaIA(nombre: f.name, bytes: bytes, tipo: TipoArchivoListaIA.pdf);
  }
}
