import 'fake_backend.dart';
import 'fake_panel_proveedor.dart';
import 'seed.dart';
import 'seed_operacion.dart';

// Documentos de la empresa y liquidaciones del distribuidor sobre
// FakeBackend (contrato "documentos y liquidaciones" del 2026-12-12):
// GET /proveedor/documentos, GET /liquidaciones/mias y GET/POST
// /liquidaciones/anticipada (con la selección de entregas, ?envios= y
// body.envios, y la solicitud que aprueba el admin, contrato v2), con las
// mismas reglas y errores que la API.

typedef DocumentoFake = ({String tipo, String revision, String? venceEn, String? motivo});

const _nombresDocumento = {
  'inicio_actividades': 'Inicio de actividades',
  'resolucion_sanitaria': 'Resolución sanitaria',
  'vigencia': 'Certificado de vigencia',
};

const _descripcionDocumento = {
  'inicio_actividades': 'Comprobante del SII de que la empresa declaró el inicio de sus actividades.',
  'resolucion_sanitaria': 'Autorización de la SEREMI de Salud para almacenar y distribuir alimentos.',
  'vigencia': 'Certificado de vigencia de la sociedad, de menos de 60 días.',
};

const _dondeObtener = {
  'inicio_actividades': 'En sii.cl, con el RUT y la clave tributaria de la empresa.',
  'resolucion_sanitaria': 'En la SEREMI de Salud de tu región (seremienlinea.minsal.cl).',
  'vigencia': 'En el Registro de Empresas y Sociedades o en el Conservador de Bienes Raíces.',
};

// Estado de revisión de los documentos de cada distribuidor del seed. Las
// Palmas (en revisión) tiene uno rechazado, uno pendiente y uno sin subir,
// para mostrar los tres estados en la demo.
List<DocumentoFake> documentosFakeDe(int proveedorId) => switch (proveedorId) {
      3 => [
          (tipo: 'inicio_actividades', revision: 'aprobado', venceEn: null, motivo: null),
          (tipo: 'resolucion_sanitaria', revision: 'aprobado', venceEn: seedVencimientoSanitaria[3], motivo: null),
          (tipo: 'vigencia', revision: 'pendiente', venceEn: '2027-04-30', motivo: null),
        ],
      5 => [
          (
            tipo: 'inicio_actividades',
            revision: 'rechazado',
            venceEn: null,
            motivo: 'El documento está ilegible: sube el PDF que entrega el SII.'
          ),
          (tipo: 'resolucion_sanitaria', revision: 'pendiente', venceEn: seedVencimientoSanitaria[5], motivo: null),
          (tipo: 'vigencia', revision: 'sin_subir', venceEn: null, motivo: null),
        ],
      _ => [
          (tipo: 'inicio_actividades', revision: 'aprobado', venceEn: null, motivo: null),
          (tipo: 'resolucion_sanitaria', revision: 'aprobado', venceEn: seedVencimientoSanitaria[proveedorId], motivo: null),
          (tipo: 'vigencia', revision: 'aprobado', venceEn: '2027-05-31', motivo: null),
        ],
    };

extension ProveedorExtraFake on FakeBackend {
  // Proveedor de la sesión. Los documentos los ve también la empresa en
  // revisión (KAN-259); el resto le responde 403 PROVEEDOR_EN_REVISION.
  int _proveedor(int usuarioId, {bool permitirEnRevision = false}) {
    final u = usuario(usuarioId);
    final org = seedOrganizacion(u.organizacionId);
    if (org.tipo != 'proveedor' || u.rol != 'proveedor') FakeBackend.error(403, 'FORBIDDEN', 'No tienes permiso para esto');
    if (!permitirEnRevision && org.estado == 'en_revision') {
      FakeBackend.error(403, 'PROVEEDOR_EN_REVISION', 'Tu empresa está en revisión');
    }
    return org.id;
  }

  DateTime get _hoy => DateTime.parse('${FakeBackend.fecha(ahora())}T00:00:00Z');

  ({String estado, int? dias}) _vigencia(String? venceEn) {
    if (venceEn == null) return (estado: 'al_dia', dias: null);
    final dias = DateTime.parse('${venceEn}T00:00:00Z').difference(_hoy).inDays;
    return (estado: dias < 0 ? 'vencido' : (dias <= diasAvisoVencimiento ? 'por_vencer' : 'al_dia'), dias: dias);
  }

