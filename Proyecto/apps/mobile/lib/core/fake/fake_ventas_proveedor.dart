import 'fake_backend.dart';
import 'seed.dart';

// Órdenes de venta del distribuidor sobre FakeBackend (contrato "órdenes del
// proveedor" del 2026-12-12): GET /proveedor/ventas/resumen (badge y aviso
// de orden nueva), GET /proveedor/ventas/:envioId (detalle) y POST
// /proveedor/ventas/:envioId/anular (anular productos con motivo), con las
// mismas reglas y errores que la API.

const _motivos = {
  'sin_stock': 'Sin stock',
  'producto_danado': 'Producto dañado',
  'error_precio': 'Error de precio',
  'otro': 'Otro',
};

// 12490 -> "12.490"
String _miles(int n) => n.toString().replaceAllMapped(RegExp(r'(\d)(?=(\d{3})+$)'), (m) => '${m[1]}.');

extension VentasProveedorFake on FakeBackend {
  int _proveedorVentas(int usuarioId) {
    final u = usuario(usuarioId);
    final org = seedOrganizacion(u.organizacionId);
    if (org.tipo != 'proveedor' || u.rol != 'proveedor') {
      FakeBackend.error(403, 'SOLO_PROVEEDORES', 'Solo un proveedor puede ver sus ventas');
    }
    if (org.estado == 'en_revision') FakeBackend.error(403, 'PROVEEDOR_EN_REVISION', 'Tu empresa está en revisión');
    return org.id;
  }

  ({FakeOrden orden, FakeEnvio envio}) _miEnvio(int proveedorId, int envioId) {
    for (final o in ordenes) {
      for (final e in o.envios) {
        if (e.id == envioId && e.proveedorId == proveedorId) return (orden: o, envio: e);
      }
    }
    FakeBackend.error(404, 'ENVIO_NO_ENCONTRADO', 'Envio no encontrado');
  }

  // GET /proveedor/ventas/resumen
  Map<String, dynamic> resumenVentas(int usuarioId) {
    final proveedorId = _proveedorVentas(usuarioId);
    final pagadas = [
      for (final o in ordenes)
        if (o.estado != 'pendiente_pago' && o.estado != 'reembolsada')
          for (final e in o.envios)
            if (e.proveedorId == proveedorId) (orden: o, envio: e),
    ]..sort((a, b) => a.envio.id.compareTo(b.envio.id));
    int contar(String estado) => pagadas.where((p) => p.envio.estado == estado).length;
    final ultima = pagadas.lastOrNull;
    return {
      'porDespachar': contar('por_despachar'),
      'enPreparacion': contar('en_preparacion'),
      'pendientes': contar('por_despachar') + contar('en_preparacion'),
      'ultima': ultima == null
          ? null
          : {
              'envioId': ultima.envio.id,
              'ordenId': ultima.orden.id,
              'folio': ultima.orden.codigo,
              'cliente': seedOrganizacion(ultima.orden.organizacionId).nombre,
              'fecha': FakeBackend.iso(ultima.orden.pagadoEn ?? ultima.orden.creadaEn),
            },
    };
  }

  // GET /proveedor/ventas/:envioId (los campos que usa la app).
  Map<String, dynamic> detalleVenta(int usuarioId, int envioId) {
    final proveedorId = _proveedorVentas(usuarioId);
    final (:orden, :envio) = _miEnvio(proveedorId, envioId);
    final anulado = envio.lineas.where((l) => l.anulada != null).fold(0, (s, l) => s + l.totalLinea);
    final cliente = seedUsuarios.firstWhere((u) => u.id == orden.usuarioId);
    final org = seedOrganizacion(orden.organizacionId);
    final calificacion = calificaciones.where((c) => c.ordenEnvioId == envio.id).firstOrNull;
    final liquidacion = envio.liquidacionId == null
        ? null
        : liquidaciones.where((l) => l.id == envio.liquidacionId).firstOrNull;
    return {
      'envioId': envio.id,
      'ordenId': orden.id,
      'folio': orden.codigo,
      'estado': envio.estado,
      'ordenEstado': orden.estado,
      'estadoPago': orden.estadoPago,
      'modalidad': envio.modalidad,
      'puedeAnular': orden.estado != 'pendiente_pago' &&
          orden.estado != 'reembolsada' &&
          (envio.estado == 'por_despachar' || envio.estado == 'en_preparacion'),
      'cliente': {
        'organizacionId': org.id,
        'nombre': org.nombre,
        'razonSocial': org.razonSocial,
        'email': cliente.email,
        'telefono': null,
        'contacto': {'nombre': cliente.nombre, 'email': cliente.email, 'telefono': null},
      },
      'lineas': [
        for (final l in envio.lineas)
          {
            ...l.toJson(),
            'anulada': switch (l.anulada) {
              null => null,
              final a => {
                  'en': FakeBackend.iso(a.en),
                  'motivo': a.motivo,
                  'motivoTexto': _motivos[a.motivo],
                  'detalle': a.detalle,
                },
            },
          },
      ],
      'montos': {
        'productos': envio.subtotal,
        'anulado': anulado,
        'despacho': envio.costoDespacho,
        'despachoDevuelto': envio.estado == 'cancelado' ? envio.costoDespacho : 0,
        'comisionPct': envio.comisionPct.toStringAsFixed(2),
        'comision': envio.comisionMonto,
        'recibes': envio.neto,
        'liquidacion': liquidacion == null ? null : {'id': liquidacion.id, 'estado': liquidacion.estado},
      },
      'historial': [
        {'fecha': FakeBackend.iso(orden.creadaEn), 'tipo': 'creada', 'texto': 'Orden creada', 'usuario': null},
        if (orden.pagadoEn != null)
          {
            'fecha': FakeBackend.iso(orden.pagadoEn!),
            'tipo': 'pagada',
            'texto': 'Pago aprobado: te llegó la orden',
            'usuario': null,
          },
        ...?historialEnvio[envio.id],
        if (calificacion != null)
          {
            'fecha': FakeBackend.iso(calificacion.creadaEn),
            'tipo': 'calificacion',
            'texto': 'El comprador calificó el envío con ${calificacion.puntaje} de 5',
            'usuario': null,
          },
      ],
      'calificacion': calificacion == null
          ? null
          : {
              'puntaje': calificacion.puntaje,
              'comentario': calificacion.comentario,
              'creadaEn': FakeBackend.iso(calificacion.creadaEn),
            },
    };
  }

