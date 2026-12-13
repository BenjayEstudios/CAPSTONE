import 'package:cotizapp_mobile/core/app.dart';
import 'package:cotizapp_mobile/core/error/failure.dart';
import 'package:cotizapp_mobile/core/fake/fake_backend.dart';
import 'package:cotizapp_mobile/core/fake/fake_proveedor_extra.dart';
import 'package:cotizapp_mobile/core/fake/fake_ventas_proveedor.dart';
import 'package:cotizapp_mobile/core/widgets/barra_estado.dart';
import 'package:cotizapp_mobile/features/documentos/data/documentos_data.dart';
import 'package:cotizapp_mobile/features/documentos/domain/documentos.dart';
import 'package:cotizapp_mobile/features/liquidaciones/data/liquidaciones_data.dart';
import 'package:cotizapp_mobile/features/ordenes/data/ventas_proveedor_data.dart';
import 'package:cotizapp_mobile/features/ordenes/domain/venta_proveedor.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/api_simulada.dart';
import '../../helpers/pruebas.dart';
import '../carro/carro_flujo_test.dart' show entrarComo, irA;
import '../ordenes/ordenes_proveedor_flujo_test.dart' show ingresar;

// Funciones del distribuidor de la revisión del 2026-12-12: documentos con
// su estado, depósito anticipado, filtros y badge de órdenes, y anular
// productos con motivo.

Future<void> _tocar(WidgetTester tester, Finder f) async {
  FocusManager.instance.primaryFocus?.unfocus();
  await tester.pumpAndSettle();
  if (f.evaluate().isEmpty) {
    await tester.scrollUntilVisible(f, 300, scrollable: find.byType(Scrollable).first);
  }
  await tester.ensureVisible(f);
  await tester.pumpAndSettle();
  await tester.tap(f);
  await tester.pumpAndSettle();
}

