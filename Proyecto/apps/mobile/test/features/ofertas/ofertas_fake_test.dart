import 'package:cotizapp_mobile/core/error/failure.dart';
import 'package:cotizapp_mobile/core/fake/fake_backend.dart';
import 'package:cotizapp_mobile/features/catalogo/data/catalogo_fake_datasource.dart';
import 'package:cotizapp_mobile/features/ofertas/data/ofertas_fake_datasource.dart';
import 'package:cotizapp_mobile/features/ofertas/data/ofertas_repository_impl.dart';
import 'package:cotizapp_mobile/features/ofertas/domain/oferta_proveedor.dart';
import 'package:flutter_test/flutter_test.dart';

// Usuarios del seed: 4 = ventas@losandes.test (Los Andes, org 2),
// 5 = pedidos@vallecentral.test (org 3), 8 = compras@elfogon.test.
const losAndes = 4, valleCentral = 5, elFogon = 8;
// Oferta 1: aceite vegetal de Los Andes, caja de 4 a $49.960, 40 cajas.
const aceite = 1;

void main() {
  late FakeBackend backend;
  OfertasRepositoryImpl repoDe(int usuario) =>
      OfertasRepositoryImpl(OfertasFakeDatasource(backend, () => usuario));

  setUp(() => backend = FakeBackend(ahora: () => DateTime.utc(2026, 12, 10, 12)));

  test('lista solo las ofertas del proveedor de la sesión, con filtro por estado y texto', () async {
    final andes = await repoDe(losAndes).listar();
    expect(andes.total, 13);
    // 12 publicadas y los guantes de nitrilo (oferta 34) pausados: el producto
    // quedó archivado en el catálogo solo de alimentos (KAN-222).
    expect(andes.items.where((o) => o.estado == EstadoOferta.publicada), hasLength(12));
    expect(andes.items.where((o) => o.estado == EstadoOferta.pausada).map((o) => o.id), [34]);
    expect((await repoDe(losAndes).listar(estado: EstadoOferta.publicada)).total, 12);
    expect((await repoDe(losAndes).listar(estado: EstadoOferta.pausada)).items.single.nombreProducto,
        'Guantes de nitrilo talla M');
    // Mismo orden que el backend recién sembrado: actualizadaEn desc, luego id desc.
    expect(andes.items.first.id, 34);

    final valle = await repoDe(valleCentral).listar(estado: EstadoOferta.pausada);
    // La bebida cola, y desde el 12-12 la palta y el tomate (Frutas y verduras
    // despublicada: sus ofertas quedan pausadas, como en seed.ts).
    expect(valle.items.map((o) => o.nombreProducto), ['Bebida cola', 'Tomate larga vida', 'Palta Hass calibre 18']);

    // Sin distinguir tildes ni mayúsculas, por nombre o SKU.
    expect((await repoDe(losAndes).listar(texto: 'ACEITE')).total, 2);
    expect((await repoDe(losAndes).listar(texto: 'pechuga')).items.single.nombreProducto,
        'Pechuga de pollo deshuesada IQF');
    expect((await repoDe(losAndes).listar(texto: 'ace-0001')).items.single.id, aceite);
  });

  test('un comprador no tiene ofertas (403) y una oferta ajena es 404', () async {
    await expectLater(repoDe(elFogon).listar(), throwsA(isA<ForbiddenFailure>()));
    await expectLater(repoDe(valleCentral).actualizar(aceite, const CambiosOferta.estado(EstadoOferta.pausada)),
        throwsA(isA<NotFoundFailure>().having((f) => f.code, 'code', 'OFERTA_NO_ENCONTRADA')));
  });

  test('pausar saca la oferta del catálogo del comprador; reanudar la devuelve', () async {
    final catalogo = CatalogoFakeDatasource(latencia: Duration.zero, backend: backend);
    Future<List<int>> proveedoresDelAceite() async {
      final ficha = await catalogo.producto(1, origen: 'directo');
      return [for (final o in ficha['ofertas'] as List) (o as Map)['proveedor']['id'] as int];
    }

    expect(await proveedoresDelAceite(), containsAll([2, 3]));

    final pausada = await repoDe(losAndes).actualizar(aceite, const CambiosOferta.estado(EstadoOferta.pausada));
    expect(pausada.oferta.estado, EstadoOferta.pausada);
    expect(pausada.oferta.actualizadaEn, DateTime.utc(2026, 12, 10, 12));
    expect(await proveedoresDelAceite(), [3]);
    // Queda primera en la lista (la más recién actualizada).
    expect((await repoDe(losAndes).listar()).items.first.id, aceite);

    await repoDe(losAndes).actualizar(aceite, const CambiosOferta.estado(EstadoOferta.publicada));
    expect(await proveedoresDelAceite(), containsAll([2, 3]));
  });

  test('cupo: un número, sin cifra (null) o 0, y el comprador lo ve', () async {
    final catalogo = CatalogoFakeDatasource(latencia: Duration.zero, backend: backend);
    Future<Object?> cupoEnCatalogo() async {
      final ficha = await catalogo.producto(1, origen: 'directo');
      return (ficha['ofertas'] as List).cast<Map>().firstWhere((o) => o['id'] == aceite)['cajasDisponibles'];
    }

    expect(await cupoEnCatalogo(), 40);
    var r = await repoDe(losAndes).actualizar(aceite, const CambiosOferta(cambiaCupo: true, cajasDisponibles: 5));
    expect(r.oferta.cajasDisponibles, 5);
    expect(await cupoEnCatalogo(), 5);

    r = await repoDe(losAndes).actualizar(aceite, const CambiosOferta(cambiaCupo: true));
    expect(r.oferta.sinCifra, isTrue);
    expect(await cupoEnCatalogo(), isNull);

    r = await repoDe(losAndes).actualizar(aceite, const CambiosOferta(cambiaCupo: true, cajasDisponibles: 0));
    expect(r.oferta.cajasDisponibles, 0);
    // Sin stock no se muestra al comprador (revisión del 2026-12-12).
    final ficha = await catalogo.producto(1, origen: 'directo');
    expect((ficha['ofertas'] as List).cast<Map>().map((o) => o['id']), isNot(contains(aceite)));
  });

  test('sin cifra no limita ni descuenta al confirmar un carro', () async {
    await repoDe(losAndes).actualizar(aceite, const CambiosOferta(cambiaCupo: true));
    backend.reemplazarCarro(elFogon, {
      'items': [
        {'ofertaId': aceite, 'cantidad': 500, 'precioVisto': 49960},
      ],
    });
    backend.confirmarCarro(elFogon, {'direccionId': 1});
    expect(backend.stock[aceite], isNull);
  });

  test('precio por caja: el comprador ve el nuevo y un carro con el viejo pide confirmar', () async {
    backend.reemplazarCarro(elFogon, {
      'items': [
        {'ofertaId': aceite, 'cantidad': 1, 'precioVisto': 49960},
      ],
    });
    await repoDe(losAndes).actualizar(aceite, const CambiosOferta(precioCaja: 48000));
    final carro = backend.obtenerCarro(elFogon);
    expect((carro['items'] as List).single['precioActual'], 48000);
    expect(() => backend.confirmarCarro(elFogon, {'direccionId': 1}),
        throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'PRECIO_CAMBIO')));
  });

  test('tope de publicación: publicada sobre el tope es 409; pausada se guarda con revisión', () async {
    // Tope del aceite: $16.887 por unidad -> $67.548 la caja de 4.
    await expectLater(
      repoDe(losAndes).actualizar(aceite, const CambiosOferta(precioCaja: 67552)),
      throwsA(isA<ValidationFailure>()
          .having((f) => f.code, 'code', 'PRECIO_SOBRE_TOPE')
          .having((f) => (f.detalle as Map)['precioMaximoPorCaja'], 'máximo por caja', 67548)),
    );
    expect((await repoDe(losAndes).actualizar(aceite, const CambiosOferta(precioCaja: 67548))).oferta.precioCaja,
        67548);

    await repoDe(losAndes).actualizar(aceite, const CambiosOferta.estado(EstadoOferta.pausada));
    final r = await repoDe(losAndes).actualizar(aceite, const CambiosOferta(precioCaja: 80000));
    expect(r.oferta.precioCaja, 80000);
    expect(r.revisionPrecio?.precioMaximoPorCaja, 67548);
    // Reanudarla sobre el tope tampoco se puede.
    await expectLater(repoDe(losAndes).actualizar(aceite, const CambiosOferta.estado(EstadoOferta.publicada)),
        throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'PRECIO_SOBRE_TOPE')));
  });

  test('validación como actualizarOfertaSchema', () async {
    final ds = OfertasFakeDatasource(backend, () => losAndes);
    for (final body in <Map<String, dynamic>>[
      {},
      {'motivo': 'solo motivo'},
      {'precioUnitario': 0},
      {'cajasDisponibles': -1},
      {'estado': 'borrador'},
    ]) {
      await expectLater(ds.actualizar(aceite, body),
          throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'VALIDACION')), reason: '$body');
    }
  });
}
