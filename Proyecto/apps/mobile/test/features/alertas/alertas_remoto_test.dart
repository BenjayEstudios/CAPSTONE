import 'package:cotizapp_mobile/features/alertas/data/alertas_data.dart';
import 'package:cotizapp_mobile/features/alertas/domain/alertas.dart';
import 'package:cotizapp_mobile/features/alertas/presentation/alertas_providers.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/api_simulada.dart';

void main() {
  test('sin /alertas/proveedor arma lo que puede con liquidaciones y órdenes', () async {
    final api = ApiSimulada({
      'GET /liquidaciones/mias': (
        200,
        {
          'items': [
            {'id': 1, 'montoNeto': 60000, 'estado': 'pendiente'},
            {'id': 2, 'montoNeto': 37367, 'estado': 'pendiente'},
          ],
          'pagina': 1,
          'tamano': 100,
          'total': 2,
          'totalPaginas': 1,
        }
      ),
      'GET /ordenes': (200, {'items': [], 'pagina': 1, 'tamano': 1, 'total': 3, 'totalPaginas': 3}),
    });
    // Miércoles 18 nov 2026: el próximo martes es el 24.
    final repo = AlertasRepositoryImpl(AlertasRemoteDatasource(api.cliente(), ahora: () => DateTime(2026, 11, 18, 12)));

    final a = await repo.obtener();
    expect(a.parcial, isTrue);
    expect(a.porCobrar.liquidacionesPendientes, 97367);
    expect(a.porCobrar.total, 97367);
    expect(a.porCobrar.entregadoSinLiquidar, 0);
    expect(a.porCobrar.proximaLiquidacion, DateTime(2026, 11, 24));
    expect(a.enviosPorDespachar, 3);
    expect(a.documentos, isEmpty);
    expect(a.stockBajo, isEmpty);

    final liquidaciones = api.pedidos.firstWhere((r) => r.path == '/liquidaciones/mias');
    expect(liquidaciones.queryParameters['estado'], 'pendiente');
    final ordenes = api.pedidos.firstWhere((r) => r.path == '/ordenes');
    expect(ordenes.queryParameters['estado'], 'por_despachar');
  });

  test('si el backend tiene /alertas/proveedor, se usa tal cual', () async {
    final api = ApiSimulada({
      'GET /alertas/proveedor': (
        200,
        {
          'documentos': [],
          'stockBajo': [],
          'porCobrar': {
            'entregadoSinLiquidar': 1,
            'liquidacionesPendientes': 2,
            'total': 3,
            'proximaLiquidacion': '2026-11-24'
          },
          'enviosPorDespachar': 0,
        }
      ),
    });
    final a = await AlertasRepositoryImpl(AlertasRemoteDatasource(api.cliente())).obtener();
    expect(a.parcial, isFalse);
    expect(a.porCobrar.total, 3);
    expect(api.pedidos, hasLength(1));
  });

  test('documentos como los devuelve producción: falta, rechazado y en revisión', () async {
    final api = ApiSimulada({
      'GET /alertas/proveedor': (
        200,
        {
          'documentos': [
            {
              'tipo': 'carpeta_tributaria',
              'venceEn': null,
              'revision': 'pendiente',
              'estado': 'al_dia',
              'diasParaVencer': null
            },
            {
              'tipo': 'resolucion_sanitaria',
              'venceEn': '2027-06-30',
              'revision': 'rechazado',
              'estado': 'al_dia',
              'diasParaVencer': 221
            },
            {'tipo': 'vigencia', 'venceEn': null, 'revision': null, 'estado': 'falta', 'diasParaVencer': null},
          ],
          'stockBajo': [],
          'porCobrar': {
            'entregadoSinLiquidar': 0,
            'liquidacionesPendientes': 0,
            'total': 0,
            'proximaLiquidacion': '2026-11-24'
          },
          'enviosPorDespachar': 0,
          'ofertas': {'publicadas': 36, 'borradores': 1},
        }
      ),
    });
    final a = await AlertasRepositoryImpl(AlertasRemoteDatasource(api.cliente())).obtener();
    final vigencia = a.documentos.last;
    expect(vigencia.estado, EstadoDocumento.falta);
    expect(vigencia.revision, isNull);
    expect(vigencia.nombre, 'Certificado de vigencia');
    expect(a.documentos.first.revision, RevisionDocumento.pendiente);

    final alertas = alertasDe(a);
    expect(alertas.map((x) => x.titulo), ['Resolución sanitaria rechazada', 'Falta el certificado de vigencia']);
    expect(alertas.every((x) => x.severidad == Severidad.critica), isTrue);
  });

  test('próximo martes', () {
    expect(proximoMartes(DateTime(2026, 11, 23)), DateTime(2026, 11, 24)); // lunes
    expect(proximoMartes(DateTime(2026, 11, 24)), DateTime(2026, 12, 1)); // martes -> el siguiente
  });

  group('precios sobre la competencia (KAN-213)', () {
    Map<String, dynamic> base([List<Object>? precios]) => {
          'documentos': [],
          'stockBajo': [],
          'porCobrar': {
            'entregadoSinLiquidar': 0,
            'liquidacionesPendientes': 0,
            'total': 0,
            'proximaLiquidacion': '2026-11-24'
          },
          'enviosPorDespachar': 0,
          if (precios != null) 'preciosSobreCompetencia': precios,
        };

    test('se parsean con todos sus campos y cuentan como aviso', () async {
      final api = ApiSimulada({
        'GET /alertas/proveedor': (
          200,
          base([
            {
              'ofertaId': 10,
              'productoId': 5,
              'producto': 'Harina sin polvos de hornear',
              'formato': 'Saco 25 kg',
              'unidadesPorCaja': 1,
              'miPrecio': 22490,
              'miPrecioPorUnidad': 22490,
              'precioMasBajoPorUnidad': 20990,
              'diferenciaPorUnidad': 1500,
              'diferenciaPct': 7.1,
              'umbral': 1049,
              'posicion': 2,
              'total': 2,
            }
          ])
        ),
      });
      final a = await AlertasRepositoryImpl(AlertasRemoteDatasource(api.cliente())).obtener();
      final p = a.preciosSobreCompetencia.single;
      expect((p.ofertaId, p.producto, p.miPrecioPorUnidad, p.precioMasBajoPorUnidad), (10, 'Harina sin polvos de hornear', 22490, 20990));
      expect((p.diferenciaPorUnidad, p.diferenciaPct, p.umbral, p.posicion, p.total), (1500, 7.1, 1049, 2, 2));
      final alerta = alertasDe(a).single;
      expect(alerta.severidad, Severidad.advertencia);
      expect(alerta.titulo, 'Tu precio está sobre la competencia: Harina sin polvos de hornear');
      expect(alerta.detalle, contains(r'$1.500 más (7,1 %), sobre el umbral de $1.049'));
      expect(alerta.detalle, contains('se sigue mostrando en el comparador'));
    });

    test('un backend sin el campo deja la lista vacía', () async {
      final api = ApiSimulada({'GET /alertas/proveedor': (200, base())});
      final a = await AlertasRepositoryImpl(AlertasRemoteDatasource(api.cliente())).obtener();
      expect(a.preciosSobreCompetencia, isEmpty);
      expect(alertasDe(a), isEmpty);
    });

    test('porcentaje con coma y sin decimales de más', () {
      expect(formatearPorcentajeAlerta(7.1), '7,1 %');
      expect(formatearPorcentajeAlerta(12.0), '12 %');
    });
  });
}
