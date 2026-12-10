import 'package:cotizapp_mobile/core/error/failure.dart';
import 'package:cotizapp_mobile/core/fake/fake_backend.dart';
import 'package:cotizapp_mobile/features/ofertas/data/ofertas_fake_datasource.dart';
import 'package:cotizapp_mobile/features/ofertas/domain/oferta_proveedor.dart';
import 'package:cotizapp_mobile/features/ofertas/presentation/acciones_oferta.dart';
import 'package:cotizapp_mobile/features/ofertas/presentation/editar_oferta_sheet.dart';
import 'package:cotizapp_mobile/features/ofertas/presentation/ofertas_providers.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

OfertaProveedor oferta({
  int id = 1,
  String nombre = 'Aceite vegetal maravilla',
  String sku = 'ACE-0001',
  EstadoOferta estado = EstadoOferta.publicada,
  int? cajas = 40,
}) =>
    OfertaProveedor(
      id: id,
      productoId: id,
      nombreProducto: nombre,
      sku: sku,
      estado: estado,
      precioCaja: 49960,
      unidadesPorCaja: 4,
      cajasDisponibles: cajas,
      precioReferencia: 12990,
      topeSobreReferenciaPct: 30,
      actualizadaEn: DateTime.utc(2026, 12, 10),
    );

void main() {
  group('MisOfertasController', () {
    late ProviderContainer container;
    setUp(() {
      final backend = FakeBackend(ahora: () => DateTime.utc(2026, 12, 10, 12));
      container = ProviderContainer(overrides: [
        ofertasDatasourceProvider.overrideWithValue(OfertasFakeDatasource(backend, () => 4)),
      ]);
      addTearDown(container.dispose);
    });

    test('carga las ofertas y reemplaza la editada con lo que responde la API', () async {
      final sub = container.listen(misOfertasProvider, (_, __) {});
      addTearDown(sub.close);
      final antes = await container.read(misOfertasProvider.future);
      expect(antes.items, hasLength(13));

      final r = await container
          .read(misOfertasProvider.notifier)
          .actualizar(1, const CambiosOferta(cambiaCupo: true, cajasDisponibles: 3));
      expect(r.oferta.cajasDisponibles, 3);
      final despues = container.read(misOfertasProvider).requireValue;
      expect(despues.items, hasLength(13));
      expect(despues.items.firstWhere((o) => o.id == 1).cajasDisponibles, 3);
      // El orden de la lista no salta al editar.
      expect(despues.items.map((o) => o.id), antes.items.map((o) => o.id));
    });

    test('si la API rechaza, el error sube y la lista no cambia', () async {
      final sub = container.listen(misOfertasProvider, (_, __) {});
      addTearDown(sub.close);
      final antes = await container.read(misOfertasProvider.future);
      await expectLater(
        container.read(misOfertasProvider.notifier).actualizar(1, const CambiosOferta(precioCaja: 99000)),
        throwsA(isA<ValidationFailure>()),
      );
      expect(container.read(misOfertasProvider).requireValue.items.first.precioCaja, antes.items.first.precioCaja);
    });
  });

  test('filtrarOfertas: por estado y por nombre o SKU, sin tildes ni mayúsculas', () {
    final lista = [
      oferta(),
      oferta(id: 2, nombre: 'Azúcar granulada', sku: 'AZU-0001', estado: EstadoOferta.pausada),
      oferta(id: 3, nombre: 'Palta Hass', sku: 'FRU-0001', estado: EstadoOferta.borrador),
    ];
    expect(filtrarOfertas(lista, (estado: null, texto: '')), hasLength(3));
    expect(filtrarOfertas(lista, (estado: EstadoOferta.pausada, texto: '')).single.id, 2);
    expect(filtrarOfertas(lista, (estado: null, texto: ' AZUCAR ')).single.id, 2);
    expect(filtrarOfertas(lista, (estado: null, texto: 'fru-')).single.id, 3);
    expect(filtrarOfertas(lista, (estado: EstadoOferta.publicada, texto: 'palta')), isEmpty);
  });

  test('validaciones del formulario de edición', () {
    final publicada = oferta();
    expect(validarPrecioCaja('', publicada), 'Ingresa el precio de la caja.');
    expect(validarPrecioCaja('0', publicada), 'El precio tiene que ser mayor que cero.');
    expect(validarPrecioCaja('100000001', publicada), contains(r'$100.000.000'));
    expect(validarPrecioCaja('52000', publicada), isNull);
    // Tope: $67.548 la caja de 4.
    expect(validarPrecioCaja('67548', publicada), isNull);
    expect(validarPrecioCaja('67549', publicada), contains(r'máximo $67.548 por caja'));
    // Pausada sí se puede guardar sobre el tope (queda en revisión).
    expect(validarPrecioCaja('67549', oferta(estado: EstadoOferta.pausada)), isNull);

    expect(validarCupo('', sinCifra: false), 'Ingresa las cajas o marca "Sin cifra".');
    expect(validarCupo('', sinCifra: true), isNull);
    expect(validarCupo('0', sinCifra: false), isNull);
    expect(validarCupo('10000001', sinCifra: false), contains('10.000.000'));
  });

  test('textos de cupo, acción y errores', () {
    expect(textoCupo(null), 'Sin cifra');
    expect(textoCupo(0), 'Sin cupo (0 cajas)');
    expect(textoCupo(1), '1 caja');
    expect(textoCupo(1200), '1.200 cajas');
    expect(textoAccion(oferta()), 'Pausar');
    expect(textoAccion(oferta(estado: EstadoOferta.pausada)), 'Reanudar');
    expect(textoAccion(oferta(estado: EstadoOferta.borrador)), 'Publicar');
    expect(
      mensajeErrorOferta(const ValidationFailure('x', code: 'PRECIO_SOBRE_TOPE', detalle: {'precioMaximoPorCaja': 67548})),
      r'Ese precio supera el tope de publicación de la ficha: máximo $67.548 por caja.',
    );
    expect(mensajeErrorOferta(const ValidationFailure('x', code: 'PROVEEDOR_NO_ACTIVO')),
        'Tu empresa todavía no está aprobada para publicar.');
    // Lo que no se reconoce va tal cual lo manda el backend.
    expect(mensajeErrorOferta(const NetworkFailure('Sin conexión')), 'Sin conexión');
  });
}
