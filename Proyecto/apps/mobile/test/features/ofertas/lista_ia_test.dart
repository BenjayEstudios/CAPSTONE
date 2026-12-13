import 'dart:convert';
import 'dart:typed_data';

import 'package:cotizapp_mobile/core/error/failure.dart';
import 'package:cotizapp_mobile/core/fake/fake_backend.dart';
import 'package:cotizapp_mobile/features/catalogo/data/catalogo_fake_datasource.dart';
import 'package:cotizapp_mobile/features/ofertas/data/ofertas_fake_datasource.dart';
import 'package:cotizapp_mobile/features/ofertas/data/ofertas_remote_datasource.dart';
import 'package:cotizapp_mobile/features/ofertas/data/ofertas_repository_impl.dart';
import 'package:cotizapp_mobile/features/ofertas/domain/lista_ia.dart';
import 'package:cotizapp_mobile/features/ofertas/presentation/lista_ia_providers.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/api_simulada.dart';

// Usuarios del seed: 4 = ventas@losandes.test (Los Andes, org 2),
// 7 = contacto@laspalmas.test (Las Palmas, en revisión).
const losAndes = 4, lasPalmas = 7;

// Un JPEG mínimo (solo la firma: el fake, como el extractor falso, no lo lee).
final fotoJpeg = Uint8List.fromList([0xff, 0xd8, 0xff, 0xe0, ...List.filled(64, 0)]);
ArchivoListaIA foto([Uint8List? bytes]) =>
    ArchivoListaIA(nombre: 'lista.jpg', bytes: bytes ?? fotoJpeg, tipo: TipoArchivoListaIA.jpeg);