  // GET /proveedor/documentos
  Map<String, dynamic> misDocumentos(int usuarioId) {
    final proveedorId = _proveedor(usuarioId, permitirEnRevision: true);
    final items = [
      for (final (i, d) in documentosFakeDe(proveedorId).indexed)
        () {
          final subido = d.revision != 'sin_subir';
          final v = _vigencia(d.venceEn);
          return {
            'tipo': d.tipo,
            'nombre': _nombresDocumento[d.tipo],
            'descripcion': _descripcionDocumento[d.tipo],
            'dondeObtener': _dondeObtener[d.tipo],
            'requiereVencimiento': d.tipo != 'inicio_actividades',
            'estado': subido ? v.estado : 'falta',
            'revision': d.revision,
            'actual': !subido
                ? null
                : {
                    'id': proveedorId * 10 + i,
                    'url': 'fake://documentos/$proveedorId/${d.tipo}.pdf',
                    'venceEn': d.venceEn,
                    'vigencia': v.estado,
                    'diasParaVencer': v.dias,
                    'revisionEstado': d.revision,
                    'motivoRechazo': d.motivo,
                    'revisadoEn': d.revision == 'pendiente' ? null : '2026-11-10T15:00:00.000Z',
                  },
            'anteriores': 0,
          };
        }(),
    ];
    int contar(String r) => items.where((i) => i['revision'] == r).length;
    return {
      'items': items,
      'resumen': {
        'aprobados': contar('aprobado'),
        'pendientes': contar('pendiente'),
        'rechazados': contar('rechazado'),
        'sinSubir': contar('sin_subir'),
        'completo': contar('aprobado') == items.length,
      },
    };
  }

  // ------------------------------------------------------- liquidaciones

  Map<String, dynamic> _liquidacionJson(FakeLiquidacion l) {
    final envios = [
      for (final o in ordenes)
        for (final e in o.envios)
          if (e.liquidacionId == l.id) e,
    ];
    final bruto = envios.fold(0, (s, e) => s + e.subtotal + e.costoDespacho);
    final comision = envios.fold(0, (s, e) => s + e.comisionMonto);
    final hasta = l.periodoHasta ?? l.periodoDesde.add(const Duration(days: 6));
    return {
      'id': l.id,
      'proveedorId': l.proveedorId,
      'periodoDesde': FakeBackend.fecha(l.periodoDesde),
      'periodoHasta': FakeBackend.fecha(hasta),
      'montoBruto': bruto,
      'comision': comision,
      'comisionAnticipo': l.comisionAnticipo,
      'montoNeto': l.montoNeto,
      'estado': l.estado,
      'pagadaEn': l.estado == 'pagada' ? FakeBackend.iso(hasta.add(const Duration(days: 2))) : null,
      'tipo': l.tipo,
      'corridaId': null,
    };
  }

  // GET /liquidaciones/mias
  Map<String, dynamic> misLiquidaciones(int usuarioId) {
    final proveedorId = _proveedor(usuarioId);
    final items = [
      for (final l in liquidaciones.reversed)
        if (l.proveedorId == proveedorId) _liquidacionJson(l),
    ];
    return {'items': items, 'pagina': 1, 'tamano': 50, 'total': items.length, 'totalPaginas': 1};
  }

  // Envíos reservados por una solicitud pendiente (contrato v2): no son
  // elegibles para otra solicitud ni para la nómina del martes.
  Set<int> get _reservados => {
        for (final s in solicitudesAnticipo)
          if (s.estado == 'pendiente') ...s.envioIds,
      };

  // Entregas elegibles: entregadas, sin liquidar y sin reservar, por fecha
  // de entrega.
  List<FakeEnvio> _sinLiquidar(int proveedorId) {
    final reservados = _reservados;
    return [
      for (final o in ordenes)
        for (final e in o.envios)
          if (e.proveedorId == proveedorId &&
              e.estado == 'entregado' &&
              e.liquidacionId == null &&
              !reservados.contains(e.id))
            e,
    ]..sort((a, b) => a.actualizadoEn.compareTo(b.actualizadoEn));
  }

