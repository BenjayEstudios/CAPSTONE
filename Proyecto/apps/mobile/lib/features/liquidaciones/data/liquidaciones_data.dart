import '../../../core/fake/fake_backend.dart';
import '../../../core/fake/fake_proveedor_extra.dart';
import '../../../core/fake/fake_providers.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/parseo.dart';
import '../domain/liquidaciones.dart';

abstract interface class LiquidacionesDatasource {
  Future<Map<String, dynamic>> listar();
  Future<Map<String, dynamic>> vistaAnticipo();
  Future<Map<String, dynamic>> pedirAnticipo(Map<String, dynamic> body);
}

class LiquidacionesRemoteDatasource implements LiquidacionesDatasource {
  const LiquidacionesRemoteDatasource(this._api);

  final ApiClient _api;

  @override
  Future<Map<String, dynamic>> listar() async =>
      Map<String, dynamic>.from(await _api.get('/liquidaciones/mias', query: {'tamano': 50}) as Map);

  @override
  Future<Map<String, dynamic>> vistaAnticipo() async =>
      Map<String, dynamic>.from(await _api.get('/liquidaciones/anticipada') as Map);

  @override
  Future<Map<String, dynamic>> pedirAnticipo(Map<String, dynamic> body) async =>
      Map<String, dynamic>.from(await _api.post('/liquidaciones/anticipada', body: body) as Map);
}

class LiquidacionesFakeDatasource implements LiquidacionesDatasource {
  const LiquidacionesFakeDatasource(this._backend, this._usuario, {this.latencia = Duration.zero});

  final FakeBackend _backend;
  final int Function() _usuario;
  final Duration latencia;

  @override
  Future<Map<String, dynamic>> listar() => llamadaFake(latencia, () => _backend.misLiquidaciones(_usuario()));

  @override
  Future<Map<String, dynamic>> vistaAnticipo() =>
      llamadaFake(latencia, () => _backend.vistaDepositoAnticipado(_usuario()));

  @override
  Future<Map<String, dynamic>> pedirAnticipo(Map<String, dynamic> body) =>
      llamadaFake(latencia, () => _backend.pedirDepositoAnticipado(_usuario(), body));
}

class LiquidacionesRepositoryImpl implements LiquidacionesRepository {
  const LiquidacionesRepositoryImpl(this._ds);

  final LiquidacionesDatasource _ds;

  @override
  Future<List<Liquidacion>> listar() async {
    final json = await _ds.listar();
    return parsear(() {
      final lista = [for (final i in (json['items'] as List).cast<Map<String, dynamic>>()) liquidacionDesdeJson(i)];
      return lista..sort((a, b) => b.periodoHasta.compareTo(a.periodoHasta));
    });
  }

  @override
  Future<VistaAnticipo> vistaAnticipo() async {
    final json = await _ds.vistaAnticipo();
    return parsear(() => vistaAnticipoDesdeJson(json));
  }

  @override
  Future<Liquidacion> pedirAnticipo({required int netoConfirmado}) async {
    final json = await _ds.pedirAnticipo({'netoConfirmado': netoConfirmado});
    return parsear(() => liquidacionDesdeJson(json['liquidacion'] as Map<String, dynamic>));
  }
}

DateTime? _fecha(Object? v) => v == null ? null : DateTime.parse(v as String);

// Los campos tipo y comisionAnticipo son del 2026-12-12: sin ellos (backend
// anterior), semanal y 0.
Liquidacion liquidacionDesdeJson(Map<String, dynamic> j) => Liquidacion(
      id: j['id'] as int,
      periodoDesde: DateTime.parse(j['periodoDesde'] as String),
      periodoHasta: DateTime.parse(j['periodoHasta'] as String),
      montoBruto: j['montoBruto'] as int,
      comision: j['comision'] as int,
      comisionAnticipo: j['comisionAnticipo'] as int? ?? 0,
      montoNeto: j['montoNeto'] as int,
      pagada: j['estado'] == 'pagada',
      pagadaEn: _fecha(j['pagadaEn']),
      tipo: TipoLiquidacion.desdeCodigo(j['tipo'] as String?),
    );

VistaAnticipo vistaAnticipoDesdeJson(Map<String, dynamic> j) {
  final a = j['acumulado'] as Map<String, dynamic>;
  final abierta = j['solicitudAbierta'] as Map<String, dynamic>?;
  return VistaAnticipo(
    disponible: j['disponible'] as bool,
    motivo: MotivoSinAnticipo.desdeCodigo(j['motivo'] as String?),
    mensaje: j['mensaje'] as String?,
    acumulado: AcumuladoSinLiquidar(
      envios: a['envios'] as int,
      montoBruto: a['montoBruto'] as int,
      comision: a['comision'] as int,
      montoNeto: a['montoNeto'] as int,
      desde: _fecha(a['desde']),
      hasta: _fecha(a['hasta']),
    ),
    comisionAnticipo: j['comisionAnticipo'] as int,
    netoARecibir: j['netoARecibir'] as int,
    tramo: j['tramo'] as String?,
    tramos: (j['tramos'] as List?)?.cast<String>() ?? tramosComisionAnticipo,
    solicitudAbierta: abierta == null ? null : liquidacionDesdeJson(abierta),
  );
}
