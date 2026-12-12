import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_theme.dart';
import '../../domain/orden.dart';
import '../../domain/seguimiento.dart';
import '../seguimiento_providers.dart';

// Bloque "Seguimiento del courier" de un envío despachado (KAN-215): código
// y estado de GET /ordenes/envios/:id/seguimiento. No muestra nada si el envío
// no se despachó por courier, ni si falla la consulta (no es crítico).
class SeguimientoCourier extends ConsumerWidget {
  const SeguimientoCourier({super.key, required this.envio});

  final EnvioOrden envio;

  // Solo los envíos de despacho ya despachados (o entregados) pueden tener uno,
  // y solo si la API dice que tienen courier (envios[].courier no es null): así
  // no se pide GET /ordenes/envios/:id/seguimiento para recibir un 404 por cada
  // envío sin courier. Sin el campo (backend anterior), se pide igual.
  static bool aplica(EnvioOrden envio) =>
      !envio.esRetiro &&
      (envio.estado == EstadoEnvio.despachado || envio.estado == EstadoEnvio.entregado) &&
      (!envio.courierConocido || envio.codigoSeguimiento != null);

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!aplica(envio)) return const SizedBox.shrink();
    final textTheme = Theme.of(context).textTheme;
    return ref.watch(seguimientoEnvioProvider(envio.id)).when(
          // Texto quieto, sin isotipo: un pedido con varios envíos
          // despachados mostraba un isotipo girando por cada uno a la vez
          // (revisión de diseño del 2026-12-12). La carga de la pantalla ya
          // tuvo el suyo.
          loading: () => Padding(
            padding: const EdgeInsets.only(top: 12),
            child: Row(
              children: [
                const Icon(Icons.local_shipping_outlined, size: 18, color: AppColors.textoSuave),
                const SizedBox(width: 8),
                Expanded(
                  child: Text('Consultando el seguimiento…',
                      style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave)),
                ),
              ],
            ),
          ),
          error: (_, __) => const SizedBox.shrink(),
          data: (s) => s == null
              ? const SizedBox.shrink()
              : Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: _Tarjeta(seguimiento: s, textTheme: textTheme),
                ),
        );
  }
}

class _Tarjeta extends StatelessWidget {
  const _Tarjeta({required this.seguimiento, required this.textTheme});

  final SeguimientoEnvio seguimiento;
  final TextTheme textTheme;

  @override
  Widget build(BuildContext context) {
    final s = seguimiento;
    return Container(
      key: Key('seguimiento-${s.envioId}'),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: Theme.of(context).dividerColor),
      ),
      child: Row(
        children: [
          const Icon(Icons.route_outlined),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Courier: ${s.estado.etiqueta}', style: textTheme.titleSmall),
                Text('Seguimiento ${s.codigoSeguimiento}',
                    style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave)),
              ],
            ),
          ),
          IconButton(
            tooltip: 'Copiar código',
            icon: const Icon(Icons.copy_outlined, size: 20),
            onPressed: () async {
              await Clipboard.setData(ClipboardData(text: s.codigoSeguimiento));
              if (context.mounted) {
                ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Código copiado')));
              }
            },
          ),
        ],
      ),
    );
  }
}
