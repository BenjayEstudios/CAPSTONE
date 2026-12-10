import 'package:cotizapp_mobile/core/error/failure.dart';
import 'package:cotizapp_mobile/features/ofertas/data/ofertas_remote_datasource.dart';
import 'package:cotizapp_mobile/features/ofertas/data/ofertas_repository_impl.dart';
import 'package:cotizapp_mobile/features/ofertas/domain/oferta_proveedor.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/api_simulada.dart';

// Forma de OfertaProveedorDto tal como la devuelve GET /ofertas del backend
// local (verificado con curl el 2026-12-10).
Map<String, dynamic> ofertaApi({int id = 1, String estado = 'publicada', int? cajas = 40, int precio = 49960}) => {
      'id': id,
      'productoId': 1,
      'proveedorId': 2,
      'precioUnitario': precio,
      'unidadesPorCaja': 4,
      'cajasDisponibles': cajas,
      'minimoCompra': 1,
      'plazoHoras': 24,
      'modalidadEntrega': 'ambos',
      'notasCliente': null,
      'estado': estado,
      'actualizadaEn': '2026-12-10T12:00:00.000Z',
      'precioPorUnidad': (precio / 4).round(),
      'cajasIniciales': 47,
      'producto': {
        'id': 1,
        'sku': 'ACE-0001',
        'nombre': 'Aceite vegetal maravilla',
        'formato': 'Bidón 5 L',
        'unidad': 'L',
        'contenido': 5,
        'precioReferencia': 12990,
        'topeSobreReferenciaPct': 30,
      },
    };

void main() {
  test('listar: GET /ofertas con estado, q y paginación, y parsea la oferta', () async {
    final api = ApiSimulada({
      'GET /ofertas': (
        200,
        {
          'items': [ofertaApi(), ofertaApi(id: 2, estado: 'pausada', cajas: null)],
          'total': 2,
          'pagina': 1,
          'tamano': 100,
        }
      ),
    });
    final repo = OfertasRepositoryImpl(OfertasRemoteDatasource(api.cliente()));

    final pagina = await repo.listar(estado: EstadoOferta.pausada, texto: '  aceite ');
    final pedido = api.pedidos.single;
    expect(pedido.queryParameters, {'estado': 'pausada', 'q': 'aceite', 'pagina': 1, 'tamano': 100});
    expect(pedido.headers['Authorization'], 'Bearer t');

    expect(pagina.total, 2);
    final o = pagina.items.first;
    expect(o.nombreProducto, 'Aceite vegetal maravilla');
    expect(o.sku, 'ACE-0001');
    expect(o.formato, 'Bidón 5 L');
    expect(o.precioCaja, 49960);
    expect(o.precioPorUnidad, 12490);
    expect(o.cajasDisponibles, 40);
    expect(o.estado, EstadoOferta.publicada);
    expect(o.imagenUrl, isNull);
    // Tope: $12.990 + 30 % = $16.887 por unidad -> $67.548 la caja de 4.
    expect(o.precioMaximoPorCaja, 67548);
    expect(o.superaTope(67548), isFalse);
    expect(o.superaTope(67549), isTrue);

    final sinCifra = pagina.items.last;
    expect(sinCifra.sinCifra, isTrue);
    expect(sinCifra.estado, EstadoOferta.pausada);
  });

  test('sin filtros no manda estado ni q', () async {
    final api = ApiSimulada({
      'GET /ofertas': (200, {'items': [], 'total': 0, 'pagina': 1, 'tamano': 100}),
    });
    await OfertasRepositoryImpl(OfertasRemoteDatasource(api.cliente())).listar(texto: '   ');
    expect(api.pedidos.single.queryParameters, {'pagina': 1, 'tamano': 100});
  });

  test('actualizar: PATCH /ofertas/:id solo con lo que cambia', () async {
    final api = ApiSimulada({
      'PATCH /ofertas/1': (200, {'oferta': ofertaApi(estado: 'pausada', cajas: null), 'revisionPrecio': null}),
    });
    final repo = OfertasRepositoryImpl(OfertasRemoteDatasource(api.cliente()));

    final r = await repo.actualizar(1, const CambiosOferta.estado(EstadoOferta.pausada));
    expect(api.pedidos.last.data, {'estado': 'pausada'});
    expect(r.oferta.estado, EstadoOferta.pausada);
    expect(r.revisionPrecio, isNull);

    // Cupo "sin cifra": viaja cajasDisponibles: null explícito.
    await repo.actualizar(1, const CambiosOferta(cambiaCupo: true, cajasDisponibles: null));
    expect(api.pedidos.last.data, {'cajasDisponibles': null});

    await repo.actualizar(1, const CambiosOferta(precioCaja: 52000, cambiaCupo: true, cajasDisponibles: 12));
    expect(api.pedidos.last.data, {'precioUnitario': 52000, 'cajasDisponibles': 12});
  });

  test('actualizar con revisión de precio (pausada sobre el tope)', () async {
    final api = ApiSimulada({
      'PATCH /ofertas/1': (
        200,
        {
          'oferta': ofertaApi(estado: 'pausada', precio: 80000),
          'revisionPrecio': {
            'casoId': 7,
            'precioReferencia': 12990,
            'topePct': 30,
            'precioMaximo': 16887,
            'precioPorUnidad': 20000,
            'precioMaximoPorCaja': 67548,
          },
        }
      ),
    });
    final r = await OfertasRepositoryImpl(OfertasRemoteDatasource(api.cliente()))
        .actualizar(1, const CambiosOferta(precioCaja: 80000));
    expect(r.revisionPrecio?.casoId, 7);
    expect(r.revisionPrecio?.precioMaximoPorCaja, 67548);
  });

  test('los errores del backend llegan como Failure con code y detalle', () async {
    final api = ApiSimulada({
      'PATCH /ofertas/1': (
        409,
        {
          'error': {
            'code': 'PRECIO_SOBRE_TOPE',
            'message': 'El precio por unidad supera el tope de publicacion de la ficha',
            'detalle': {'precioMaximo': 16887, 'precioMaximoPorCaja': 67548},
          }
        }
      ),
      'PATCH /ofertas/99': (404, {'error': {'code': 'OFERTA_NO_ENCONTRADA', 'message': 'La oferta no existe'}}),
      'GET /ofertas': (403, {'error': {'code': 'FORBIDDEN', 'message': 'No tienes permiso para esto'}}),
    });
    final repo = OfertasRepositoryImpl(OfertasRemoteDatasource(api.cliente()));

    await expectLater(
      repo.actualizar(1, const CambiosOferta(precioCaja: 90000)),
      throwsA(isA<ValidationFailure>()
          .having((f) => f.code, 'code', 'PRECIO_SOBRE_TOPE')
          .having((f) => (f.detalle as Map)['precioMaximoPorCaja'], 'máximo', 67548)),
    );
    await expectLater(repo.actualizar(99, const CambiosOferta.estado(EstadoOferta.pausada)),
        throwsA(isA<NotFoundFailure>().having((f) => f.message, 'message', 'La oferta no existe')));
    await expectLater(repo.listar(), throwsA(isA<ForbiddenFailure>()));
  });

  test('una respuesta con forma inesperada es ServerFailure, no un TypeError', () async {
    final api = ApiSimulada({
      'GET /ofertas': (
        200,
        {
          'items': [
            {...ofertaApi(), 'estado': 'archivada'},
          ],
          'total': 1,
        }
      ),
    });
    await expectLater(
        OfertasRepositoryImpl(OfertasRemoteDatasource(api.cliente())).listar(), throwsA(isA<ServerFailure>()));
  });
}
