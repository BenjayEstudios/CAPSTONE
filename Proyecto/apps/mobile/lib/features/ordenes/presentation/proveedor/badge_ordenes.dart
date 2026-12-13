import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../../core/router/rutas.dart';
import '../../domain/venta_proveedor.dart';
import '../ordenes_providers.dart';

// Ícono de la pestaña Órdenes con el badge de envíos por preparar
// (GET /proveedor/ventas/resumen, porDespachar).
class IconoOrdenes extends ConsumerWidget {
  const IconoOrdenes({super.key, this.seleccionado = false});

  final bool seleccionado;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final n = ref.watch(resumenVentasProvider).valueOrNull?.porDespachar ?? 0;
    final icono = Icon(seleccionado ? Icons.inventory_2 : Icons.inventory_2_outlined);
    return n == 0
        ? icono
        : Semantics(
            label: n == 1 ? '1 orden por preparar' : '$n órdenes por preparar',
            child: Badge(label: Text('$n'), child: icono),
          );
  }
}

// Aviso de orden nueva para el distribuidor: cuando el resumen (que se
// relee cada 45 s) trae una última venta más nueva que la que ya había, sale
// un aviso con "Ver". La primera lectura solo fija la referencia: no avisa
// de lo que ya estaba al abrir la app.
class AvisoNuevaOrden extends ConsumerWidget {
  const AvisoNuevaOrden({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.listen<AsyncValue<ResumenVentas>>(resumenVentasProvider, (antes, ahora) {
      final previa = antes?.valueOrNull?.ultima?.envioId;
      final nueva = ahora.valueOrNull?.ultima;
      if (previa == null || nueva == null || nueva.envioId <= previa) return;
      ref.invalidate(ordenesProvider);
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(
          content: Text('Nueva orden ${nueva.folio} de ${nueva.cliente}'),
          persist: false,
          duration: const Duration(seconds: 6),
          action: SnackBarAction(label: 'Ver', onPressed: () => context.go(Rutas.ordenProveedor(nueva.ordenId))),
        ));
    });
    return child;
  }
}
