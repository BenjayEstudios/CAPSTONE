import 'fake_backend.dart';

// Courier simulado del fake (KAN-215), con las mismas formas que el backend
// (CourierSimulado + GET /ordenes/envios/:id/seguimiento). No guarda estado:
// todo envío de despacho que esté despachado o entregado tiene su código,
// derivado del id, y el estado avanza desde la hora en que se despachó.

String codigoSeguimientoFake(int envioId) => 'SIM-FAKE-${envioId.toString().padLeft(5, '0')}';

// Lo que agrega PATCH /ordenes/envios/:id/estado al pasar a "despachado".
Map<String, dynamic> envioCourierFake(int envioId) => {
      'integracion': 'simulado',
      'courier': 'SIMULADO',
      'codigoSeguimiento': codigoSeguimientoFake(envioId),
      'etiquetaUrl': null,
    };

// Etapas del courier simulado del backend: horas desde el despacho.
const _etapas = [
  (48, 'entregado', 'Entregado (simulado)'),
  (36, 'en_reparto', 'En reparto (simulado)'),
  (12, 'en_transito', 'En transito (simulado)'),
  (2, 'retirado', 'Retirado en bodega (simulado)'),
  (0, 'creado', 'Envio creado (simulado)'),
];

extension FakeCourier on FakeBackend {
  // GET /ordenes/envios/:id/seguimiento: lo ve quien ve la orden (comprador
  // dueño, proveedor del envío). 404 SIN_ENVIO_COURIER si no se despachó.
  Map<String, dynamic> seguimientoEnvio(int usuarioId, int envioId) {
    final orden = ordenes.where((o) => o.envios.any((e) => e.id == envioId)).firstOrNull;
    if (orden == null) FakeBackend.error(404, 'ENVIO_NO_ENCONTRADO', 'Envio no encontrado');
    final visible = obtenerOrden(usuarioId, orden.id);
    if (!(visible['envios'] as List).any((e) => (e as Map)['id'] == envioId)) {
      FakeBackend.error(404, 'ENVIO_NO_ENCONTRADO', 'Envio no encontrado');
    }
    final envio = orden.envios.firstWhere((e) => e.id == envioId);
    if (envio.modalidad != 'despacho' || !(envio.estado == 'despachado' || envio.estado == 'entregado')) {
      FakeBackend.error(404, 'SIN_ENVIO_COURIER', 'Este envio no se despacho por courier');
    }
    final horas = ahora().toUtc().difference(envio.actualizadoEn.toUtc()).inMinutes / 60;
    final etapa = envio.estado == 'entregado'
        ? _etapas.first
        : _etapas.skip(1).firstWhere((e) => horas >= e.$1, orElse: () => _etapas.last);
    return {
      'envioId': envio.id,
      'ordenId': orden.id,
      'courier': 'SIMULADO',
      'codigoSeguimiento': codigoSeguimientoFake(envio.id),
      'etiquetaUrl': null,
      'creadoEn': FakeBackend.iso(envio.actualizadoEn),
      'estado': etapa.$2,
      'detalle': etapa.$3,
      'actualizadoEn': FakeBackend.iso(envio.actualizadoEn.add(Duration(hours: etapa.$1))),
    };
  }
}
