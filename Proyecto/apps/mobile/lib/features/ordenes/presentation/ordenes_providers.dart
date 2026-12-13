import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/config/app_config.dart';
import '../../../core/error/failure.dart';
import '../../../core/fake/fake_providers.dart';
import '../../../core/network/api_client.dart';
import '../data/ordenes_datasource.dart';
import '../data/ordenes_fake_datasource.dart';
import '../data/ordenes_remote_datasource.dart';
import '../data/ordenes_repository_impl.dart';
import '../data/ventas_proveedor_data.dart';
import '../domain/orden.dart';
import '../domain/ordenes_repository.dart';
import '../domain/venta_proveedor.dart';

// GET /ordenes, GET /ordenes/:id y PATCH de estado existen en el backend;
// sin login de cliente/proveedor no hay token, así que USE_FAKES=true usa
// FakeBackend (mismas reglas de alcance y de transición de estados).
final ordenesDatasourceProvider = Provider<OrdenesDatasource>((ref) {
  if (ref.watch(appConfigProvider).usarFakes) {
    return OrdenesFakeDatasource(ref.watch(fakeBackendProvider), ref.watch(usuarioFakeProvider),
        latencia: ref.watch(latenciaFakeProvider));
  }
  return OrdenesRemoteDatasource(ref.watch(apiClientProvider));
});

final ordenesRepositoryProvider = Provider<OrdenesRepository>((ref) {
  return OrdenesRepositoryImpl(ref.watch(ordenesDatasourceProvider));
});

// Lista de órdenes del usuario (cliente: sus pedidos; proveedor: las que
// tienen un envío suyo). Se invalida después de pagar, calificar o avanzar
// un envío.
final ordenesProvider = FutureProvider.autoDispose<List<Orden>>((ref) async {
  final pagina = await ref.watch(ordenesRepositoryProvider).listar(tamano: 100);
  return pagina.items;
});

final ordenProvider = FutureProvider.autoDispose.family<Orden, int>((ref, id) {
  return ref.watch(ordenesRepositoryProvider).obtener(id);
});

// ------------------------------------------- ventas del distribuidor
// (contrato "órdenes del proveedor" del 2026-12-12)

final ventasProveedorRepositoryProvider = Provider<VentasProveedorRepository>((ref) {
  final VentasProveedorDatasource ds = ref.watch(appConfigProvider).usarFakes
      ? VentasProveedorFakeDatasource(ref.watch(fakeBackendProvider), ref.watch(usuarioFakeProvider),
          latencia: ref.watch(latenciaFakeProvider))
      : VentasProveedorRemoteDatasource(ref.watch(apiClientProvider));
  return VentasProveedorRepositoryImpl(ds);
});

// Cada cuánto se vuelve a mirar el resumen (el ecommerce usa lo mismo).
const intervaloResumenVentas = Duration(seconds: 45);

// Badge "por preparar" de la pestaña Órdenes y aviso de orden nueva: GET
// /proveedor/ventas/resumen, releído cada 45 s mientras la barra está a la
// vista. Si la API todavía no tiene la ruta (404 de un backend anterior), se
// cuenta con GET /ordenes, que la app ya usa.
final resumenVentasProvider = FutureProvider.autoDispose<ResumenVentas>((ref) async {
  final temporizador = Timer(intervaloResumenVentas, ref.invalidateSelf);
  ref.onDispose(temporizador.cancel);
  try {
    return await ref.watch(ventasProveedorRepositoryProvider).resumen();
  } on NotFoundFailure {
    final pagina = await ref.watch(ordenesRepositoryProvider).listar(tamano: 100);
    final envios = [
      for (final o in pagina.items)
        if (!o.pagoPendiente)
          for (final e in o.envios) (orden: o, envio: e),
    ]..sort((a, b) => a.envio.id.compareTo(b.envio.id));
    final ultima = envios.lastOrNull;
    return ResumenVentas(
      porDespachar: envios.where((p) => p.envio.estado == EstadoEnvio.porDespachar).length,
      enPreparacion: envios.where((p) => p.envio.estado == EstadoEnvio.enPreparacion).length,
      ultima: ultima == null
          ? null
          : UltimaVenta(
              envioId: ultima.envio.id,
              ordenId: ultima.orden.id,
              folio: ultima.orden.codigo,
              cliente: ultima.orden.clienteOrganizacion ?? ultima.orden.clienteNombre ?? 'Cliente',
            ),
    );
  }
});

// Detalle de una orden para el distribuidor: la orden (GET /ordenes/:id) más
// su parte de venta (GET /proveedor/ventas/:envioId: anulaciones, historial,
// calificación, contacto). Si la segunda falla (backend anterior), la
// pantalla sigue con la orden sola, sin anular. Un solo AsyncValue: una sola
// carga en pantalla.
typedef DetalleOrdenProveedor = ({Orden orden, VentaDetalle? venta});

final detalleOrdenProveedorProvider =
    FutureProvider.autoDispose.family<DetalleOrdenProveedor, int>((ref, ordenId) async {
  final orden = await ref.watch(ordenProvider(ordenId).future);
  VentaDetalle? venta;
  if (orden.envios.length == 1) {
    try {
      venta = await ref.watch(ventasProveedorRepositoryProvider).detalle(orden.envios.single.id);
    } on UnauthorizedFailure {
      rethrow;
    } on Failure {
      venta = null;
    }
  }
  return (orden: orden, venta: venta);
});