  // Ids pedidos (?envios= o body.envios): 1 a 500 enteros > 0; los
  // duplicados se ignoran. null = todas las elegibles.
  List<int>? _idsPedidos(Object? envios) {
    if (envios == null) return null;
    if (envios is! List || envios.isEmpty || envios.length > 500 || envios.any((e) => e is! int || e <= 0)) {
      FakeBackend.error(400, 'VALIDACION', 'envios: entre 1 y 500 ids de entregas');
    }
    return envios.cast<int>().toSet().toList();
  }

  // 409 ENVIO_NO_ELEGIBLE si algún id pedido no es una entrega elegible del
  // proveedor (la de otro proveedor responde NO_ENCONTRADO, como la API).
  void _validarElegibles(int proveedorId, List<int> ids) {
    final envios = {for (final o in ordenes) for (final e in o.envios) e.id: e};
    final reservados = _reservados;
    String? motivo(int id) => switch (envios[id]) {
          final e? when e.proveedorId != proveedorId => 'NO_ENCONTRADO',
          null => 'NO_ENCONTRADO',
          final e when e.estado != 'entregado' => 'NO_ENTREGADO',
          final e when e.liquidacionId != null => 'YA_LIQUIDADO',
          final e when reservados.contains(e.id) => 'RESERVADO',
          _ => null,
        };
    final rechazados = [
      for (final id in ids)
        if (motivo(id) case final m?) {'envioId': id, 'motivo': m},
    ];
    if (rechazados.isEmpty) return;
    FakeBackend.error(
        409,
        'ENVIO_NO_ELEGIBLE',
        'Algunas entregas ya no se pueden adelantar: ${rechazados.map((r) => '#${r['envioId']}').join(', ')}. '
            'Actualiza la lista.',
        {'envios': rechazados});
  }

  Map<String, dynamic> _elegibleJson(FakeEnvio e) {
    final orden = ordenes.firstWhere((o) => o.id == e.ordenId);
    final bruto = e.subtotal + e.costoDespacho;
    return {
      'envioId': e.id,
      'ordenId': orden.id,
      'ordenCodigo': orden.codigo,
      'cliente': seedOrganizacion(orden.organizacionId).nombre,
      'entregadoEn': FakeBackend.iso(e.actualizadoEn),
      'montoBruto': bruto,
      'comision': e.comisionMonto,
      'montoNeto': bruto - e.comisionMonto,
    };
  }

  Map<String, dynamic> _solicitudJson(FakeSolicitudAnticipo s) => {
        'id': s.id,
        'proveedorId': s.proveedorId,
        'proveedorNombre': seedOrganizacion(s.proveedorId).nombre,
        'estado': s.estado,
        'cantidadEnvios': s.envios.length,
        'montoBruto': s.montoBruto,
        'comision': s.comision,
        'comisionAnticipo': s.comisionAnticipo,
        'montoNeto': s.montoNeto,
        'tramo': s.tramo,
        'envios': s.envios,
        'solicitadaEn': FakeBackend.iso(s.solicitadaEn),
        'solicitadaPor': s.solicitadaPor,
        'resueltaEn': s.resueltaEn == null ? null : FakeBackend.iso(s.resueltaEn!),
        'resueltaPor': s.resueltaPor,
        'motivoRechazo': s.motivoRechazo,
        'liquidacionId': s.liquidacionId,
      };

