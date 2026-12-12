import 'dart:io';
import 'dart:typed_data';

import 'package:cotizapp_mobile/core/error/failure.dart';
import 'package:cotizapp_mobile/features/ofertas/data/ofertas_remote_datasource.dart';
import 'package:cotizapp_mobile/features/ofertas/data/ofertas_repository_impl.dart';
import 'package:cotizapp_mobile/features/ofertas/domain/lista_ia.dart';
import 'package:cotizapp_mobile/features/ofertas/domain/oferta_proveedor.dart';
import 'package:flutter_test/flutter_test.dart';

import 'ofertas_api_local_test.dart' show apiLocal, sesionLosAndes;

// Cargar la lista con IA (KAN-236) contra un backend LOCAL de verdad, con el
// seed recién cargado y SIN IA real: el backend tiene que correr con
// IA_EXTRACTOR=falso (la foto devuelve la lista de ejemplo y el texto se lee
// sin IA). Prueba el multipart de la foto, el JSON del texto y aplicar las
// filas confirmadas. No corre por defecto:
//
//   flutter test test/integracion --dart-define=API_LOCAL=http://127.0.0.1:8810
//
// Nunca contra QA ni una base compartida: cambia el precio y el cupo de la
// leche de Los Andes y los deja como estaban.
const _skip = apiLocal == '' ? 'Solo con --dart-define=API_LOCAL=<backend local sembrado, IA_EXTRACTOR=falso>' : null;

void main() {
  setUp(() => HttpOverrides.global = null);

  test('foto (multipart), texto (JSON) y aplicar las filas confirmadas', () async {
    final repo = OfertasRepositoryImpl(OfertasRemoteDatasource(await sesionLosAndes()));

    // Solo la firma de un JPEG: el extractor falso no lee la imagen.
    final foto = ArchivoListaIA(
        nombre: 'lista.jpg',
        bytes: Uint8List.fromList([0xff, 0xd8, 0xff, 0xe0, ...List.filled(64, 0)]),
        tipo: TipoArchivoListaIA.jpeg);
    final r = await repo.leerListaConIA(foto);
    expect(r.simulacion, isTrue);
    expect(r.modelo, 'falso');
    expect(r.totalFilas, 6);
    final aceite = r.filas.first;
    expect(aceite.productoAsociado!.sku, 'ACE-0001');
    expect(aceite.accion, AccionFilaIA.actualizar);
    expect(aceite.confianza, NivelConfianza.alta);
    expect(r.filas.last.accion, AccionFilaIA.noEncontrado);

    // Un archivo que no es foto ni PDF.
    await expectLater(
      repo.leerListaConIA(ArchivoListaIA(
          nombre: 'lista.gif', bytes: Uint8List.fromList('GIF89a'.codeUnits), tipo: TipoArchivoListaIA.jpeg)),
      throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'ARCHIVO_INVALIDO')),
    );

    final antes = (await repo.listar(texto: 'leche entera')).items.single;
    final texto = await repo.leerListaConIA(const TextoListaIA('Leche entera | Colún | Caja 1 L | 12.990 | 12 | 50'));
    final leche = texto.filas.single;
    expect(leche.productoAsociado!.id, antes.productoId);
    expect(leche.accion, AccionFilaIA.actualizar);

    try {
      final a = await repo.aplicarListaConIA([FilaConfirmadaIA.de(leche)]);
      expect(a.simulacion, isFalse);
      expect(a.modelo, isNull);
      expect(a.resumen.actualizadas, 1);
      final despues = (await repo.listar(texto: 'leche entera')).items.single;
      expect((despues.precioCaja, despues.cajasDisponibles), (12990, 50));
    } finally {
      await repo.actualizar(antes.id,
          CambiosOferta(precioCaja: antes.precioCaja, cambiaCupo: true, cajasDisponibles: antes.cajasDisponibles));
    }
  }, skip: _skip);
}
