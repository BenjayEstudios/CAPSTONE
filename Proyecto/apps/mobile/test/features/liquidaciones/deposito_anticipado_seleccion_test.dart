import 'dart:async';

import 'package:cotizapp_mobile/core/app.dart';
import 'package:cotizapp_mobile/core/error/failure.dart';
import 'package:cotizapp_mobile/core/fake/fake_backend.dart';
import 'package:cotizapp_mobile/core/fake/fake_providers.dart';
import 'package:cotizapp_mobile/core/fake/fake_proveedor_extra.dart';
import 'package:cotizapp_mobile/features/liquidaciones/data/liquidaciones_data.dart';
import 'package:cotizapp_mobile/features/liquidaciones/domain/liquidaciones.dart';
import 'package:cotizapp_mobile/features/liquidaciones/presentation/liquidaciones_page.dart';
import 'package:cotizapp_mobile/features/liquidaciones/presentation/liquidaciones_providers.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

import '../../helpers/api_simulada.dart';
import '../../helpers/pruebas.dart';
import '../carro/carro_flujo_test.dart' show irA;
import '../ordenes/ordenes_proveedor_flujo_test.dart' show ingresar;

// Depósito anticipado con selección de entregas (contrato del 2026-12-12 por
// la tarde): el distribuidor elige qué entregas adelantar, los totales los
// calcula el backend con ?envios= y el POST manda {envios, netoConfirmado}.
//
// En el fake, Valle Central (usuario 5) tiene dos entregas elegibles:
// CM-10009 (envío 18, neto 63.645) y CM-10010 (envío 20, neto 96.584).
const _valleCentral = 5;
const _cm10009 = 18, _cm10010 = 20;

Map<String, dynamic> _vistaJson({bool conLista = true, List<int> seleccion = const [12, 15]}) => {
      'disponible': true,
      'motivo': null,
      'mensaje': null,
      'acumulado': {
        'envios': 2,
        'montoBruto': 200000,
        'comision': 20000,
        'montoNeto': 180000,
        'desde': '2026-12-09',
        'hasta': '2026-12-12'
      },
      'comisionAnticipo': 3000,
      'netoARecibir': 177000,
      'tramo': r'Menos de $300.000: $3.000 fijo',
      'tramos': tramosComisionAnticipo,
      'solicitudAbierta': null,
      if (conLista) ...{
        'elegibles': [
          {
            'envioId': 12,
            'ordenId': 40,
            'ordenCodigo': 'CM-90412',
            'cliente': 'Almacén Don Pepe',
            'entregadoEn': '2026-12-09T15:00:00.000Z',
            'montoBruto': 100000,
            'comision': 10000,
            'montoNeto': 90000
          },
          {
            'envioId': 15,
            'ordenId': 41,
            'ordenCodigo': 'CM-90415',
            'cliente': 'Panadería La Espiga',
            'entregadoEn': '2026-12-10T12:00:00.000Z',
            'montoBruto': 100000,
            'comision': 10000,
            'montoNeto': 90000
          },
        ],
        'seleccion': seleccion,
      },
    };

Map<String, dynamic> _liquidacionJson() => {
      'id': 31,
      'periodoDesde': '2026-12-09',
      'periodoHasta': '2026-12-12',
      'montoBruto': 200000,
      'comision': 20000,
      'comisionAnticipo': 3000,
      'montoNeto': 177000,
      'estado': 'pendiente',
      'pagadaEn': null,
      'tipo': 'anticipada',
    };

Map<String, dynamic> _solicitudJson({String estado = 'pendiente', String? motivoRechazo}) => {
      'id': 4,
      'proveedorId': 2,
      'proveedorNombre': 'Los Andes Food Service',
      'estado': estado,
      'cantidadEnvios': 1,
      'montoBruto': 89510,
      'comision': 6762,
      'comisionAnticipo': 3000,
      'montoNeto': 79748,
      'tramo': r'Menos de $300.000: $3.000 fijo',
      'envios': [
        {
          'envioId': 11,
          'ordenId': 6,
          'ordenCodigo': 'CM-10006',
          'cliente': 'Pastelería Dulce Hogar SpA',
          'entregadoEn': '2026-09-17T11:55:00.000Z',
          'montoBruto': 89510,
          'comision': 6762,
          'montoNeto': 82748
        }
      ],
      'solicitadaEn': '2026-12-12T06:30:00.000Z',
      'solicitadaPor': 7,
      'resueltaEn': estado == 'pendiente' ? null : '2026-12-12T09:00:00.000Z',
      'resueltaPor': estado == 'pendiente' ? null : 1,
      'motivoRechazo': motivoRechazo,
      'liquidacionId': estado == 'aprobada' ? 31 : null,
    };