  // GET /liquidaciones/anticipada[?envios=1,2,3]. Los totales, la comisión y
  // el tramo son de la selección (sin envios, de todas las elegibles);
  // elegibles trae siempre todas (menos las reservadas). Contrato v2: suma
  // solicitudPendiente y las últimas 5 solicitudes.
  Map<String, dynamic> vistaDepositoAnticipado(int usuarioId, {List<int>? envios}) {
    final proveedorId = _proveedor(usuarioId);
    final ids = _idsPedidos(envios);
    if (ids != null) _validarElegibles(proveedorId, ids);
    final elegibles = _sinLiquidar(proveedorId);
    final elegidos = ids == null ? elegibles : elegibles.where((e) => ids.contains(e.id)).toList();
    final bruto = elegidos.fold(0, (s, e) => s + e.subtotal + e.costoDespacho);
    final comision = elegidos.fold(0, (s, e) => s + e.comisionMonto);
    final neto = bruto - comision;
    final comisionAnt = comisionAnticipoFake(neto);
    final abierta = liquidaciones
        .where((l) => l.proveedorId == proveedorId && l.tipo == 'anticipada' && l.estado == 'pendiente')
        .firstOrNull;
    final propias = solicitudesAnticipo.where((s) => s.proveedorId == proveedorId).toList().reversed.toList();
    final pendiente = propias.where((s) => s.estado == 'pendiente').firstOrNull;
    final (motivo, mensaje) = pendiente != null
        ? ('SOLICITUD_PENDIENTE', 'Tienes una solicitud de depósito anticipado esperando la aprobación de Cotizapp.')
        : abierta != null
            ? ('ANTICIPO_ABIERTO', 'Ya tienes un depósito anticipado en curso. Puedes pedir otro cuando se pague.')
            : elegidos.isEmpty
                ? ('SIN_PENDIENTES', 'No tienes entregas sin liquidar: no hay nada que adelantar.')
                : neto <= comisionAnt
                    ? ('MONTO_INSUFICIENTE', 'Lo elegido no alcanza a cubrir la comisión del depósito anticipado.')
                    : (null, null);
    return {
      'disponible': motivo == null,
      'motivo': motivo,
      'mensaje': mensaje,
      'acumulado': {
        'envios': elegidos.length,
        'montoBruto': bruto,
        'comision': comision,
        'montoNeto': neto,
        'desde': elegidos.isEmpty ? null : FakeBackend.fecha(elegidos.first.actualizadoEn),
        'hasta': elegidos.isEmpty ? null : FakeBackend.fecha(ahora()),
      },
      'comisionAnticipo': comisionAnt,
      'netoARecibir': neto - comisionAnt < 0 ? 0 : neto - comisionAnt,
      'tramo': neto <= 0 ? null : tramoFake(neto),
      'tramos': tramosFake,
      'solicitudAbierta': abierta == null ? null : _liquidacionJson(abierta),
      'elegibles': [for (final e in elegibles) _elegibleJson(e)],
      'seleccion': [for (final e in elegidos) e.id],
      'solicitudPendiente': pendiente == null ? null : _solicitudJson(pendiente),
      'solicitudes': [for (final s in propias.take(5)) _solicitudJson(s)],
    };
  }

  // POST /liquidaciones/anticipada {envios?, netoConfirmado}. Contrato v2:
  // no liquida, crea una solicitud pendiente y reserva sus envíos. Sin
  // envios toma todas las elegibles.
  Map<String, dynamic> pedirDepositoAnticipado(int usuarioId, Map<String, dynamic> body) {
    final proveedorId = _proveedor(usuarioId);
    final confirmado = body['netoConfirmado'];
    if (confirmado is! int) FakeBackend.error(400, 'VALIDACION', 'netoConfirmado: Requerido');
    final ids = _idsPedidos(body['envios']);
    final vista = vistaDepositoAnticipado(usuarioId, envios: ids);
    if (vista['disponible'] != true) FakeBackend.error(409, vista['motivo'] as String, vista['mensaje'] as String);
    if (vista['netoARecibir'] != confirmado) {
      FakeBackend.error(409, 'ACUMULADO_CAMBIO', 'Lo elegido cambió desde que lo viste. Revisa el monto y confirma de nuevo.');
    }
    final seleccion = (vista['seleccion'] as List).cast<int>();
    final acumulado = vista['acumulado'] as Map<String, dynamic>;
    final s = FakeSolicitudAnticipo(
      id: solicitudesAnticipo.length + 1,
      proveedorId: proveedorId,
      envios: [
        for (final e in (vista['elegibles'] as List).cast<Map<String, dynamic>>())
          if (seleccion.contains(e['envioId'])) e,
      ],
      montoBruto: acumulado['montoBruto'] as int,
      comision: acumulado['comision'] as int,
      comisionAnticipo: vista['comisionAnticipo'] as int,
      montoNeto: confirmado,
      tramo: vista['tramo'] as String?,
      solicitadaEn: ahora(),
      solicitadaPor: usuarioId,
    );
    solicitudesAnticipo.add(s);
    return {'solicitud': _solicitudJson(s)};
  }

