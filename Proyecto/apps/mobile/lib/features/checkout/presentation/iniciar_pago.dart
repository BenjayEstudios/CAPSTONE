import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/config/app_config.dart';
import '../../../core/error/failure.dart';
import '../../../core/router/rutas.dart';
import '../../ordenes/domain/orden.dart';
import 'checkout_providers.dart';

// Pide la URL de pago y manda al usuario a pagar: la pasarela simulada (fake)
// o el navegador (API real). Webpay (metodo POST) se abre por
// GET /pagos/webpay/ir, que envía token_ws por formulario; PayPal (GET), en
// urlPago. Después queda en la pantalla de resultado, que consulta el estado
// de la orden; el retorno de la pasarela vuelve a esa pantalla con
// cotizapp://app/comprador/pedidos/<id>/pago. Si la API todavía no tiene
// POST /ordenes/:id/pago, la orden igual queda creada y pendiente de pago.
// pasarela (KAN-233) solo si el comprador la eligió en el checkout; los
// reintentos van sin ella y el backend usa la por defecto.
Future<void> iniciarPagoYAbrir(BuildContext context, WidgetRef ref, int ordenId, MedioPago medio,
    {String? pasarela}) async {
  final router = GoRouter.of(context);
  try {
    final inicio = await ref.read(checkoutRepositoryProvider).iniciarPago(ordenId, medio, pasarela: pasarela);
    if (inicio.esSimulado) {
      router.go(Rutas.pasarela(ordenId, medio: medio));
      return;
    }
    final apiUrl = ref.read(appConfigProvider).apiUrl;
    await ref.read(abrirEnNavegadorProvider)(inicio.urlNavegador(apiUrl));
    router.go(Rutas.resultadoPago(ordenId));
  } on Failure catch (f) {
    // La pasarela elegida se deshabilitó entre que se cargó el checkout y el
    // pago: el reintento va sin pasarela, con la por defecto.
    final mensaje = f.code == 'PASARELA_NO_HABILITADA'
        ? 'Ese medio de pago ya no está disponible. Reintenta el pago.'
        : f.message;
    router.go(Rutas.resultadoPago(ordenId, error: mensaje));
  }
}