Future<void> _tocar(WidgetTester tester, Finder f) async {
  await tester.pumpAndSettle();
  await tester.ensureVisible(f);
  await tester.pumpAndSettle();
  await tester.tap(f);
  await tester.pumpAndSettle();
}

// Entra como Valle Central y abre la hoja del depósito anticipado.
Future<FakeBackend> _abrirHojaValleCentral(WidgetTester tester) async {
  usarPantallaDeTelefono(tester);
  await tester.pumpWidget(ProviderScope(overrides: overridesDePrueba(), child: const CotizappMobileApp()));
  await tester.pumpAndSettle();
  await ingresar(tester, 'pedidos@vallecentral.test');
  await irA(tester, 'Alertas');
  await _tocar(tester, find.byKey(const Key('ir-liquidaciones')));
  await _tocar(tester, find.byKey(const Key('pedir-anticipo')));
  return ProviderScope.containerOf(tester.element(find.byType(CotizappMobileApp))).read(fakeBackendProvider);
}

bool _marcado(WidgetTester tester, int envioId) =>
    tester.widget<CheckboxListTile>(find.byKey(Key('elegible-$envioId'))).value!;

FilledButton _boton(WidgetTester tester) => tester.widget<FilledButton>(find.byKey(const Key('confirmar-anticipo')));