  // POST /liquidaciones/anticipada/solicitudes/:id/cancelar. Libera los
  // envíos.
  Map<String, dynamic> cancelarSolicitudAnticipo(int usuarioId, int id) {
    final proveedorId = _proveedor(usuarioId);
    final s = _solicitud(id, proveedorId: proveedorId);
    s
      ..estado = 'cancelada'
      ..resueltaEn = ahora()
      ..resueltaPor = usuarioId;
    return {'solicitud': _solicitudJson(s)};
  }

  // Solicitud pendiente por id (404 si no existe o es de otro proveedor, 409
  // si ya se resolvió).
  FakeSolicitudAnticipo _solicitud(int id, {int? proveedorId}) {
    final s = solicitudesAnticipo.where((s) => s.id == id && (proveedorId == null || s.proveedorId == proveedorId)).firstOrNull;
    if (s == null) FakeBackend.error(404, 'SOLICITUD_NO_ENCONTRADA', 'No encontramos esa solicitud');
    if (s.estado != 'pendiente') {
      FakeBackend.error(409, 'SOLICITUD_NO_PENDIENTE', 'Esta solicitud ya no está pendiente: quedó ${s.estado}.');
    }
    return s;
  }

  // ------------------------------------------- admin simulado (solo fake)
  // Lo que hace el admin en el admin-site (POST /liquidaciones/solicitudes/
  // :id/aprobar y /rechazar), para la demo sin backend: la app lo ofrece en
  // la tarjeta de la solicitud solo con fakes.

  // Aprueba: liquida los envíos reservados con la comisión de anticipo
  // (tipo anticipada, pendiente de pago).
  Map<String, dynamic> aprobarSolicitudAnticipo(int id, {int adminId = 1}) {
    final s = _solicitud(id);
    final envios = [
      for (final o in ordenes)
        for (final e in o.envios)
          if (s.envioIds.contains(e.id)) e,
    ]..sort((a, b) => a.actualizadoEn.compareTo(b.actualizadoEn));
    final liquidacionId =
        liquidaciones.isEmpty ? 1 : liquidaciones.map((l) => l.id).reduce((a, b) => a > b ? a : b) + 1;
    final l = FakeLiquidacion(liquidacionId, s.proveedorId, envios.first.actualizadoEn, s.montoNeto, 'pendiente',
        tipo: 'anticipada', comisionAnticipo: s.comisionAnticipo, periodoHasta: ahora());
    for (final e in envios) {
      e.liquidacionId = liquidacionId;
    }
    liquidaciones.add(l);
    s
      ..estado = 'aprobada'
      ..resueltaEn = ahora()
      ..resueltaPor = adminId
      ..liquidacionId = liquidacionId;
    return {'solicitud': _solicitudJson(s), 'liquidacion': _liquidacionJson(l), 'corridaId': null};
  }

  // Rechaza con motivo (5 a 300 caracteres) y libera los envíos.
  Map<String, dynamic> rechazarSolicitudAnticipo(int id, String motivo, {int adminId = 1}) {
    final texto = motivo.trim();
    if (texto.length < 5 || texto.length > 300) {
      FakeBackend.error(400, 'VALIDACION', 'motivo: entre 5 y 300 caracteres');
    }
    final s = _solicitud(id)
      ..estado = 'rechazada'
      ..resueltaEn = ahora()
      ..resueltaPor = adminId
      ..motivoRechazo = texto;
    return {'solicitud': _solicitudJson(s)};
  }
}

// Copias de comisionAnticipo y los tramos del contrato, para el fake (la app
// las tiene en features/liquidaciones/domain, que core no importa).
int comisionAnticipoFake(int neto) {
  if (neto <= 0) return 0;
  if (neto < 300000) return 3000;
  if (neto < 2000000) {
    final c = (neto * 0.015).round();
    return c > 10000 ? 10000 : c;
  }
  return (neto * 0.01).round();
}

const tramosFake = [
  r'Menos de $300.000: $3.000 fijo',
  r'$300.000 a $1.999.999: 1,5% con tope de $10.000',
  r'$2.000.000 o más: 1% sin tope',
];

String tramoFake(int neto) => neto < 300000 ? tramosFake[0] : (neto < 2000000 ? tramosFake[1] : tramosFake[2]);
