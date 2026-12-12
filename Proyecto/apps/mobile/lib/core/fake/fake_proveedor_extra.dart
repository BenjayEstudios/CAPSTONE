import 'fake_backend.dart';
import 'fake_panel_proveedor.dart';
import 'seed.dart';
import 'seed_operacion.dart';

// Documentos de la empresa y liquidaciones del distribuidor sobre
// FakeBackend (contrato "documentos y liquidaciones" del 2026-12-12):
// GET /proveedor/documentos, GET /liquidaciones/mias y GET/POST
// /liquidaciones/anticipada, con las mismas reglas y errores que la API.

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

  List<FakeEnvio> _sinLiquidar(int proveedorId) => [
        for (final o in ordenes)
          for (final e in o.envios)
            if (e.proveedorId == proveedorId && e.estado == 'entregado' && e.liquidacionId == null) e,
      ];

  // GET /liquidaciones/anticipada
  Map<String, dynamic> vistaDepositoAnticipado(int usuarioId) {
    final proveedorId = _proveedor(usuarioId);
    final envios = _sinLiquidar(proveedorId);
    final bruto = envios.fold(0, (s, e) => s + e.subtotal + e.costoDespacho);
    final comision = envios.fold(0, (s, e) => s + e.comisionMonto);
    final neto = bruto - comision;
    final fechas = envios.map((e) => e.actualizadoEn).toList()..sort();
    final comisionAnt = comisionAnticipoFake(neto);
    final abierta = liquidaciones
        .where((l) => l.proveedorId == proveedorId && l.tipo == 'anticipada' && l.estado == 'pendiente')
        .firstOrNull;
    final (motivo, mensaje) = abierta != null
        ? ('ANTICIPO_ABIERTO', 'Ya tienes un depósito anticipado en curso. Puedes pedir otro cuando se pague.')
        : envios.isEmpty
            ? ('SIN_PENDIENTES', 'No tienes entregas sin liquidar: no hay nada que adelantar.')
            : neto <= comisionAnt
                ? ('MONTO_INSUFICIENTE', 'Lo acumulado no alcanza a cubrir la comisión del depósito anticipado.')
                : (null, null);
    return {
      'disponible': motivo == null,
      'motivo': motivo,
      'mensaje': mensaje,
      'acumulado': {
        'envios': envios.length,
        'montoBruto': bruto,
        'comision': comision,
        'montoNeto': neto,
        'desde': fechas.isEmpty ? null : FakeBackend.fecha(fechas.first),
        'hasta': fechas.isEmpty ? null : FakeBackend.fecha(ahora()),
      },
      'comisionAnticipo': comisionAnt,
      'netoARecibir': neto - comisionAnt < 0 ? 0 : neto - comisionAnt,
      'tramo': neto <= 0 ? null : tramoFake(neto),
      'tramos': tramosFake,
      'solicitudAbierta': abierta == null ? null : _liquidacionJson(abierta),
    };
  }

  // POST /liquidaciones/anticipada
  Map<String, dynamic> pedirDepositoAnticipado(int usuarioId, Map<String, dynamic> body) {
    final proveedorId = _proveedor(usuarioId);
    final confirmado = body['netoConfirmado'];
    if (confirmado is! int) FakeBackend.error(400, 'VALIDACION', 'netoConfirmado: Requerido');
    final vista = vistaDepositoAnticipado(usuarioId);
    if (vista['disponible'] != true) FakeBackend.error(409, vista['motivo'] as String, vista['mensaje'] as String);
    if (vista['netoARecibir'] != confirmado) {
      FakeBackend.error(409, 'ACUMULADO_CAMBIO', 'Lo acumulado cambió desde que lo viste. Revisa el monto y confirma de nuevo.');
    }
    final envios = _sinLiquidar(proveedorId);
    final id = liquidaciones.isEmpty ? 1 : liquidaciones.map((l) => l.id).reduce((a, b) => a > b ? a : b) + 1;
    final fechas = envios.map((e) => e.actualizadoEn).toList()..sort();
    final l = FakeLiquidacion(id, proveedorId, fechas.first, confirmado, 'pendiente',
        tipo: 'anticipada', comisionAnticipo: vista['comisionAnticipo'] as int, periodoHasta: ahora());
    for (final e in envios) {
      e.liquidacionId = id;
    }
    liquidaciones.add(l);
    depositosAnticipados.add({'liquidacionId': id, 'pedidoEn': FakeBackend.iso(ahora())});
    return {'liquidacion': _liquidacionJson(l), 'corridaId': null};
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
