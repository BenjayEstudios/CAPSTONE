import '../../../core/fake/fake_backend.dart';
import '../../../core/fake/fake_providers.dart';
import '../../../core/fake/fake_ventas_proveedor.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/parseo.dart';
import '../domain/venta_proveedor.dart';

abstract interface class VentasProveedorDatasource {
  Future<Map<String, dynamic>> resumen();
  Future<Map<String, dynamic>> detalle(int envioId);
  Future<Map<String, dynamic>> anular(int envioId, Map<String, dynamic> body);
}

class VentasProveedorRemoteDatasource implements VentasProveedorDatasource {
  const VentasProveedorRemoteDatasource(this._api);

  final ApiClient _api;

  @override
  Future<Map<String, dynamic>> resumen() async =>
      Map<String, dynamic>.from(await _api.get('/proveedor/ventas/resumen') as Map);

  @override
  Future<Map<String, dynamic>> detalle(int envioId) async =>
      Map<String, dynamic>.from(await _api.get('/proveedor/ventas/$envioId') as Map);

  @override
  Future<Map<String, dynamic>> anular(int envioId, Map<String, dynamic> body) async =>
      Map<String, dynamic>.from(await _api.post('/proveedor/ventas/$envioId/anular', body: body) as Map);
}

class VentasProveedorFakeDatasource implements VentasProveedorDatasource {
  const VentasProveedorFakeDatasource(this._backend, this._usuario, {this.latencia = Duration.zero});

  final FakeBackend _backend;
  final int Function() _usuario;
  final Duration latencia;

  @override
  Future<Map<String, dynamic>> resumen() => llamadaFake(latencia, () => _backend.resumenVentas(_usuario()));

  @override
  Future<Map<String, dynamic>> detalle(int envioId) =>
      llamadaFake(latencia, () => _backend.detalleVenta(_usuario(), envioId));

  @override
  Future<Map<String, dynamic>> anular(int envioId, Map<String, dynamic> body) =>
      llamadaFake(latencia, () => _backend.anularLineas(_usuario(), envioId, body));
}

class VentasProveedorRepositoryImpl implements VentasProveedorRepository {
  const VentasProveedorRepositoryImpl(this._ds);

  final VentasProveedorDatasource _ds;

  @override
  Future<ResumenVentas> resumen() async {
    final j = await _ds.resumen();
    return parsear(() {
      final u = j['ultima'] as Map<String, dynamic>?;
      return ResumenVentas(
        porDespachar: j['porDespachar'] as int,
        enPreparacion: j['enPreparacion'] as int? ?? 0,
        ultima: u == null
            ? null
            : UltimaVenta(
                envioId: u['envioId'] as int,
                ordenId: u['ordenId'] as int,
                folio: u['folio'] as String,
                cliente: u['cliente'] as String,
              ),
      );
    });
  }

  @override
  Future<VentaDetalle> detalle(int envioId) async {
    final j = await _ds.detalle(envioId);
    return parsear(() => ventaDetalleDesdeJson(j));
  }

  @override
  Future<ResultadoAnulacion> anular(int envioId,
      {required List<int> lineas, required MotivoAnulacion motivo, String? detalle}) async {
    final j = await _ds.anular(envioId, {
      'lineas': lineas,
      'motivo': motivo.codigo,
      if (detalle != null && detalle.trim().isNotEmpty) 'detalle': detalle.trim(),
    });
    return parsear(() => ResultadoAnulacion(
          monto: j['monto'] as int,
          envioCancelado: j['estado'] == 'cancelado',
          reembolsoOk: (j['reembolso'] as Map?)?['resultado'] != 'error',
          correoOk: j['correo'] != 'error',
        ));
  }
}

VentaDetalle ventaDetalleDesdeJson(Map<String, dynamic> j) {
  final m = j['montos'] as Map<String, dynamic>;
  final cliente = j['cliente'] as Map<String, dynamic>?;
  final contacto = cliente?['contacto'] as Map<String, dynamic>?;
  final c = j['calificacion'] as Map<String, dynamic>?;
  return VentaDetalle(
    envioId: j['envioId'] as int,
    ordenId: j['ordenId'] as int,
    folio: j['folio'] as String,
    puedeAnular: j['puedeAnular'] as bool? ?? false,
    lineas: [
      for (final l in (j['lineas'] as List).cast<Map<String, dynamic>>())
        LineaVenta(
          id: l['id'] as int,
          nombreProducto: l['nombreProducto'] as String,
          formato: l['formato'] as String?,
          precioUnitario: l['precioUnitario'] as int,
          cantidad: l['cantidad'] as int,
          totalLinea: l['totalLinea'] as int,
          anulada: switch (l['anulada']) {
            final Map<String, dynamic> a => AnulacionLinea(
                motivo: a['motivoTexto'] as String? ?? a['motivo'] as String,
                detalle: a['detalle'] as String?,
                en: a['en'] == null ? null : DateTime.parse(a['en'] as String),
              ),
            _ => null,
          },
        ),
    ],
    montos: MontosVenta(
      productos: m['productos'] as int,
      anulado: m['anulado'] as int? ?? 0,
      despacho: m['despacho'] as int,
      despachoDevuelto: m['despachoDevuelto'] as int? ?? 0,
      comision: m['comision'] as int,
      recibes: m['recibes'] as int,
    ),
    historial: [
      for (final h in (j['historial'] as List? ?? const []).cast<Map<String, dynamic>>())
        EventoVenta(
          fecha: DateTime.parse(h['fecha'] as String),
          tipo: h['tipo'] as String,
          texto: h['texto'] as String,
          usuario: h['usuario'] as String?,
        ),
    ],
    contacto: cliente == null
        ? null
        : ContactoCliente(
            nombre: contacto?['nombre'] as String?,
            email: contacto?['email'] as String? ?? cliente['email'] as String?,
            telefono: contacto?['telefono'] as String? ?? cliente['telefono'] as String?,
          ),
    calificacion: c == null ? null : CalificacionVenta(puntaje: c['puntaje'] as int, comentario: c['comentario'] as String?),
  );
}