  // POST /proveedor/ventas/:envioId/anular
  Map<String, dynamic> anularLineas(int usuarioId, int envioId, Map<String, dynamic> body) {
    final proveedorId = _proveedorVentas(usuarioId);
    final ids = (body['lineas'] as List?)?.whereType<int>().toList() ?? const <int>[];
    final motivo = body['motivo'] as String?;
    final detalle = (body['detalle'] as String?)?.trim();
    final errores = [
      if (ids.isEmpty) 'lineas: Elige al menos un producto',
      if (!_motivos.containsKey(motivo)) 'motivo: Motivo desconocido',
      if (motivo == 'otro' && (detalle == null || detalle.isEmpty)) 'detalle: Cuenta el motivo',
      if (detalle != null && detalle.length > 200) 'detalle: Máximo 200 caracteres',
    ];
    if (errores.isNotEmpty) FakeBackend.error(400, 'VALIDACION', errores.join('; '));
    final (:orden, :envio) = _miEnvio(proveedorId, envioId);
    final ajenas = ids.where((id) => !envio.lineas.any((l) => l.id == id)).toList();
    if (ajenas.isNotEmpty) {
      FakeBackend.error(400, 'LINEA_INVALIDA', 'Hay productos que no son de este envío', {'lineas': ajenas});
    }
    if (orden.estado == 'pendiente_pago') FakeBackend.error(409, 'ORDEN_NO_PAGADA', 'La orden aun no esta pagada');
    if (orden.estado == 'reembolsada') FakeBackend.error(409, 'ORDEN_REEMBOLSADA', 'La orden fue reembolsada');
    if (envio.estado != 'por_despachar' && envio.estado != 'en_preparacion') {
      FakeBackend.error(409, 'ENVIO_NO_ANULABLE', 'El envío ya salió: no se pueden anular productos');
    }
    final yaAnuladas = ids.where((id) => envio.lineas.firstWhere((l) => l.id == id).anulada != null).toList();
    if (yaAnuladas.isNotEmpty) {
      FakeBackend.error(409, 'LINEA_YA_ANULADA', 'Algún producto ya estaba anulado', {'lineas': yaAnuladas});
    }

    final u = usuario(usuarioId);
    final en = ahora().toUtc();
    var monto = 0;
    for (final l in envio.lineas.where((l) => ids.contains(l.id))) {
      l.anulada = (motivo: motivo!, detalle: (detalle?.isEmpty ?? true) ? null : detalle, en: en, usuario: u.nombre);
      monto += l.totalLinea;
    }
    final todas = envio.lineas.every((l) => l.anulada != null);
    final despachoDevuelto = todas ? envio.costoDespacho : 0;
    if (todas) {
      envio
        ..estado = 'cancelado'
        ..actualizadoEn = en;
      orden.estado = FakeBackend.estadoOrdenDesdeEnvios(orden.envios.map((e) => e.estado).toList()) ?? 'reembolsada';
    }
    final total = monto + despachoDevuelto;
    final productos = ids.length == 1 ? '1 producto' : '${ids.length} productos';
    (historialEnvio[envio.id] ??= []).addAll([
      {
        'fecha': FakeBackend.iso(en),
        'tipo': 'anulacion',
        'texto': 'Anulaste $productos (${_motivos[motivo]}) · se devuelven \$${_miles(total)}',
        'usuario': u.nombre,
      },
      {
        'fecha': FakeBackend.iso(en),
        'tipo': 'correo',
        'texto': 'Avisamos al comprador por correo (productos anulados)',
        'usuario': u.nombre,
      },
    ]);
    return {
      'envioId': envio.id,
      'ordenId': orden.id,
      'folio': orden.codigo,
      'estado': envio.estado,
      'ordenEstado': orden.estado,
      'lineasAnuladas': ids,
      'monto': total,
      'despachoDevuelto': despachoDevuelto,
      'subtotal': envio.subtotal,
      'comision': envio.comisionMonto,
      'reembolso': {
        'resultado': total == 0 ? 'omitido' : 'ok',
        'notaCredito': total == 0 ? null : {'id': 900 + envio.id, 'folio': 1, 'total': total},
        'devolucionPasarela': 'ok',
      },
      'correo': 'ok',
    };
  }
}