void main() {
  group('fake (IA_EXTRACTOR=falso sobre el seed de la app)', () {
    late FakeBackend backend;
    OfertasRepositoryImpl repoDe(int usuario) => OfertasRepositoryImpl(OfertasFakeDatasource(backend, () => usuario));

    setUp(() => backend = FakeBackend(ahora: () => DateTime.utc(2026, 12, 12, 12)));

    test('una foto lee la lista de ejemplo: 3 se actualizan, 2 se crean y 1 no está en el catálogo', () async {
      final r = await repoDe(losAndes).leerListaConIA(foto());
      expect(r.simulacion, isTrue);
      expect(r.modelo, 'falso');
      expect(r.totalFilas, 6);
      expect(
          (r.resumen.creadas, r.resumen.actualizadas, r.resumen.sinCambios, r.resumen.errores, r.resumen.noEncontradas),
          (2, 3, 0, 0, 1));

      final aceite = r.filas[0];
      expect(aceite.accion, AccionFilaIA.actualizar);
      expect(aceite.productoAsociado!.sku, 'ACE-0001');
      expect(aceite.confianza, NivelConfianza.alta);
      expect(aceite.cambios, [r'precio $49.960 -> $48.960', 'cajas 40 -> 35']);

      // El azúcar se asocia por SKU; la mozzarella hereda la confianza media de la lectura.
      expect(r.filas[2].productoAsociado!.nombre, 'Azúcar granulada');
      expect(r.filas[4].accion, AccionFilaIA.crear);
      expect(r.filas[4].confianza, NivelConfianza.media);
      expect(r.filas[4].extraida.nota, contains('convertido a caja'));

      final soya = r.filas[5];
      expect(soya.accion, AccionFilaIA.noEncontrado);
      expect(soya.productoAsociado, isNull);
      expect(soya.aplicable, isFalse);
      expect(r.aplicables, hasLength(5));

      // La simulación no guarda nada.
      final ofertas = await repoDe(losAndes).listar();
      expect(ofertas.total, 13);
      expect(ofertas.items.firstWhere((o) => o.sku == 'ACE-0001').precioCaja, 49960);
    });

    test('aplicar las filas marcadas crea y actualiza las ofertas, y el comprador las ve', () async {
      final repo = repoDe(losAndes);
      final r = await repo.leerListaConIA(foto());
      // Sin la crema (fila 4).
      final filas = [
        for (final f in r.aplicables)
          if (f.fila != 4) FilaConfirmadaIA.de(f)
      ];
      final a = await repo.aplicarListaConIA(filas);
      expect(a.simulacion, isFalse);
      expect(a.modelo, isNull);
      expect((a.resumen.creadas, a.resumen.actualizadas, a.resumen.noEncontradas), (1, 3, 0));
      expect(a.filas.map((f) => f.accion.aplicada), ['Actualizada', 'Actualizada', 'Actualizada', 'Creada']);

      final ofertas = (await repo.listar()).items;
      expect(ofertas, hasLength(14));
      final aceite = ofertas.firstWhere((o) => o.sku == 'ACE-0001');
      expect((aceite.precioCaja, aceite.cajasDisponibles), (48960, 35));
      final mozzarella = ofertas.firstWhere((o) => o.sku == 'QUE-0002');
      expect((mozzarella.precioCaja, mozzarella.unidadesPorCaja, mozzarella.cajasDisponibles, mozzarella.estado.codigo),
          (52740, 6, 15, 'publicada'));
      expect(ofertas.where((o) => o.sku == 'CRE-0001'), isEmpty);

      // La oferta nueva aparece en el comparador del comprador.
      final ficha =
          await CatalogoFakeDatasource(backend: backend, latencia: Duration.zero).producto(8, origen: 'directo');
      expect(
          (ficha['ofertas'] as List).map((o) => (o as Map)['proveedor']['nombre']), contains('Los Andes Food Service'));

      // Volver a leer la misma lista: lo aplicado queda "Sin cambios".
      final otra = await repo.leerListaConIA(foto());
      expect(otra.resumen.sinCambios, 4);
      expect(otra.resumen.creadas, 1);
    });

    test('el texto pegado se lee sin IA, con encabezados o en el orden por defecto', () async {
      final r = await repoDe(losAndes).leerListaConIA(const TextoListaIA('''
Producto | Marca | Formato | Precio caja | Unidades | Stock
Leche entera | Colún | Caja 1 L | \$12.990 | 12 | 50
Lentejas 6 mm | | Bolsa 1 kg | 26.500 | 10 |
Caviar de esturión | | | 990.000 | 1 |
'''));
      expect(r.totalFilas, 3);
      expect(r.filas[0].accion, AccionFilaIA.actualizar);
      expect(r.filas[0].cambios, [r'precio $13.080 -> $12.990', 'cajas 20 -> 50']);
      expect(r.filas[1].productoAsociado!.sku, 'LEG-0001');
      expect(r.filas[2].accion, AccionFilaIA.noEncontrado);
    });

    test('errores de toda la carga: archivo inválido, vacío, sin filas y empresa en revisión', () async {
      final repo = repoDe(losAndes);
      await expectLater(
        repo.leerListaConIA(ArchivoListaIA(
            nombre: 'x.gif', bytes: Uint8List.fromList(utf8.encode('GIF89a')), tipo: TipoArchivoListaIA.jpeg)),
        throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'ARCHIVO_INVALIDO')),
      );
      await expectLater(repo.leerListaConIA(const TextoListaIA('   ')),
          throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'ARCHIVO_VACIO')));
      await expectLater(repo.leerListaConIA(const TextoListaIA('hola, sin precios')),
          throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'LISTA_SIN_FILAS')));
      await expectLater(
          repo.leerListaConIA(foto(Uint8List.fromList([0xff, 0xd8, 0xff, ...List.filled(maxBytesListaIA, 0)]))),
          throwsA(isA<ServerFailure>().having((f) => f.status, 'status', 413)));
      await expectLater(repoDe(lasPalmas).leerListaConIA(foto()),
          throwsA(isA<ForbiddenFailure>().having((f) => f.code, 'code', 'PROVEEDOR_EN_REVISION')));
    });

    test('un producto repetido en la lista es un error de esa fila', () async {
      final r = await repoDe(losAndes).leerListaConIA(const TextoListaIA('''
Leche entera | Colún | Caja 1 L | 12.990 | 12 | 50
Leche entera | Colún | Caja 1 L | 12.500 | 12 | 40
'''));
      expect(r.filas.map((f) => f.accion), [AccionFilaIA.actualizar, AccionFilaIA.error]);
      expect(r.filas.last.error, 'El producto ya aparece en la fila 1');
    });

    test('un precio sobre el tope de la ficha es un error de la fila, no de la carga', () async {
      // Leche: referencia $1.190 por unidad + 30 % = $1.547; la caja de 12 sale a $2.000 c/u.
      final r = await repoDe(losAndes)
          .leerListaConIA(const TextoListaIA('Leche entera | Colún | Caja 1 L | 24.000 | 12 | 10'));
      expect(r.filas.single.accion, AccionFilaIA.error);
      expect(r.filas.single.error, contains('supera el tope'));
      expect(r.aplicables, isEmpty);
    });
  });

  group('API (POST /ofertas/importar-ia)', () {
    final respuesta = {
      'simulacion': true,
      'totalFilas': 1,
      'resumen': {'creadas': 0, 'actualizadas': 1, 'sinCambios': 0, 'errores': 0, 'noEncontradas': 0},
      'modelo': 'claude-opus-5-5',
      'filas': [
        {
          'fila': 1,
          'sku': 'ACE-0001',
          'ean': null,
          'producto': 'Aceite vegetal maravilla',
          'accion': 'actualizar',
          'ofertaId': 1,
          'estado': 'publicada',
          'cambios': [r'precio $49.960 -> $48.960'],
          'extraida': {
            'nombre': 'Aceite vegetal maravilla',
            'marca': 'Belmont',
            'formato': 'Bidon 5 L',
            'precioCaja': 48960,
            'unidadesPorCaja': 4,
            'cajasDisponibles': null,
            'sku': null,
            'ean': null,
            'confianza': 'alta',
            'nota': null,
          },
          'productoAsociado': {
            'id': 1,
            'sku': 'ACE-0001',
            'ean': null,
            'nombre': 'Aceite vegetal maravilla',
            'marca': 'Belmont',
            'formato': 'Bidón 5 L'
          },
          'asociacion': {'via': 'nombre', 'confianza': 'alta'},
          'confianza': 'alta',
        }
      ],
    };

    test('la foto va en multipart "archivo" con simular=true y la respuesta se parsea', () async {
      final api = ApiSimulada({'POST /ofertas/importar-ia': (200, respuesta)});
      final repo = OfertasRepositoryImpl(OfertasRemoteDatasource(api.cliente()));
      final r = await repo.leerListaConIA(foto());

      final pedido = api.pedidos.single;
      expect(pedido.queryParameters, {'simular': 'true'});
      expect(pedido.receiveTimeout, tiempoMaximoListaIA);
      final form = pedido.data as FormData;
      expect(form.files.single.key, 'archivo');
      expect(form.files.single.value.filename, 'lista.jpg');
      expect(form.files.single.value.contentType.toString(), 'image/jpeg');

      expect(r.modelo, 'claude-opus-5-5');
      expect(r.filas.single.productoAsociado!.formato, 'Bidón 5 L');
      expect(r.filas.single.aplicable, isTrue);
    });

    test('el texto va como JSON y aplicar reenvía las filas confirmadas con simular=false', () async {
      final api = ApiSimulada({'POST /ofertas/importar-ia': (200, respuesta)});
      final repo = OfertasRepositoryImpl(OfertasRemoteDatasource(api.cliente()));
      final r = await repo.leerListaConIA(const TextoListaIA('Aceite | Belmont | Bidon 5 L | 48960'));
      expect(api.pedidos.last.data, {'texto': 'Aceite | Belmont | Bidon 5 L | 48960'});

      await repo.aplicarListaConIA([FilaConfirmadaIA.de(r.filas.single)]);
      final aplicar = api.pedidos.last;
      expect(aplicar.queryParameters, {'simular': 'false'});
      final fila = ((aplicar.data as Map)['filas'] as List).single as Map;
      expect(fila['fila'], 1);
      expect(fila['productoId'], 1);
      expect(fila['confianza'], 'alta');
      expect((fila['extraida'] as Map)['precioCaja'], 48960);
    });

    Future<String> mensajePara(int status, Object? body) async {
      final api = ApiSimulada({'POST /ofertas/importar-ia': (status, body)});
      try {
        await OfertasRepositoryImpl(OfertasRemoteDatasource(api.cliente())).leerListaConIA(foto());
      } catch (e) {
        return mensajeErrorListaIA(e);
      }
      fail('no falló');
    }

    Map<String, dynamic> error(String code, String message) => {
          'error': {'code': code, 'message': message}
        };

    test('cada error del backend tiene un mensaje claro', () async {
      expect(await mensajePara(503, error('IA_NO_CONFIGURADA', 'La carga con IA no esta configurada en este entorno')),
          mensajeIANoConfigurada);
      expect(await mensajePara(429, error('RATE_LIMIT', 'Demasiadas solicitudes, intenta mas tarde')),
          contains('límite de lecturas con IA'));
      // El 413 de Nginx trae el mismo sobre; uno sin cuerpo se reconoce por el status.
      expect(await mensajePara(413, error('FST_REQ_FILE_TOO_LARGE', 'El archivo supera el tamaño máximo permitido')),
          mensajeArchivoGrande);
      expect(await mensajePara(413, null), mensajeArchivoGrande);
      expect(await mensajePara(422, error('LISTA_SIN_FILAS', 'No se encontraron productos')), mensajeListaIlegible);
      expect(await mensajePara(403, error('PROVEEDOR_EN_REVISION', 'Tu empresa esta en revision')),
          contains('en revisión'));
      expect(await mensajePara(504, null), contains('tardó demasiado'));
      expect(await mensajePara(502, error('IA_NO_DISPONIBLE', 'El servicio de IA tardo demasiado.')),
          'El servicio de IA tardo demasiado.');
    });
  });

  test('el tipo del archivo se reconoce por los primeros bytes', () {
    expect(TipoArchivoListaIA.deBytes(fotoJpeg), TipoArchivoListaIA.jpeg);
    expect(TipoArchivoListaIA.deBytes(Uint8List.fromList([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
        TipoArchivoListaIA.png);
    expect(TipoArchivoListaIA.deBytes(Uint8List.fromList(utf8.encode('%PDF-1.7'))), TipoArchivoListaIA.pdf);
    expect(TipoArchivoListaIA.deBytes(Uint8List.fromList(utf8.encode('GIF89a'))), isNull);
  });
}
