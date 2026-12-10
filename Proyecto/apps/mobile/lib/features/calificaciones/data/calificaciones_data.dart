import '../../../core/error/failure.dart';
import '../../../core/fake/fake_backend.dart';
import '../../../core/fake/fake_panel_proveedor.dart';
import '../../../core/fake/fake_providers.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/parseo.dart';
import '../domain/calificaciones.dart';

abstract interface class CalificacionesDatasource {
  Future<Map<String, dynamic>> recibidas();
}

class CalificacionesRemoteDatasource implements CalificacionesDatasource {
  const CalificacionesRemoteDatasource(this._api);
  final ApiClient _api;

  @override
  Future<Map<String, dynamic>> recibidas() async {
    try {
      return Map<String, dynamic>.from(await _api.get('/calificaciones/recibidas') as Map);
    } on NotFoundFailure catch (e) {
      // Solo si falta la ruta (404 sin code); ver API_CONTRACT.md.
      if (e.code != null) rethrow;
      return _parcial();
    }
  }

  // Lo que se puede armar con endpoints que ya existen:
  // - GET /proveedor/perfil: id de la organización y % de entregas a tiempo.
  // - GET /ofertas + GET /catalogo/productos/:id: la ficha pública trae el
  //   promedio y la cantidad de calificaciones de cada proveedor.
  Future<Map<String, dynamic>> _parcial() async {
    final perfil = Map<String, dynamic>.from(await _api.get('/proveedor/perfil') as Map);
    Map<String, dynamic>? calificacion;
    try {
      final ofertas = Map<String, dynamic>.from(
          await _api.get('/ofertas', query: {'estado': 'publicada', 'pagina': 1, 'tamano': 1}) as Map);
      final items = ofertas['items'] as List;
      if (items.isNotEmpty) {
        final ficha = Map<String, dynamic>.from(
            await _api.get('/catalogo/productos/${(items.first as Map)['productoId']}') as Map);
        for (final o in ficha['ofertas'] as List) {
          final proveedor = (o as Map)['proveedor'] as Map;
          if (proveedor['id'] == perfil['id']) {
            calificacion = Map<String, dynamic>.from(proveedor['calificacion'] as Map);
            break;
          }
        }
      }
    } on Failure {
      // Sin ofertas publicadas o sin ficha: queda sin promedio.
    }
    return {
      'resumen': {
        'promedio': calificacion?['promedio'],
        'cantidad': calificacion?['cantidad'] ?? 0,
        'distribucion': <String, int>{},
      },
      'entregasATiempoPct': perfil['entregasATiempoPct'],
      'items': <Object>[],
      'parcial': true,
    };
  }
}

class CalificacionesFakeDatasource implements CalificacionesDatasource {
  const CalificacionesFakeDatasource(this._backend, this._usuario, {this.latencia = Duration.zero});
  final FakeBackend _backend;
  final int Function() _usuario;
  final Duration latencia;

  @override
  Future<Map<String, dynamic>> recibidas() => llamadaFake(latencia, () => _backend.calificacionesRecibidas(_usuario()));
}

class CalificacionesRepositoryImpl implements CalificacionesRepository {
  const CalificacionesRepositoryImpl(this._datasource);
  final CalificacionesDatasource _datasource;

  @override
  Future<CalificacionesRecibidas> recibidas() async {
    final j = await _datasource.recibidas();
    return parsear(() {
      final r = j['resumen'] as Map<String, dynamic>;
      final dist = r['distribucion'] as Map<String, dynamic>;
      return CalificacionesRecibidas(
        promedio: (r['promedio'] as num?)?.toDouble(),
        cantidad: r['cantidad'] as int,
        distribucion: {for (var p = 1; p <= 5; p++) p: (dist['$p'] as int?) ?? 0},
        entregasATiempoPct: (j['entregasATiempoPct'] as num?)?.toDouble(),
        items: [
          for (final i in j['items'] as List)
            CalificacionRecibida(
              puntaje: i['puntaje'] as int,
              comentario: i['comentario'] as String?,
              ordenCodigo: i['ordenCodigo'] as String,
              cliente: i['cliente'] as String,
              creadaEn: DateTime.parse(i['creadaEn'] as String),
            ),
        ],
        parcial: j['parcial'] as bool? ?? false,
      );
    });
  }
}
