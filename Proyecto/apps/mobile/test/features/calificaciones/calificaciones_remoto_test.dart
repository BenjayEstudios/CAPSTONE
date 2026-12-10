import 'package:cotizapp_mobile/features/calificaciones/data/calificaciones_data.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/api_simulada.dart';

void main() {
  test('sin /calificaciones/recibidas arma promedio y entregas a tiempo con perfil y ficha', () async {
    final api = ApiSimulada({
      'GET /proveedor/perfil': (200, {'id': 2, 'nombreFantasia': 'Los Andes Food Service', 'entregasATiempoPct': 96.5}),
      'GET /ofertas': (
        200,
        {
          'items': [
            {'id': 34, 'productoId': 17, 'proveedorId': 2, 'estado': 'publicada'}
          ],
          'total': 36,
        }
      ),
      'GET /catalogo/productos/17': (
        200,
        {
          'id': 17,
          'ofertas': [
            {
              'id': 35,
              'proveedor': {
                'id': 3,
                'calificacion': {'promedio': 3.82, 'cantidad': 11}
              }
            },
            {
              'id': 34,
              'proveedor': {
                'id': 2,
                'calificacion': {'promedio': 4.45, 'cantidad': 11}
              }
            },
          ],
        }
      ),
    });
    final c = await CalificacionesRepositoryImpl(CalificacionesRemoteDatasource(api.cliente())).recibidas();
    expect(c.parcial, isTrue);
    expect(c.promedio, 4.45);
    expect(c.cantidad, 11);
    expect(c.entregasATiempoPct, 96.5);
    expect(c.items, isEmpty);
    expect(api.pedidos.firstWhere((r) => r.path == '/ofertas').queryParameters['estado'], 'publicada');
  });

  test('sin ofertas publicadas queda sin promedio, pero no falla', () async {
    final api = ApiSimulada({
      'GET /proveedor/perfil': (200, {'id': 2, 'entregasATiempoPct': null}),
      'GET /ofertas': (200, {'items': [], 'total': 0}),
    });
    final c = await CalificacionesRepositoryImpl(CalificacionesRemoteDatasource(api.cliente())).recibidas();
    expect(c.parcial, isTrue);
    expect(c.promedio, isNull);
    expect(c.cantidad, 0);
  });
}
