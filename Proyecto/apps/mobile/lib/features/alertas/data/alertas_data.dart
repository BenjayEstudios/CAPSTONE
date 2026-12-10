import '../../../core/error/failure.dart';
import '../../../core/fake/fake_backend.dart';
import '../../../core/fake/fake_panel_proveedor.dart';
import '../../../core/fake/fake_providers.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/parseo.dart';
import '../domain/alertas.dart';

abstract interface class AlertasDatasource {
  Future<Map<String, dynamic>> obtener();
}

class AlertasRemoteDatasource implements AlertasDatasource {
  const AlertasRemoteDatasource(this._api, {this.ahora = DateTime.now});
  final ApiClient _api;
  final DateTime Function() ahora;

  @override
  Future<Map<String, dynamic>> obtener() async {
    try {
      return Map<String, dynamic>.from(await _api.get('/alertas/proveedor') as Map);
    } on NotFoundFailure {
      // Mientras el backend no tenga /alertas/proveedor, se arma lo que se
      // puede con endpoints que ya existen (ver API_CONTRACT.md).
      return _parcial();
    }
  }

  // GET /liquidaciones/mias?estado=pendiente: lo que Cotizapp ya liquidó y
  // falta pagar. GET /ordenes?estado=por_despachar: solo se usa el total.
  Future<Map<String, dynamic>> _parcial() async {
    var pendientes = 0;
    for (var pagina = 1, paginas = 1; pagina <= paginas; pagina++) {
      final j = Map<String, dynamic>.from(await _api
          .get('/liquidaciones/mias', query: {'estado': 'pendiente', 'pagina': pagina, 'tamano': 100}) as Map);
      for (final l in j['items'] as List) {
        pendientes += (l as Map)['montoNeto'] as int;
      }
      paginas = j['totalPaginas'] as int? ?? 1;
    }
    final porDespachar = Map<String, dynamic>.from(
        await _api.get('/ordenes', query: {'estado': 'por_despachar', 'pagina': 1, 'tamano': 1}) as Map);
    return {
      'documentos': const <Object>[],
      'stockBajo': const <Object>[],
      'porCobrar': {
        'entregadoSinLiquidar': 0,
        'liquidacionesPendientes': pendientes,
        'total': pendientes,
        'proximaLiquidacion': fechaIso(proximoMartes(ahora())),
      },
      'enviosPorDespachar': porDespachar['total'] as int? ?? 0,
      'parcial': true,
    };
  }
}

// Cotizapp liquida cada martes lo entregado la semana anterior (el mismo
// cálculo que el fake).
DateTime proximoMartes(DateTime hoy) {
  var martes = DateTime(hoy.year, hoy.month, hoy.day + 1);
  while (martes.weekday != DateTime.tuesday) {
    martes = DateTime(martes.year, martes.month, martes.day + 1);
  }
  return martes;
}

String fechaIso(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

class AlertasFakeDatasource implements AlertasDatasource {
  const AlertasFakeDatasource(this._backend, this._usuario, {this.latencia = Duration.zero});
  final FakeBackend _backend;
  final int Function() _usuario;
  final Duration latencia;

  @override
  Future<Map<String, dynamic>> obtener() => llamadaFake(latencia, () => _backend.alertasProveedor(_usuario()));
}

class AlertasRepositoryImpl implements AlertasRepository {
  const AlertasRepositoryImpl(this._datasource);
  final AlertasDatasource _datasource;

  @override
  Future<AlertasProveedor> obtener() async {
    final j = await _datasource.obtener();
    return parsear(() {
      final c = j['porCobrar'] as Map<String, dynamic>;
      return AlertasProveedor(
        documentos: [
          for (final d in j['documentos'] as List)
            DocumentoProveedor(
              tipo: d['tipo'] as String,
              venceEn: d['venceEn'] == null ? null : DateTime.parse('${d['venceEn']}T00:00:00'),
              estado: switch (d['estado']) {
                'vencido' => EstadoDocumento.vencido,
                'por_vencer' => EstadoDocumento.porVencer,
                'falta' => EstadoDocumento.falta,
                _ => EstadoDocumento.alDia,
              },
              diasParaVencer: d['diasParaVencer'] as int?,
              revision: switch (d['revision']) {
                'pendiente' => RevisionDocumento.pendiente,
                'aprobado' => RevisionDocumento.aprobado,
                'rechazado' => RevisionDocumento.rechazado,
                _ => null,
              },
            ),
        ],
        stockBajo: [
          for (final s in j['stockBajo'] as List)
            StockBajo(
              ofertaId: s['ofertaId'] as int,
              producto: s['producto'] as String,
              cajasDisponibles: s['cajasDisponibles'] as int,
              cajasIniciales: s['cajasIniciales'] as int?,
            ),
        ],
        porCobrar: PorCobrar(
          entregadoSinLiquidar: c['entregadoSinLiquidar'] as int,
          liquidacionesPendientes: c['liquidacionesPendientes'] as int,
          total: c['total'] as int,
          proximaLiquidacion: DateTime.parse('${c['proximaLiquidacion']}T00:00:00'),
        ),
        enviosPorDespachar: j['enviosPorDespachar'] as int? ?? 0,
        preciosSobreCompetencia: [
          for (final p in (j['preciosSobreCompetencia'] as List?) ?? const [])
            PrecioSobreCompetencia(
              ofertaId: p['ofertaId'] as int,
              productoId: p['productoId'] as int,
              producto: p['producto'] as String,
              formato: p['formato'] as String?,
              unidadesPorCaja: p['unidadesPorCaja'] as int? ?? 1,
              miPrecio: p['miPrecio'] as int,
              miPrecioPorUnidad: p['miPrecioPorUnidad'] as int,
              precioMasBajoPorUnidad: p['precioMasBajoPorUnidad'] as int,
              diferenciaPorUnidad: p['diferenciaPorUnidad'] as int,
              diferenciaPct: (p['diferenciaPct'] as num).toDouble(),
              umbral: p['umbral'] as int,
              posicion: p['posicion'] as int,
              total: p['total'] as int,
            ),
        ],
        parcial: j['parcial'] as bool? ?? false,
      );
    });
  }
}
