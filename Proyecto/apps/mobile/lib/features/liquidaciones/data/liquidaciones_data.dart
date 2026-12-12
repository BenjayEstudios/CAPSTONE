import '../../../core/error/failure.dart';
import '../../../core/fake/fake_backend.dart';
import '../../../core/fake/fake_proveedor_extra.dart';
import '../../../core/fake/fake_providers.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/parseo.dart';
import '../domain/liquidaciones.dart';

abstract interface class LiquidacionesDatasource {
  Future<Map<String, dynamic>> listar();
  // envios null = todas las entregas elegibles (sin ?envios).
  Future<Map<String, dynamic>> vistaAnticipo({List<int>? envios});
  Future<Map<String, dynamic>> pedirAnticipo(Map<String, dynamic> body);
  Future<Map<String, dynamic>> cancelarSolicitud(int id);
}

class LiquidacionesRemoteDatasource implements LiquidacionesDatasource {
  const LiquidacionesRemoteDatasource(this._api);

  final ApiClient _api;

  @override
  Future<Map<String, dynamic>> listar() async =>
      Map<String, dynamic>.from(await _api.get('/liquidaciones/mias', query: {'tamano': 50}) as Map);

  @override
  Future<Map<String, dynamic>> vistaAnticipo({List<int>? envios}) async => Map<String, dynamic>.from(
      await _api.get('/liquidaciones/anticipada', query: envios == null ? null : {'envios': envios.join(',')}) as Map);

  @override
  Future<Map<String, dynamic>> pedirAnticipo(Map<String, dynamic> body) async =>
      Map<String, dynamic>.from(await _api.post('/liquidaciones/anticipada', body: body) as Map);

  @override
  Future<Map<String, dynamic>> cancelarSolicitud(int id) async =>
      Map<String, dynamic>.from(await _api.post('/liquidaciones/anticipada/solicitudes/$id/cancelar') as Map);
}

class LiquidacionesFakeDatasource implements LiquidacionesDatasource {
  const LiquidacionesFakeDatasource(this._backend, this._usuario, {this.latencia = Duration.zero});

  final FakeBackend _backend;
  final int Function() _usuario;
  final Duration latencia;

  @override
  Future<Map<String, dynamic>> listar() => llamadaFake(latencia, () => _backend.misLiquidaciones(_usuario()));

  @override
  Future<Map<String, dynamic>> vistaAnticipo({List<int>? envios}) =>
      llamadaFake(latencia, () => _backend.vistaDepositoAnticipado(_usuario(), envios: envios));

  @override
  Future<Map<String, dynamic>> pedirAnticipo(Map<String, dynamic> body) =>
      llamadaFake(latencia, () => _backend.pedirDepositoAnticipado(_usuario(), body));

  @override
  Future<Map<String, dynamic>> cancelarSolicitud(int id) =>
      llamadaFake(latencia, () => _backend.cancelarSolicitudAnticipo(_usuario(), id));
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
  Future<VistaAnticipo> vistaAnticipo({List<int>? envios}) async {
    final json = await _conNoElegibles(() => _ds.vistaAnticipo(envios: envios));
    return parsear(() => vistaAnticipoDesdeJson(json));
  }

  @override
  Future<PedidoAnticipo> pedirAnticipo({required int netoConfirmado, List<int>? envios}) async {
    final json = await _conNoElegibles(
        () => _ds.pedirAnticipo({if (envios != null) 'envios': envios, 'netoConfirmado': netoConfirmado}));
    // Contrato v2: {solicitud}; backend anterior: {liquidacion, corridaId}.
    return parsear(() => json['solicitud'] != null
        ? PedidoAnticipo(solicitud: solicitudAnticipoDesdeJson(json['solicitud'] as Map<String, dynamic>))
        : PedidoAnticipo(liquidacion: liquidacionDesdeJson(json['liquidacion'] as Map<String, dynamic>)));
  }

  @override
  Future<SolicitudAnticipo> cancelarSolicitud(int id) async {
    final json = await _ds.cancelarSolicitud(id);
    return parsear(() => solicitudAnticipoDesdeJson(json['solicitud'] as Map<String, dynamic>));
  }

  // Un 409 ENVIO_NO_ELEGIBLE sube con detalle tipado (List<EnvioNoElegible>,
  // ver enviosNoElegiblesDe) en vez del JSON crudo.
  Future<T> _conNoElegibles<T>(Future<T> Function() llamada) async {
    try {
      return await llamada();
    } on Failure catch (f) {
      if (f.code != codigoEnvioNoElegible) rethrow;
      throw ValidationFailure(f.message, code: f.code, detalle: enviosNoElegiblesDesdeJson(f.detalle));
    }
  }
}

// error.detalle de ENVIO_NO_ELEGIBLE: {"envios": [{"envioId", "motivo"}]}.
// Si no trae esa forma, lista vacía (la app igual recarga la vista previa).
List<EnvioNoElegible> enviosNoElegiblesDesdeJson(Object? detalle) {
  final envios = detalle is Map ? detalle['envios'] : null;
  if (envios is! List) return const [];
  return [
    for (final e in envios)
      if (e is Map && e['envioId'] is int) EnvioNoElegible(e['envioId'] as int, MotivoNoElegible.desdeCodigo(e['motivo'] as String?)),
  ];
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
    // Sin elegibles (backend anterior): flujo antiguo, se adelanta todo.
    elegibles: (j['elegibles'] as List?)
        ?.cast<Map<String, dynamic>>()
        .map(envioElegibleDesdeJson)
        .toList(growable: false),
    seleccion: (j['seleccion'] as List?)?.cast<int>().toList(growable: false),
    // Contrato v2 (aprobación del admin); sin ellos, backend anterior.
    solicitudPendiente: switch (j['solicitudPendiente']) {
      final Map<String, dynamic> s => solicitudAnticipoDesdeJson(s),
      _ => null,
    },
    solicitudes: [
      for (final s in (j['solicitudes'] as List? ?? const []).cast<Map<String, dynamic>>())
        solicitudAnticipoDesdeJson(s),
    ],
  );
}

SolicitudAnticipo solicitudAnticipoDesdeJson(Map<String, dynamic> j) {
  final envios = [
    for (final e in (j['envios'] as List? ?? const []).cast<Map<String, dynamic>>()) envioElegibleDesdeJson(e),
  ];
  return SolicitudAnticipo(
    id: j['id'] as int,
    estado: EstadoSolicitudAnticipo.desdeCodigo(j['estado'] as String?),
    cantidadEnvios: j['cantidadEnvios'] as int? ?? envios.length,
    montoBruto: j['montoBruto'] as int,
    comision: j['comision'] as int,
    comisionAnticipo: j['comisionAnticipo'] as int,
    montoNeto: j['montoNeto'] as int,
    tramo: j['tramo'] as String?,
    envios: envios,
    solicitadaEn: _fecha(j['solicitadaEn']),
    resueltaEn: _fecha(j['resueltaEn']),
    motivoRechazo: j['motivoRechazo'] as String?,
    liquidacionId: j['liquidacionId'] as int?,
  );
}

EnvioElegibleAnticipo envioElegibleDesdeJson(Map<String, dynamic> j) => EnvioElegibleAnticipo(
      envioId: j['envioId'] as int,
      ordenId: j['ordenId'] as int,
      ordenCodigo: j['ordenCodigo'] as String,
      cliente: j['cliente'] as String? ?? '',
      entregadoEn: _fecha(j['entregadoEn']),
      montoBruto: j['montoBruto'] as int,
      comision: j['comision'] as int,
      montoNeto: j['montoNeto'] as int,
    );
