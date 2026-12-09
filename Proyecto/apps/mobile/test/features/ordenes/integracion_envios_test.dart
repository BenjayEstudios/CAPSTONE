import 'package:cotizapp_mobile/core/fake/fake_backend.dart';
import 'package:cotizapp_mobile/core/fake/fake_courier.dart';
import 'package:cotizapp_mobile/features/ordenes/data/ordenes_fake_datasource.dart';
import 'package:cotizapp_mobile/features/ordenes/data/ordenes_repository_impl.dart';
import 'package:cotizapp_mobile/features/ordenes/domain/orden.dart';
import 'package:cotizapp_mobile/features/ordenes/presentation/cliente/seguimiento_courier.dart';
import 'package:flutter_test/flutter_test.dart';

// Ajustes de la integración del 2026-12-09 (docs/cambios/2026-12-08-integracion-trabajo-nocturno.md):
// estado de la orden con la regla nueva del backend, envios[].courier para
// decidir si se pide el seguimiento, y `pasarela` para nombrar el medio de pago.
const valleCentral = 5;

Map<String, dynamic> _orden({String? pasarela, Map<String, dynamic> envio = const {}}) => {
      'id': 1,
      'codigo': 'CM-1',
      'estado': 'despachada',
      'estadoPago': 'pagado',
      'creadaEn': '2026-12-01T12:00:00.000Z',
      'medioPago': 'tarjeta',
      'pasarela': pasarela,
      'subtotal': 1000,
      'costoDespachoTotal': 0,
      'total': 1000,
      'envios': [
        {
          'id': 7,
          'proveedorId': 2,
          'proveedorNombre': 'Los Andes',
          'modalidad': 'despacho',
          'subtotal': 1000,
          'estado': 'despachado',
          'actualizadoEn': '2026-12-02T12:00:00.000Z',
          ...envio,
        },
      ],
    };

void main() {
  test('estado de la orden: despachada solo si todos los envíos salieron, como el backend', () {
    expect(FakeBackend.estadoOrdenDesdeEnvios(['despachado', 'por_despachar']), 'en_preparacion');
    expect(FakeBackend.estadoOrdenDesdeEnvios(['despachado', 'en_preparacion']), 'en_preparacion');
    expect(FakeBackend.estadoOrdenDesdeEnvios(['despachado', 'listo_retiro', 'cancelado']), 'despachada');
    expect(FakeBackend.estadoOrdenDesdeEnvios(['entregado', 'despachado']), 'despachada');
    expect(FakeBackend.estadoOrdenDesdeEnvios(['entregado', 'cancelado']), 'entregada');
    expect(FakeBackend.estadoOrdenDesdeEnvios(['por_despachar', 'por_despachar']), 'pagada');
    expect(FakeBackend.estadoOrdenDesdeEnvios(['cancelado']), isNull);
  });

  test('el seguimiento se pide solo si envios[].courier no es null (o si la API no manda el campo)', () {
    final conCourier = ordenDesdeJson(_orden(envio: {
      'courier': {'courier': 'SIMULADO', 'codigoSeguimiento': 'SIM-1'}
    })).envios.single;
    expect((conCourier.codigoSeguimiento, conCourier.courierConocido), ('SIM-1', true));
    expect(SeguimientoCourier.aplica(conCourier), isTrue);

    final sinCourier = ordenDesdeJson(_orden(envio: {'courier': null})).envios.single;
    expect(SeguimientoCourier.aplica(sinCourier), isFalse);

    final backendAnterior = ordenDesdeJson(_orden()).envios.single;
    expect(backendAnterior.courierConocido, isFalse);
    expect(SeguimientoCourier.aplica(backendAnterior), isTrue);

    final porDespachar = ordenDesdeJson(_orden(envio: {
      'estado': 'en_preparacion',
      'courier': {'courier': 'SIMULADO', 'codigoSeguimiento': 'SIM-1'}
    })).envios.single;
    expect(SeguimientoCourier.aplica(porDespachar), isFalse);
  });

  test('el medio de pago se nombra con `pasarela`, como la web', () {
    expect(ordenDesdeJson(_orden(pasarela: 'webpay')).etiquetaPago, 'Tarjeta (Webpay)');
    expect(ordenDesdeJson(_orden(pasarela: 'paypal')).etiquetaPago, 'Tarjeta (PayPal)');
    expect(ordenDesdeJson(_orden(pasarela: 'simulada')).etiquetaPago, 'Tarjeta (pago de prueba)');
    expect(ordenDesdeJson(_orden()).etiquetaPago, 'Tarjeta de crédito o débito');
  });

  test('el fake manda envios[].courier al despachar y `pasarela` en las órdenes con tarjeta', () async {
    final backend = FakeBackend(ahora: () => DateTime.utc(2026, 11, 18, 15));
    final o = backend.ordenes.firstWhere((o) => o.id == 11);
    final envioId = o.envios.single.id;
    final repo = OrdenesRepositoryImpl(OrdenesFakeDatasource(backend, () => valleCentral));

    var envio = (await repo.obtener(o.id)).envios.single;
    expect((envio.courierConocido, envio.codigoSeguimiento), (true, null));
    expect(SeguimientoCourier.aplica(envio), isFalse);

    await repo.cambiarEstadoEnvio(envioId, EstadoEnvio.enPreparacion);
    await repo.cambiarEstadoEnvio(envioId, EstadoEnvio.despachado);
    envio = (await repo.obtener(o.id)).envios.single;
    expect(envio.codigoSeguimiento, codigoSeguimientoFake(envioId));
    expect(SeguimientoCourier.aplica(envio), isTrue);

    final json = backend.obtenerOrden(o.usuarioId, o.id);
    expect(json['pasarela'], o.medioPago == 'tarjeta' ? 'webpay' : null);
  });
}
