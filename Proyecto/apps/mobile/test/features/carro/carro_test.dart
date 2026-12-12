import 'package:cotizapp_mobile/core/error/failure.dart';
import 'package:cotizapp_mobile/core/fake/fake_backend.dart';
import 'package:cotizapp_mobile/features/carro/data/carro_fake_datasource.dart';
import 'package:cotizapp_mobile/features/carro/data/carro_repository_impl.dart';
import 'package:cotizapp_mobile/features/carro/domain/carro.dart';
import 'package:cotizapp_mobile/features/catalogo/data/catalogo_fake_datasource.dart';
import 'package:cotizapp_mobile/features/catalogo/data/catalogo_repository_impl.dart';
import 'package:flutter_test/flutter_test.dart';

const elFogon = 8;
const dulceHogar = 9;
const losAndes = 4;

void main() {
  late FakeBackend backend;
  CarroRepositoryImpl repo(int usuario) => CarroRepositoryImpl(
        CarroFakeDatasource(backend, () => usuario),
        const CatalogoRepositoryImpl(CatalogoFakeDatasource(latencia: Duration.zero)),
      );

  setUp(() => backend = FakeBackend());

  test('el carro del seed de El Fogón se agrupa por proveedor con subtotales, despacho y ahorro', () async {
    final carro = await repo(elFogon).obtener();

    expect(carro.grupos.map((g) => g.nombre), ['Los Andes Food Service', 'FrigoSur', 'Valle Central Mayorista']);
    // Precio por caja × cajas (KAN-212): 2 × $13.080, 1 × $62.940, 2 × $24.900
    // (lentejas de Valle Central; hasta el 12-12 era el tomate, ya despublicado).
    expect(carro.grupos.map((g) => g.subtotal), [26160, 62940, 49800]);
    expect(carro.grupos.map((g) => g.plazoHoras), [24, 24, 48]);
    expect(carro.subtotal, 138900);
    expect(carro.despachos, 4990 + 6990 + 5990);
    expect(carro.total, 156870);
    // Por unidad: leche (1150-1090) × 12 un × 2 cajas; queso (11290-10490) × 6 un × 1 caja;
    // lentejas (2590-2490) × 10 un × 2 cajas (Valle Central es más barato que Los Andes).
    expect(carro.ahorro, 1440 + 4800 + 2000);
    // GET /carro trae unidades por caja y mínimo (aditivos de KAN-212).
    final leche = carro.lineas.first;
    expect(leche.item.unidadesPorCaja, 12);
    expect(leche.item.minimoCompra, 1);
    expect(leche.precioPorUnidad, 1090);
  });

  test('el despacho es gratis al llegar al umbral del proveedor', () async {
    final r = repo(elFogon);
    final carro = await r.obtener();
    final leche = carro.items.first;
    // 12 cajas de leche de Los Andes = $156.960 >= $150.000
    final nuevo = await r.guardar([
      ItemCarro(ofertaId: leche.ofertaId, cantidad: 12, precioVisto: leche.precioVisto),
      ...carro.items.skip(1),
    ]);
    expect(nuevo.grupos.first.despachoEstimado, 0);
    expect(nuevo.grupos.first.faltaParaGratis, isNull);
  });

  test('un comprador nuevo parte con el carro vacío', () async {
    expect((await repo(dulceHogar).obtener()).estaVacio, isTrue);
  });

  test('el distribuidor no tiene carro (403 como en la API)', () {
    expect(repo(losAndes).obtener(), throwsA(isA<ForbiddenFailure>()));
  });

  test('PUT /carro rechaza ofertas no publicadas y repetidas', () async {
    final r = repo(dulceHogar);
    // 33 = bebida cola de Valle Central (pausada)
    await expectLater(
      r.guardar([const ItemCarro(ofertaId: 33, cantidad: 1, precioVisto: 19140)]),
      throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'OFERTA_NO_DISPONIBLE')),
    );
    await expectLater(
      r.guardar(const [
        ItemCarro(ofertaId: 1, cantidad: 1, precioVisto: 49960),
        ItemCarro(ofertaId: 1, cantidad: 2, precioVisto: 49960)
      ]),
      throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'ITEM_DUPLICADO')),
    );
  });

  test('detecta precios cambiados y stock disponible por línea', () async {
    final r = repo(dulceHogar);
    final carro = await r.guardar(const [ItemCarro(ofertaId: 1, cantidad: 2, precioVisto: 47960)]);
    final linea = carro.lineas.single;
    expect(linea.item.precioCambio, isTrue);
    expect(carro.hayPreciosCambiados, isTrue);
    expect(linea.cantidadMinima, 1);
    expect(linea.cantidadMaxima, 40);
  });

  test('el mínimo de compra se mide en cajas, no en unidades (KAN-212)', () {
    LineaCarro linea({int? minimo, int? porCaja}) => LineaCarro(
          item: ItemCarro(ofertaId: 1, cantidad: 1, precioVisto: 49960, minimoCompra: minimo, unidadesPorCaja: porCaja),
        );
    expect(linea().cantidadMinima, 1);
    expect(linea(minimo: 1, porCaja: 12).cantidadMinima, 1);
    // Antes: 24 unidades / 12 por caja = 2 cajas. Ahora el mínimo ya viene en cajas.
    expect(linea(minimo: 24, porCaja: 12).cantidadMinima, 24);
    expect(linea(minimo: 3, porCaja: 4).cantidadMinima, 3);
  });

  test('el precio por unidad sale de la caja: null o 0 unidades cuentan como 1', () {
    LineaCarro linea(int? porCaja) =>
        LineaCarro(item: ItemCarro(ofertaId: 1, cantidad: 1, precioVisto: 49960, unidadesPorCaja: porCaja));
    expect(linea(4).precioPorUnidad, 12490);
    expect(linea(null).precioPorUnidad, 49960);
    expect(linea(0).precioPorUnidad, 49960);
  });
}
