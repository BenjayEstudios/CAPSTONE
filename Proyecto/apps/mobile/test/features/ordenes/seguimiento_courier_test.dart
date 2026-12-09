import 'package:cotizapp_mobile/core/error/failure.dart';
import 'package:cotizapp_mobile/core/fake/fake_backend.dart';
import 'package:cotizapp_mobile/core/fake/fake_courier.dart';
import 'package:cotizapp_mobile/features/ordenes/data/ordenes_fake_datasource.dart';
import 'package:cotizapp_mobile/features/ordenes/data/ordenes_remote_datasource.dart';
import 'package:cotizapp_mobile/features/ordenes/data/ordenes_repository_impl.dart';
import 'package:cotizapp_mobile/features/ordenes/data/seguimiento_datasource.dart';
import 'package:cotizapp_mobile/features/ordenes/data/seguimiento_repository_impl.dart';
import 'package:cotizapp_mobile/features/ordenes/domain/orden.dart';
import 'package:cotizapp_mobile/features/ordenes/domain/seguimiento.dart';
import 'package:cotizapp_mobile/features/ordenes/presentation/proveedor/avanzar_envio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/api_simulada.dart';

// Seguimiento del courier (KAN-215): el código que devuelve el PATCH al
// despachar y GET /ordenes/envios/:id/seguimiento, con el fake y la API.
const elFogon = 8, dulceHogar = 9, valleCentral = 5;

void main() {
  late FakeBackend backend;
  var ahora = DateTime.utc(2026, 11, 18, 15);
  setUp(() {
    ahora = DateTime.utc(2026, 11, 18, 15);
    backend = FakeBackend(ahora: () => ahora);
  });
  OrdenesRepositoryImpl ordenes(int u) => OrdenesRepositoryImpl(OrdenesFakeDatasource(backend, () => u));
  SeguimientoRepositoryImpl seguimiento(int u) =>
      SeguimientoRepositoryImpl(SeguimientoFakeDatasource(backend, () => u));

  // CM-10011 de El Fogón: pagada, un envío de despacho de Valle Central por despachar.
  ({int ordenId, int envioId, int usuario}) envioPorDespachar() {
    final o = backend.ordenes.firstWhere((o) => o.id == 11);
    final e = o.envios.single;
    expect((e.modalidad, e.estado), ('despacho', 'por_despachar'));
    return (ordenId: o.id, envioId: e.id, usuario: o.usuarioId);
  }

  test('al despachar, el PATCH trae el código del courier; las demás transiciones no', () async {
    final x = envioPorDespachar();
    final prep = await ordenes(valleCentral).cambiarEstadoEnvio(x.envioId, EstadoEnvio.enPreparacion);
    expect(prep.codigoSeguimiento, isNull);
    final desp = await ordenes(valleCentral).cambiarEstadoEnvio(x.envioId, EstadoEnvio.despachado);
    expect(desp.codigoSeguimiento, codigoSeguimientoFake(x.envioId));
    expect(mensajeAvance('CM-1', EstadoEnvio.despachado, desp.codigoSeguimiento),
        'CM-1: despachado · seguimiento ${desp.codigoSeguimiento}');
    expect(mensajeAvance('CM-1', EstadoEnvio.enPreparacion, null), 'CM-1: en preparación');
  });

  test('el comprador y el proveedor ven el seguimiento; avanza con el tiempo; otro comprador no lo ve', () async {
    final x = envioPorDespachar();
    await ordenes(valleCentral).cambiarEstadoEnvio(x.envioId, EstadoEnvio.enPreparacion);
    expect(await seguimiento(x.usuario).obtener(x.envioId), isNull); // aún no se despacha
    await ordenes(valleCentral).cambiarEstadoEnvio(x.envioId, EstadoEnvio.despachado);

    final s = (await seguimiento(x.usuario).obtener(x.envioId))!;
    expect((s.codigoSeguimiento, s.courier, s.estado),
        (codigoSeguimientoFake(x.envioId), 'SIMULADO', EstadoCourier.creado));
    ahora = ahora.add(const Duration(hours: 20));
    expect((await seguimiento(valleCentral).obtener(x.envioId))!.estado, EstadoCourier.enTransito);
    final otro = x.usuario == elFogon ? dulceHogar : elFogon;
    expect(seguimiento(otro).obtener(x.envioId), throwsA(isA<NotFoundFailure>()));
  });

  test('API real: parsea el seguimiento, 404 SIN_ENVIO_COURIER es null y envioCourier del PATCH', () async {
    final api = ApiSimulada({
      'GET /ordenes/envios/21/seguimiento': (
        200,
        {
          'envioId': 21,
          'ordenId': 11,
          'courier': 'SIMULADO',
          'codigoSeguimiento': 'SIM-ABC-123456',
          'etiquetaUrl': null,
          'creadoEn': '2026-12-08T15:00:00.000Z',
          'estado': 'en_reparto',
          'detalle': 'En reparto (simulado)',
          'actualizadoEn': '2026-12-10T03:00:00.000Z'
        }
      ),
      'GET /ordenes/envios/22/seguimiento': (
        404,
        {
          'error': {'code': 'SIN_ENVIO_COURIER', 'message': 'Este envio no se despacho por courier'}
        }
      ),
      'PATCH /ordenes/envios/21/estado': (
        200,
        {
          'id': 21,
          'ordenId': 11,
          'estado': 'despachado',
          'ordenEstado': 'despachada',
          'envioCourier': {
            'integracion': 'simulado',
            'courier': 'SIMULADO',
            'codigoSeguimiento': 'SIM-ABC-123456',
            'etiquetaUrl': null
          }
        }
      ),
    });
    final repo = SeguimientoRepositoryImpl(SeguimientoRemoteDatasource(api.cliente()));
    final s = (await repo.obtener(21))!;
    expect((s.estado, s.detalle, s.actualizadoEn),
        (EstadoCourier.enReparto, 'En reparto (simulado)', DateTime.utc(2026, 12, 10, 3)));
    expect(await repo.obtener(22), isNull);
    expect(repo.obtener(23), throwsA(isA<NotFoundFailure>()));
    final r = await OrdenesRepositoryImpl(OrdenesRemoteDatasource(api.cliente()))
        .cambiarEstadoEnvio(21, EstadoEnvio.despachado);
    expect(r.codigoSeguimiento, 'SIM-ABC-123456');
    expect(EstadoCourier.desdeCodigo('algo_nuevo'), EstadoCourier.desconocido);
  });
}