void main() {
  setUpAll(() => initializeDateFormatting('es_CL'));

  group('modelo', () {
    test('con elegibles y seleccion', () {
      final v = vistaAnticipoDesdeJson(_vistaJson(seleccion: [12]));
      expect(v.permiteElegir, isTrue);
      expect(v.elegibles!.map((e) => (e.envioId, e.ordenCodigo, e.cliente, e.montoNeto)),
          [(12, 'CM-90412', 'Almacén Don Pepe', 90000), (15, 'CM-90415', 'Panadería La Espiga', 90000)]);
      expect(v.elegibles!.first.entregadoEn, DateTime.utc(2026, 12, 9, 15));
      expect(v.elegibles!.first.montoBruto, 100000);
      expect(v.elegibles!.first.comision, 10000);
      expect(v.seleccion, [12]);
    });

    test('sin elegibles (backend anterior): flujo antiguo, sin lista', () {
      final v = vistaAnticipoDesdeJson(_vistaJson(conLista: false));
      expect(v.permiteElegir, isFalse);
      expect(v.elegibles, isNull);
      expect(v.seleccion, isNull);
      expect(v.netoARecibir, 177000);
    });

    test('contrato v2: solicitud pendiente, historial y motivo SOLICITUD_PENDIENTE', () {
      final v = vistaAnticipoDesdeJson({
        ..._vistaJson(),
        'disponible': false,
        'motivo': 'SOLICITUD_PENDIENTE',
        'mensaje': 'Tienes una solicitud esperando aprobación.',
        'solicitudPendiente': _solicitudJson(),
        'solicitudes': [
          _solicitudJson(),
          _solicitudJson(estado: 'rechazada', motivoRechazo: 'Falta la guía'),
          _solicitudJson(estado: 'aprobada'),
          _solicitudJson(estado: 'cancelada'),
        ],
      });
      expect(v.motivo, MotivoSinAnticipo.solicitudPendiente);
      final p = v.solicitudPendiente!;
      expect((p.id, p.estado, p.cantidadEnvios, p.montoNeto, p.comisionAnticipo),
          (4, EstadoSolicitudAnticipo.pendiente, 1, 79748, 3000));
      expect(p.envios.single.ordenCodigo, 'CM-10006');
      expect(p.solicitadaEn, DateTime.utc(2026, 12, 12, 6, 30));
      expect(p.pendiente, isTrue);
      expect(v.solicitudes.map((s) => s.estado.etiqueta),
          ['Pendiente de aprobación', 'Rechazada', 'Aprobada', 'Cancelada']);
      expect(v.solicitudes[1].motivoRechazo, 'Falta la guía');
      expect(v.solicitudes[2].liquidacionId, 31);
      // Backend anterior: sin solicitudes.
      final antes = vistaAnticipoDesdeJson(_vistaJson());
      expect(antes.solicitudPendiente, isNull);
      expect(antes.solicitudes, isEmpty);
    });

    test('detalle de ENVIO_NO_ELEGIBLE: motivos y forma inesperada', () {
      final r = enviosNoElegiblesDesdeJson({
        'envios': [
          {'envioId': 99, 'motivo': 'NO_ENCONTRADO'},
          {'envioId': 15, 'motivo': 'YA_LIQUIDADO'},
          {'envioId': 16, 'motivo': 'NO_ENTREGADO'},
          {'envioId': 17, 'motivo': 'OTRA_COSA'},
          {'envioId': 18, 'motivo': 'RESERVADO'},
        ]
      });
      expect(r.map((e) => (e.envioId, e.motivo)), [
        (99, MotivoNoElegible.noEncontrado),
        (15, MotivoNoElegible.yaLiquidado),
        (16, MotivoNoElegible.noEntregado),
        (17, MotivoNoElegible.otro),
        (18, MotivoNoElegible.reservado),
      ]);
      expect(enviosNoElegiblesDesdeJson(null), isEmpty);
      expect(enviosNoElegiblesDesdeJson({'envios': 'x'}), isEmpty);
    });
  });

  group('API', () {
    test('GET con ?envios= separados por coma; sin selección no manda el parámetro', () async {
      final api = ApiSimulada({'GET /liquidaciones/anticipada': (200, _vistaJson())});
      final repo = LiquidacionesRepositoryImpl(LiquidacionesRemoteDatasource(api.cliente()));
      await repo.vistaAnticipo(envios: [12, 15]);
      expect(api.pedidos.last.queryParameters['envios'], '12,15');
      await repo.vistaAnticipo();
      expect(api.pedidos.last.queryParameters.containsKey('envios'), isFalse);
    });

    test('POST con {envios, netoConfirmado}; sin envios, solo el neto (compatibilidad)', () async {
      final api = ApiSimulada({
        'POST /liquidaciones/anticipada': (
          201,
          {
            'liquidacion': _liquidacionJson(),
            'corridaId': 31,
            'envios': [12, 15]
          }
        ),
      });
      final repo = LiquidacionesRepositoryImpl(LiquidacionesRemoteDatasource(api.cliente()));
      final l = await repo.pedirAnticipo(netoConfirmado: 177000, envios: [12, 15]);
      // Backend anterior a la aprobación del admin: devuelve la liquidación.
      expect(l.solicitud, isNull);
      expect(l.liquidacion!.tipo, TipoLiquidacion.anticipada);
      expect(api.pedidos.last.data, {
        'envios': [12, 15],
        'netoConfirmado': 177000
      });
      await repo.pedirAnticipo(netoConfirmado: 177000);
      expect(api.pedidos.last.data, {'netoConfirmado': 177000});
    });

    test('contrato v2: el POST devuelve la solicitud pendiente', () async {
      final api = ApiSimulada({
        'POST /liquidaciones/anticipada': (201, {'solicitud': _solicitudJson()}),
      });
      final repo = LiquidacionesRepositoryImpl(LiquidacionesRemoteDatasource(api.cliente()));
      final r = await repo.pedirAnticipo(netoConfirmado: 79748, envios: [11]);
      expect(r.liquidacion, isNull);
      expect(r.solicitud!.estado, EstadoSolicitudAnticipo.pendiente);
      expect(r.solicitud!.montoNeto, 79748);
    });

    test('cancelar: POST /liquidaciones/anticipada/solicitudes/:id/cancelar; SOLICITUD_NO_PENDIENTE sube', () async {
      final api = ApiSimulada({
        'POST /liquidaciones/anticipada/solicitudes/4/cancelar': (200, {'solicitud': _solicitudJson(estado: 'cancelada')}),
        'POST /liquidaciones/anticipada/solicitudes/5/cancelar': (
          409,
          {
            'error': {'code': 'SOLICITUD_NO_PENDIENTE', 'message': 'Esta solicitud ya no está pendiente.'}
          }
        ),
      });
      final repo = LiquidacionesRepositoryImpl(LiquidacionesRemoteDatasource(api.cliente()));
      final s = await repo.cancelarSolicitud(4);
      expect(s.estado, EstadoSolicitudAnticipo.cancelada);
      expect(api.pedidos.last.method, 'POST');
      await expectLater(repo.cancelarSolicitud(5),
          throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', codigoSolicitudNoPendiente)));
    });

    test('409 ENVIO_NO_ELEGIBLE sube como ValidationFailure con las entregas tipadas', () async {
      final error = (
        409,
        {
          'error': {
            'code': 'ENVIO_NO_ELEGIBLE',
            'message': 'Algunas entregas ya no se pueden adelantar: #99, #15. Actualiza la lista.',
            'detalle': {
              'envios': [
                {'envioId': 99, 'motivo': 'NO_ENCONTRADO'},
                {'envioId': 15, 'motivo': 'YA_LIQUIDADO'}
              ]
            }
          }
        }
      );
      final api = ApiSimulada({'GET /liquidaciones/anticipada': error, 'POST /liquidaciones/anticipada': error});
      final repo = LiquidacionesRepositoryImpl(LiquidacionesRemoteDatasource(api.cliente()));
      for (final llamada in [
        () => repo.vistaAnticipo(envios: [99, 15]),
        () => repo.pedirAnticipo(netoConfirmado: 1, envios: [99, 15]),
      ]) {
        try {
          await llamada();
          fail('debió fallar');
        } on ValidationFailure catch (f) {
          expect(f.code, codigoEnvioNoElegible);
          expect(f.message, contains('#99, #15'));
          expect(enviosNoElegiblesDe(f).map((e) => (e.envioId, e.motivo)),
              [(99, MotivoNoElegible.noEncontrado), (15, MotivoNoElegible.yaLiquidado)]);
        }
      }
    });
  });

  group('fake', () {
    late FakeBackend backend;
    setUp(() => backend = FakeBackend(ahora: () => DateTime.utc(2026, 11, 18, 12)));

    test('elegibles de ejemplo por fecha de entrega; sin ?envios calcula sobre todas', () {
      final v = backend.vistaDepositoAnticipado(_valleCentral);
      final elegibles = (v['elegibles'] as List).cast<Map<String, dynamic>>();
      expect(elegibles.map((e) => (e['envioId'], e['ordenCodigo'])), [(_cm10009, 'CM-10009'), (_cm10010, 'CM-10010')]);
      expect(elegibles.every((e) => e['montoNeto'] == (e['montoBruto'] as int) - (e['comision'] as int)), isTrue);
      expect(v['seleccion'], [_cm10009, _cm10010]);
      expect(v['acumulado']['envios'], 2);
      expect(v['acumulado']['montoNeto'], 63645 + 96584);
      expect(v['comisionAnticipo'], 3000);
      expect(v['netoARecibir'], 63645 + 96584 - 3000);
    });

    test('?envios= calcula los totales y el tramo sobre lo elegido; elegibles sigue completo', () {
      final v = backend.vistaDepositoAnticipado(_valleCentral, envios: [_cm10010, _cm10010]);
      expect(v['seleccion'], [_cm10010]);
      expect((v['elegibles'] as List).length, 2);
      expect(v['acumulado']['envios'], 1);
      expect(v['acumulado']['montoNeto'], 96584);
      expect(v['tramo'], tramosFake[0]);
      expect(v['netoARecibir'], 96584 - 3000);
    });

    test('tramos de la comisión (casos del contrato)', () {
      expect([299999, 300000, 666667, 1999999, 2000000].map(comisionAnticipoFake), [3000, 4500, 10000, 10000, 20000]);
      expect(tramoFake(300000), tramosFake[1]);
      expect(tramoFake(2000000), tramosFake[2]);
    });

    test('ENVIO_NO_ELEGIBLE con el motivo de cada id; lista vacía es VALIDACION', () {
      // 99 no existe; 17 es de Los Andes; 21 (CM-10011) no está entregado; 6 ya se liquidó.
      expect(
        () => backend.vistaDepositoAnticipado(_valleCentral, envios: [_cm10009, 99, 17, 21, 6]),
        throwsA(isA<ValidationFailure>()
            .having((f) => f.code, 'code', 'ENVIO_NO_ELEGIBLE')
            .having((f) => f.message, 'message', contains('#99, #17, #21, #6'))
            .having((f) => f.detalle, 'detalle', {
          'envios': [
            {'envioId': 99, 'motivo': 'NO_ENCONTRADO'},
            {'envioId': 17, 'motivo': 'NO_ENCONTRADO'},
            {'envioId': 21, 'motivo': 'NO_ENTREGADO'},
            {'envioId': 6, 'motivo': 'YA_LIQUIDADO'},
          ]
        })),
      );
      expect(() => backend.vistaDepositoAnticipado(_valleCentral, envios: []),
          throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'VALIDACION')));
      expect(() => backend.pedirDepositoAnticipado(_valleCentral, {'envios': [], 'netoConfirmado': 1}),
          throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'VALIDACION')));
    });

    test('POST crea una solicitud pendiente con lo elegido y reserva esos envíos (no liquida)', () {
      final r = backend.pedirDepositoAnticipado(_valleCentral, {
        'envios': [_cm10010],
        'netoConfirmado': 96584 - 3000
      });
      final sol = r['solicitud'] as Map<String, dynamic>;
      expect(r.containsKey('liquidacion'), isFalse);
      expect(sol['estado'], 'pendiente');
      expect(sol['cantidadEnvios'], 1);
      expect(sol['comisionAnticipo'], 3000);
      expect(sol['montoNeto'], 96584 - 3000);
      expect((sol['envios'] as List).single['ordenCodigo'], 'CM-10010');
      final cm10010 = backend.ordenes.expand((o) => o.envios).firstWhere((e) => e.id == _cm10010);
      expect(cm10010.liquidacionId, isNull, reason: 'se liquida recién al aprobar');

      final despues = backend.vistaDepositoAnticipado(_valleCentral);
      expect(despues['motivo'], 'SOLICITUD_PENDIENTE');
      expect(despues['mensaje'], isNotNull);
      expect(despues['solicitudPendiente']['id'], sol['id']);
      expect((despues['solicitudes'] as List).length, 1);
      expect((despues['elegibles'] as List).map((e) => e['envioId']), [_cm10009], reason: 'CM-10010 queda reservado');
      expect(
          () => backend.vistaDepositoAnticipado(_valleCentral, envios: [_cm10010]),
          throwsA(isA<ValidationFailure>().having((f) => f.detalle, 'detalle', {
                'envios': [
                  {'envioId': _cm10010, 'motivo': 'RESERVADO'}
                ]
              })));
      expect(
          () => backend.pedirDepositoAnticipado(_valleCentral, {
                'envios': [_cm10009],
                'netoConfirmado': 63645 - 3000
              }),
          throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'SOLICITUD_PENDIENTE')));
    });

    test('cancelar libera los envíos; otra vez da SOLICITUD_NO_PENDIENTE; la de otro proveedor, 404', () {
      final id = backend.pedirDepositoAnticipado(_valleCentral, {'netoConfirmado': 63645 + 96584 - 3000})['solicitud']
          ['id'] as int;
      expect(() => backend.cancelarSolicitudAnticipo(4, id),
          throwsA(isA<NotFoundFailure>().having((f) => f.code, 'code', 'SOLICITUD_NO_ENCONTRADA')));
      final r = backend.cancelarSolicitudAnticipo(_valleCentral, id);
      expect(r['solicitud']['estado'], 'cancelada');
      expect(r['solicitud']['resueltaPor'], _valleCentral);
      final v = backend.vistaDepositoAnticipado(_valleCentral);
      expect(v['disponible'], isTrue);
      expect(v['solicitudPendiente'], isNull);
      expect((v['elegibles'] as List).length, 2);
      expect((v['solicitudes'] as List).single['estado'], 'cancelada');
      expect(() => backend.cancelarSolicitudAnticipo(_valleCentral, id),
          throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'SOLICITUD_NO_PENDIENTE')));
    });

    test('admin simulado: aprobar liquida lo reservado; rechazar exige motivo y libera', () {
      final id = backend.pedirDepositoAnticipado(_valleCentral, {
        'envios': [_cm10010],
        'netoConfirmado': 96584 - 3000
      })['solicitud']['id'] as int;
      final aprobada = backend.aprobarSolicitudAnticipo(id);
      expect(aprobada['solicitud']['estado'], 'aprobada');
      expect(aprobada['liquidacion']['tipo'], 'anticipada');
      expect(aprobada['liquidacion']['montoNeto'], 96584 - 3000);
      expect(aprobada['solicitud']['liquidacionId'], aprobada['liquidacion']['id']);
      expect(backend.vistaDepositoAnticipado(_valleCentral)['motivo'], 'ANTICIPO_ABIERTO');
      expect(() => backend.aprobarSolicitudAnticipo(id),
          throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'SOLICITUD_NO_PENDIENTE')));

      // Otro proveedor: Los Andes entrega CM-10002 y su solicitud se rechaza.
      final envio = backend.ordenes.expand((o) => o.envios).firstWhere((e) => e.proveedorId == 2 && e.estado == 'listo_retiro');
      backend.cambiarEstadoEnvio(4, envio.id, {'estado': 'entregado'});
      final neto = backend.vistaDepositoAnticipado(4)['netoARecibir'] as int;
      final otra = backend.pedirDepositoAnticipado(4, {'netoConfirmado': neto})['solicitud']['id'] as int;
      expect(() => backend.rechazarSolicitudAnticipo(otra, 'no'),
          throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'VALIDACION')));
      final rechazada = backend.rechazarSolicitudAnticipo(otra, 'Falta la guía de despacho firmada.');
      expect(rechazada['solicitud']['estado'], 'rechazada');
      expect(rechazada['solicitud']['motivoRechazo'], 'Falta la guía de despacho firmada.');
      final v = backend.vistaDepositoAnticipado(4);
      expect(v['disponible'], isTrue, reason: 'los envíos quedan libres');
      expect((v['solicitudes'] as List).single['estado'], 'rechazada');
    });

    test('POST con un neto que no es el de la selección: ACUMULADO_CAMBIO; sin envios toma todo', () {
      expect(
          () => backend.pedirDepositoAnticipado(_valleCentral, {
                'envios': [_cm10009],
                'netoConfirmado': 63645 + 96584 - 3000
              }),
          throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'ACUMULADO_CAMBIO')));
      final r = backend.pedirDepositoAnticipado(_valleCentral, {'netoConfirmado': 63645 + 96584 - 3000});
      expect((r['solicitud']['envios'] as List).map((e) => e['envioId']), [_cm10009, _cm10010]);
      expect(backend.vistaDepositoAnticipado(_valleCentral)['elegibles'], isEmpty);
    });
  });

  group('controlador', () {
    test('descarta la respuesta de un cálculo viejo', () async {
      final repo = _RepoManual();
      final c = ProviderContainer(overrides: [liquidacionesRepositoryProvider.overrideWithValue(repo)]);
      addTearDown(c.dispose);
      final inicial = vistaAnticipoDesdeJson(_vistaJson());
      final p = seleccionAnticipoProvider(inicial);
      c.listen(p, (_, __) {});

      c.read(p.notifier).alternar(15); // queda {12}
      await Future<void>.delayed(esperaRecalculoAnticipo + const Duration(milliseconds: 50));
      expect(repo.pedidos, [
        [12]
      ]);
      c.read(p.notifier).alternar(15); // vuelve a {12, 15}, que ya estaba calculado
      expect(c.read(p).recalculando, isFalse);
      c.read(p.notifier).alternar(12); // queda {15}
      await Future<void>.delayed(esperaRecalculoAnticipo + const Duration(milliseconds: 50));
      expect(repo.pedidos.last, [15]);

      // Llega primero la respuesta nueva y después la vieja: vale la nueva.
      repo.responder(1, vistaAnticipoDesdeJson(_vistaJson(seleccion: [15])));
      repo.responder(0, vistaAnticipoDesdeJson(_vistaJson(seleccion: [12])));
      await Future<void>.delayed(Duration.zero);
      expect(c.read(p).vista.seleccion, [15]);
      expect(c.read(p).seleccion, {15});
      expect(c.read(p).puedePedir, isTrue);
    });
  });

  group('pantalla', () {
    testWidgets('todas marcadas; desmarcar recalcula; sin selección no deja pedir; confirma con envios',
        (tester) async {
      final backend = await _abrirHojaValleCentral(tester);
      final semantica = tester.ensureSemantics();

      expect(_marcado(tester, _cm10009), isTrue);
      expect(_marcado(tester, _cm10010), isTrue);
      expect(find.text('Entregas a adelantar: 2 de 2'), findsOneWidget);
      expect(find.text('CM-10009'), findsOneWidget);
      expect(find.textContaining('Bruto '), findsNWidgets(2));
      expect(find.text(r'$160.229'), findsWidgets); // monto elegido
      expect(find.text(r'Solicitar $157.229'), findsOneWidget);
      // El checkbox se lee con su folio y su estado.
      final nodo = tester.getSemantics(find.byKey(const Key('elegible-$_cm10009')));
      expect(nodo.getSemanticsData().label, allOf(contains('CM-10009'), contains(r'$63.645')));
      expect(nodo, isSemantics(hasCheckedState: true, isChecked: true, isEnabled: true));

      // Desmarcar CM-10009: mientras recalcula el botón queda deshabilitado.
      await tester.tap(find.byKey(const Key('elegible-$_cm10009')));
      await tester.pump(const Duration(milliseconds: 100));
      expect(_marcado(tester, _cm10009), isFalse);
      expect(_boton(tester).onPressed, isNull);
      expect(find.text('Calculando...'), findsOneWidget);
      await tester.pumpAndSettle();
      expect(find.text(r'Solicitar $93.584'), findsOneWidget);
      expect(_boton(tester).onPressed, isNotNull);
      expect(find.text('La entrega que no elegiste se paga el martes, sin comisión.'), findsOneWidget);

      // Con una desmarcada, el botón ofrece marcar todo.
      expect(find.text('Marcar todo'), findsOneWidget);
      await _tocar(tester, find.byKey(const Key('alternar-todo')));
      expect(_marcado(tester, _cm10009), isTrue);
      expect(find.text(r'Solicitar $157.229'), findsOneWidget);

      // Desmarcar todo: no se puede pedir.
      await _tocar(tester, find.byKey(const Key('alternar-todo')));
      expect(find.text('Marcar todo'), findsOneWidget);
      expect(find.text('Elige al menos una entrega'), findsOneWidget);
      expect(find.text('Elige al menos una entrega para ver cuánto recibes.'), findsOneWidget);
      expect(_boton(tester).onPressed, isNull);

      // Marcar todo y dejar solo CM-10010.
      await _tocar(tester, find.byKey(const Key('alternar-todo')));
      expect(find.text(r'Solicitar $157.229'), findsOneWidget);
      await _tocar(tester, find.byKey(const Key('elegible-$_cm10009')));
      expect(find.text(r'Solicitar $93.584'), findsOneWidget);

      await _tocar(tester, find.byKey(const Key('confirmar-anticipo')));
      expect(find.text('¿Enviar la solicitud de depósito anticipado?'), findsOneWidget);
      expect(find.textContaining('Lo que no elegiste (1 entrega) se paga el martes'), findsOneWidget);
      await _tocar(tester, find.byKey(const Key('aceptar-anticipo')));

      expect(find.text('Enviamos tu solicitud; Cotizapp la revisa y te avisamos por correo.'), findsOneWidget);
      expect(backend.solicitudesAnticipo.single.envioIds, [_cm10010]);
      final cm10009 = backend.ordenes.expand((o) => o.envios).firstWhere((e) => e.id == _cm10009);
      expect(cm10009.liquidacionId, isNull, reason: 'lo no elegido queda para el martes');
      // La tarjeta muestra la solicitud pendiente en vez del botón.
      expect(find.byKey(const Key('pedir-anticipo')), findsNothing);
      expect(find.text('Pendiente de aprobación'), findsOneWidget);
      expect(find.textContaining(r'Solicitaste $93.584 por 1 entrega'), findsOneWidget);
      semantica.dispose();
      expect(tester.takeException(), isNull);
    });

    testWidgets('ENVIO_NO_ELEGIBLE al confirmar: avisa y recarga sin lo que ya no está', (tester) async {
      final backend = await _abrirHojaValleCentral(tester);
      // Entretanto, CM-10009 se liquidó en el corte semanal.
      backend.ordenes.expand((o) => o.envios).firstWhere((e) => e.id == _cm10009).liquidacionId = 1;

      await _tocar(tester, find.byKey(const Key('confirmar-anticipo')));
      await _tocar(tester, find.byKey(const Key('aceptar-anticipo')));

      expect(find.byKey(const Key('aviso-anticipo')), findsOneWidget);
      expect(find.textContaining('Algunas entregas ya no se pueden adelantar: #18'), findsOneWidget);
      expect(find.byKey(const Key('elegible-$_cm10009')), findsNothing);
      expect(_marcado(tester, _cm10010), isTrue);
      expect(find.text(r'Solicitar $93.584'), findsOneWidget);

      await _tocar(tester, find.byKey(const Key('confirmar-anticipo')));
      await _tocar(tester, find.byKey(const Key('aceptar-anticipo')));
      expect(find.textContaining('Enviamos tu solicitud'), findsOneWidget);
      expect(backend.solicitudesAnticipo.single.envioIds, [_cm10010]);
      expect(tester.takeException(), isNull);
    });

    testWidgets('solicitud pendiente: cancelar con confirmación libera las entregas', (tester) async {
      final backend = await _abrirHojaValleCentral(tester);
      await _tocar(tester, find.byKey(const Key('confirmar-anticipo')));
      await _tocar(tester, find.byKey(const Key('aceptar-anticipo')));
      expect(find.byKey(const Key('solicitud-pendiente')), findsOneWidget);

      await _tocar(tester, find.byKey(const Key('cancelar-solicitud')));
      expect(find.text('¿Cancelar la solicitud?'), findsOneWidget);
      await _tocar(tester, find.byKey(const Key('confirmar-cancelar-solicitud')));

      expect(find.text('Cancelaste la solicitud. Tus entregas quedan libres.'), findsOneWidget);
      expect(backend.solicitudesAnticipo.single.estado, 'cancelada');
      expect(find.byKey(const Key('pedir-anticipo')), findsOneWidget);
      expect(find.text('Solicitudes de depósito anticipado'), findsOneWidget);
      expect(find.text('Cancelada'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('cancelar una solicitud que el admin ya resolvió: SOLICITUD_NO_PENDIENTE y recarga', (tester) async {
      final backend = await _abrirHojaValleCentral(tester);
      await _tocar(tester, find.byKey(const Key('confirmar-anticipo')));
      await _tocar(tester, find.byKey(const Key('aceptar-anticipo')));
      // Entretanto el admin la aprobó.
      backend.aprobarSolicitudAnticipo(backend.solicitudesAnticipo.single.id);

      await _tocar(tester, find.byKey(const Key('cancelar-solicitud')));
      await _tocar(tester, find.byKey(const Key('confirmar-cancelar-solicitud')));
      expect(find.textContaining('Esta solicitud ya no está pendiente'), findsOneWidget);
      expect(find.byKey(const Key('solicitud-pendiente')), findsNothing);
      expect(find.text('Aprobada'), findsOneWidget);
      expect(find.textContaining('Ya tienes un depósito anticipado en curso'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('demo sin backend: el admin simulado aprueba o rechaza (con motivo)', (tester) async {
      await _abrirHojaValleCentral(tester);
      // Solo CM-10010: rechazada.
      await _tocar(tester, find.byKey(const Key('elegible-$_cm10009')));
      await _tocar(tester, find.byKey(const Key('confirmar-anticipo')));
      await _tocar(tester, find.byKey(const Key('aceptar-anticipo')));
      await _tocar(tester, find.byKey(const Key('demo-rechazar')));
      expect(find.text('Cotizapp rechazó tu solicitud.'), findsOneWidget);
      expect(find.text('Rechazada'), findsOneWidget);
      expect(find.text('Motivo: $motivoRechazoDemo'), findsOneWidget);

      // Las dos, aprobada: pasa a ser una liquidación anticipada.
      await _tocar(tester, find.byKey(const Key('pedir-anticipo')));
      await _tocar(tester, find.byKey(const Key('confirmar-anticipo')));
      await _tocar(tester, find.byKey(const Key('aceptar-anticipo')));
      await _tocar(tester, find.byKey(const Key('demo-aprobar')));
      expect(find.text('Cotizapp aprobó tu solicitud.'), findsOneWidget);
      expect(find.text('Aprobada'), findsOneWidget);
      expect(find.textContaining('Depósito anticipado · comisión anticipo'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('pantalla chica (320 x 568): la hoja no desborda', (tester) async {
      tester.view.physicalSize = const Size(640, 1136);
      tester.view.devicePixelRatio = 2;
      addTearDown(tester.view.reset);
      final api = ApiSimulada({
        'GET /liquidaciones/mias': (200, {'items': []}),
        'GET /liquidaciones/anticipada': (200, _vistaJson()),
      });
      await tester.pumpWidget(ProviderScope(
        overrides: [
          liquidacionesRepositoryProvider
              .overrideWithValue(LiquidacionesRepositoryImpl(LiquidacionesRemoteDatasource(api.cliente()))),
        ],
        child: const MaterialApp(home: LiquidacionesPage()),
      ));
      await tester.pumpAndSettle();
      await _tocar(tester, find.byKey(const Key('pedir-anticipo')));
      expect(find.byKey(const Key('elegible-12')), findsOneWidget);
      expect(find.byKey(const Key('confirmar-anticipo')).hitTestable(), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('backend anterior (sin elegibles): resumen de todo y POST sin envios', (tester) async {
      usarPantallaDeTelefono(tester);
      final api = ApiSimulada({
        'GET /liquidaciones/mias': (200, {'items': []}),
        'GET /liquidaciones/anticipada': (200, _vistaJson(conLista: false)),
        'POST /liquidaciones/anticipada': (201, {'liquidacion': _liquidacionJson(), 'corridaId': 31}),
      });
      await tester.pumpWidget(ProviderScope(
        overrides: [
          liquidacionesRepositoryProvider
              .overrideWithValue(LiquidacionesRepositoryImpl(LiquidacionesRemoteDatasource(api.cliente()))),
        ],
        child: const MaterialApp(home: LiquidacionesPage()),
      ));
      await tester.pumpAndSettle();
      await _tocar(tester, find.byKey(const Key('pedir-anticipo')));
      expect(find.byType(CheckboxListTile), findsNothing);
      expect(find.text(r'Solicitar $177.000'), findsOneWidget);
      await _tocar(tester, find.byKey(const Key('confirmar-anticipo')));
      await _tocar(tester, find.byKey(const Key('aceptar-anticipo')));
      final post = api.pedidos.lastWhere((r) => r.method == 'POST');
      expect(post.data, {'netoConfirmado': 177000});
      expect(find.textContaining(r'Pediste un depósito anticipado de $177.000'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  });
}

// Repositorio que deja las vistas previas en espera hasta que el test las
// responde, para probar el orden de llegada.
class _RepoManual implements LiquidacionesRepository {
  final pedidos = <List<int>?>[];
  final _respuestas = <Completer<VistaAnticipo>>[];

  void responder(int i, VistaAnticipo v) => _respuestas[i].complete(v);

  @override
  Future<VistaAnticipo> vistaAnticipo({List<int>? envios}) {
    pedidos.add(envios);
    final c = Completer<VistaAnticipo>();
    _respuestas.add(c);
    return c.future;
  }

  @override
  Future<List<Liquidacion>> listar() async => const [];

  @override
  Future<PedidoAnticipo> pedirAnticipo({required int netoConfirmado, List<int>? envios}) =>
      throw UnimplementedError();

  @override
  Future<SolicitudAnticipo> cancelarSolicitud(int id) => throw UnimplementedError();
}