void main() {
  group('pantallas', () {
    testWidgets('distribuidor en revisión: encabezado con barra de estado clara y estado de cada documento',
        (tester) async {
      usarPantallaDeTelefono(tester);
      await tester.pumpWidget(ProviderScope(overrides: overridesDePrueba(), child: const CotizappMobileApp()));
      await tester.pumpAndSettle();
      await ingresar(tester, 'contacto@laspalmas.test');

      expect(find.text('Tu cuenta está en revisión'), findsOneWidget);
      // Íconos claros de la barra de estado sobre el encabezado petróleo.
      expect(find.byType(BarraEstadoLaguna), findsOneWidget);
      expect(find.text('Inicio de actividades'), findsOneWidget);
      expect(find.textContaining('Motivo del rechazo: El documento está ilegible'), findsOneWidget);
      expect(find.text('En revisión'), findsOneWidget);
      expect(find.text('Sin subir'), findsOneWidget);
      expect(find.text('0 de 3 aprobados · 1 en revisión · 1 rechazado · 1 sin subir'), findsOneWidget);
      expect(find.text('Carpeta tributaria'), findsNothing);
      expect(tester.takeException(), isNull);
    });

    testWidgets('pedir depósito anticipado: comisión por tramo y queda en la lista', (tester) async {
      await entrarComo(tester, 'Distribuidor');
      // En el seed todo lo entregado ya está en un corte semanal: se entrega
      // CM-10002 (listo para retiro) para tener algo que adelantar.
      await irA(tester, 'Órdenes');
      await _tocar(tester, find.text('Marcar entregado'));
      await _tocar(tester, find.text('Confirmar'));
      await irA(tester, 'Alertas');
      await _tocar(tester, find.byKey(const Key('ir-liquidaciones')));
      expect(find.text('Liquidaciones'), findsOneWidget);
      expect(find.text('Entregado sin liquidar'), findsOneWidget);

      await _tocar(tester, find.byKey(const Key('pedir-anticipo')));
      expect(find.text('Depósito anticipado'), findsWidgets);
      expect(find.text('Comisión por anticipo'), findsOneWidget);
      // La entrega recién marcada viene en la lista, marcada.
      expect(find.text('CM-10002'), findsOneWidget);
      expect(find.text('Entregas a adelantar: 1 de 1'), findsOneWidget);
      await _tocar(tester, find.byKey(const Key('confirmar-anticipo')));
      // Confirmación con el resumen.
      expect(find.text('¿Enviar la solicitud de depósito anticipado?'), findsOneWidget);
      await _tocar(tester, find.byKey(const Key('aceptar-anticipo')));
      // Queda pendiente de aprobación del admin: no se puede pedir otro.
      expect(find.text('Enviamos tu solicitud; Cotizapp la revisa y te avisamos por correo.'), findsOneWidget);
      expect(find.byKey(const Key('pedir-anticipo')), findsNothing);
      expect(find.text('Pendiente de aprobación'), findsOneWidget);
      expect(find.byKey(const Key('cancelar-solicitud')), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('órdenes: badge por preparar, filtros por estado y búsqueda', (tester) async {
      usarPantallaDeTelefono(tester);
      await tester.pumpWidget(ProviderScope(overrides: overridesDePrueba(), child: const CotizappMobileApp()));
      await tester.pumpAndSettle();
      await ingresar(tester, 'pedidos@vallecentral.test');

      // Valle Central: CM-10011 por despachar -> badge 1 en Órdenes.
      final barra = find.byType(NavigationBar);
      expect(find.descendant(of: barra, matching: find.descendant(of: find.byType(Badge), matching: find.text('1'))),
          findsOneWidget);

      await irA(tester, 'Órdenes');
      expect(find.text('Vigentes (2)'), findsOneWidget);
      await _tocar(tester, find.byKey(const Key('filtro-porDespachar')));
      expect(find.text('CM-10011'), findsOneWidget);
      expect(find.text('CM-10002'), findsNothing);

      await _tocar(tester, find.byKey(const Key('filtro-todas')));
      await tester.enterText(find.byKey(const Key('ordenes-buscar')), 'cm-10002');
      await tester.pumpAndSettle();
      expect(find.text('CM-10002'), findsOneWidget);
      expect(find.text('CM-10011'), findsNothing);
      expect(tester.takeException(), isNull);
    });

    testWidgets('anular un producto con motivo antes de despachar', (tester) async {
      usarPantallaDeTelefono(tester);
      await tester.pumpWidget(ProviderScope(overrides: overridesDePrueba(), child: const CotizappMobileApp()));
      await tester.pumpAndSettle();
      await ingresar(tester, 'pedidos@vallecentral.test');
      await irA(tester, 'Órdenes');
      await _tocar(tester, find.text('CM-10011'));

      expect(find.text('Historial'), findsOneWidget);
      await _tocar(tester, find.byKey(const Key('anular-productos')));
      await _tocar(tester, find.byType(CheckboxListTile).first);
      await _tocar(tester, find.widgetWithText(ChoiceChip, 'Sin stock'));
      await _tocar(tester, find.byKey(const Key('confirmar-anulacion')));

      expect(find.textContaining('CM-10011: anulaste 1 producto'), findsOneWidget);
      expect(find.textContaining('Anulado: Sin stock'), findsOneWidget);
      final historial = find.textContaining('Anulaste 1 producto (Sin stock)');
      await tester.scrollUntilVisible(historial, 300, scrollable: find.byType(Scrollable).first);
      expect(historial, findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  });

  group('fake', () {
    late FakeBackend backend;
    setUp(() => backend = FakeBackend(ahora: () => DateTime.utc(2026, 11, 18, 12)));

    test('documentos: inicio de actividades y resumen por revisión', () {
      final losAndes = backend.misDocumentos(4);
      expect((losAndes['items'] as List).map((i) => i['tipo']),
          ['inicio_actividades', 'resolucion_sanitaria', 'vigencia']);
      expect(losAndes['resumen']['completo'], isTrue);
      // En revisión puede ver sus documentos, pero no sus liquidaciones.
      expect(backend.misDocumentos(7)['resumen']['rechazados'], 1);
      expect(() => backend.vistaDepositoAnticipado(7),
          throwsA(isA<ForbiddenFailure>().having((f) => f.code, 'code', 'PROVEEDOR_EN_REVISION')));
    });

    test('depósito anticipado: el neto confirmado tiene que calzar y una solicitud a la vez', () {
      expect(backend.vistaDepositoAnticipado(4)['motivo'], 'SIN_PENDIENTES', reason: 'el seed ya liquidó todo');
      // Los Andes entrega su envío listo para retiro (CM-10002).
      final envio = backend.ordenes.expand((o) => o.envios).firstWhere((e) => e.proveedorId == 2 && e.estado == 'listo_retiro');
      backend.cambiarEstadoEnvio(4, envio.id, {'estado': 'entregado'});
      final vista = backend.vistaDepositoAnticipado(4);
      expect(vista['disponible'], isTrue);
      final neto = vista['acumulado']['montoNeto'] as int;
      expect(vista['netoARecibir'], neto - comisionAnticipoFake(neto));
      expect(() => backend.pedirDepositoAnticipado(4, {'netoConfirmado': 1}),
          throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'ACUMULADO_CAMBIO')));
      final solicitud = backend.pedirDepositoAnticipado(4, {'netoConfirmado': vista['netoARecibir']})['solicitud'];
      expect(backend.vistaDepositoAnticipado(4)['motivo'], 'SOLICITUD_PENDIENTE');
      // Al aprobarla queda la liquidación anticipada por pagar.
      backend.aprobarSolicitudAnticipo(solicitud['id'] as int);
      expect(backend.vistaDepositoAnticipado(4)['motivo'], 'ANTICIPO_ABIERTO');
    });

    test('anular: motivo "otro" pide detalle, una línea ajena es inválida y anular todo cancela', () {
      final resumen = backend.resumenVentas(5);
      final envioId = resumen['ultima']['envioId'] as int;
      final detalle = backend.detalleVenta(5, envioId);
      final lineas = [for (final l in detalle['lineas'] as List) l['id'] as int];
      expect(() => backend.anularLineas(5, envioId, {'lineas': lineas, 'motivo': 'otro'}),
          throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'VALIDACION')));
      expect(() => backend.anularLineas(5, envioId, {'lineas': [99999], 'motivo': 'sin_stock'}),
          throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'LINEA_INVALIDA')));
      final r = backend.anularLineas(5, envioId, {'lineas': lineas, 'motivo': 'producto_danado'});
      expect(r['estado'], 'cancelado');
      expect(r['despachoDevuelto'], detalle['montos']['despacho']);
      expect(() => backend.cambiarEstadoEnvio(5, envioId, {'estado': 'en_preparacion'}),
          throwsA(isA<ValidationFailure>()));
    });

    test('el proveedor ya no cancela por PATCH de estado: usa la anulación', () {
      final envioId = backend.resumenVentas(5)['ultima']['envioId'] as int;
      expect(() => backend.cambiarEstadoEnvio(5, envioId, {'estado': 'cancelado'}),
          throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'USAR_ANULACION')));
    });
  });

  group('API', () {
    test('GET /proveedor/documentos: la forma nueva y la anterior (carpeta tributaria, sin revision)', () async {
      final api = ApiSimulada({
        'GET /proveedor/documentos': (
          200,
          {
            'items': [
              {
                'tipo': 'carpeta_tributaria',
                'nombre': 'Carpeta tributaria',
                'requiereVencimiento': false,
                'estado': 'al_dia',
                'actual': {'venceEn': null, 'revisionEstado': 'rechazado', 'motivoRechazo': 'Ilegible'},
              },
              {'tipo': 'vigencia', 'nombre': 'Certificado de vigencia', 'estado': 'falta', 'actual': null},
            ],
          }
        ),
      });
      final d = await DocumentosRepositoryImpl(DocumentosRemoteDatasource(api.cliente())).listar();
      expect(d.items.first.revision, RevisionEmpresa.rechazado);
      expect(d.items.first.motivoRechazo, 'Ilegible');
      expect(d.items.last.revision, RevisionEmpresa.sinSubir);
      expect(d.resumen.rechazados, 1);
      expect(d.resumen.completo, isFalse);
    });

    test('POST /liquidaciones/anticipada manda el neto visto; ACUMULADO_CAMBIO sube como Failure', () async {
      final api = ApiSimulada({
        'POST /liquidaciones/anticipada': (
          409,
          {
            'error': {'code': 'ACUMULADO_CAMBIO', 'message': 'Lo acumulado cambió'}
          }
        ),
      });
      final repo = LiquidacionesRepositoryImpl(LiquidacionesRemoteDatasource(api.cliente()));
      await expectLater(repo.pedirAnticipo(netoConfirmado: 472479),
          throwsA(isA<ValidationFailure>().having((f) => f.code, 'code', 'ACUMULADO_CAMBIO')));
      expect((api.pedidos.last.data as Map)['netoConfirmado'], 472479);
    });

    test('POST /proveedor/ventas/:id/anular con líneas, motivo y detalle', () async {
      final api = ApiSimulada({
        'POST /proveedor/ventas/1/anular': (
          201,
          {
            'envioId': 1,
            'estado': 'en_preparacion',
            'monto': 12490,
            'reembolso': {'resultado': 'error', 'error': 'pasarela caída'},
            'correo': 'ok',
          }
        ),
      });
      final r = await VentasProveedorRepositoryImpl(VentasProveedorRemoteDatasource(api.cliente()))
          .anular(1, lineas: [12], motivo: MotivoAnulacion.sinStock, detalle: '  ');
      expect(r.monto, 12490);
      expect(r.reembolsoOk, isFalse);
      expect(r.envioCancelado, isFalse);
      final body = api.pedidos.last.data as Map;
      expect(body['lineas'], [12]);
      expect(body['motivo'], 'sin_stock');
      expect(body.containsKey('detalle'), isFalse);
    });
  });
}
