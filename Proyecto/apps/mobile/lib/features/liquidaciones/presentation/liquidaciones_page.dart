import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/error/failure.dart';
import '../../../core/format/formatos.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/estado_views.dart';
import '../../alertas/presentation/alertas_providers.dart';
import '../domain/liquidaciones.dart';
import 'liquidaciones_providers.dart';

// Liquidaciones del distribuidor y "Pedir depósito anticipado" (contrato
// del 2026-12-12). Arriba, lo entregado sin liquidar y el botón; abajo, las
// liquidaciones (semanales y anticipadas) con su estado.
class LiquidacionesPage extends ConsumerWidget {
  const LiquidacionesPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final vista = ref.watch(vistaAnticipoProvider);
    final lista = ref.watch(misLiquidacionesProvider);
    void recargar() => ref
      ..invalidate(vistaAnticipoProvider)
      ..invalidate(misLiquidacionesProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('Liquidaciones')),
      // Una sola carga para las dos fuentes (ver primeraCargaPendiente).
      body: primeraCargaPendiente([vista, lista])
          ? const CargandoView()
          : switch ((vista, lista)) {
              (AsyncValue(:final error?), _) || (_, AsyncValue(:final error?)) =>
                ErrorView(error: error, onReintentar: recargar),
              _ => RefreshIndicator(
                  onRefresh: () async {
                    recargar();
                    await ref.read(misLiquidacionesProvider.future);
                  },
                  child: ListView(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
                    children: [
                      _TarjetaAnticipo(vista: vista.requireValue),
                      const SizedBox(height: 20),
                      Text('Tus liquidaciones', style: Theme.of(context).textTheme.titleMedium),
                      const SizedBox(height: 8),
                      if (lista.requireValue.isEmpty)
                        const VacioView(titulo: 'Todavía no tienes liquidaciones')
                      else
                        for (final l in lista.requireValue) ...[
                          _FilaLiquidacion(liquidacion: l),
                          const SizedBox(height: 8),
                        ],
                    ],
                  ),
                ),
            },
    );
  }
}

class _TarjetaAnticipo extends ConsumerWidget {
  const _TarjetaAnticipo({required this.vista});

  final VistaAnticipo vista;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final a = vista.acumulado;
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(20),
        gradient: const LinearGradient(colors: AppColors.degradado),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text('Entregado sin liquidar', style: TextStyle(color: Colors.white70)),
          Text(formatearClp(a.montoNeto),
              style: const TextStyle(color: Colors.white, fontSize: 30, fontWeight: FontWeight.w800)),
          Text(
            a.envios == 0 ? 'Sin entregas pendientes de pago' : '${a.envios == 1 ? '1 envío' : '${a.envios} envíos'} · neto de comisión',
            style: const TextStyle(color: Colors.white70),
          ),
          const SizedBox(height: 10),
          const Text(
            'Cotizapp deposita cada martes lo entregado la semana anterior. Si necesitas el dinero antes, '
            'pide un depósito anticipado de todo lo acumulado.',
            style: TextStyle(color: Colors.white70, fontSize: 13),
          ),
          const SizedBox(height: 14),
          if (vista.disponible)
            FilledButton.icon(
              key: const Key('pedir-anticipo'),
              style: FilledButton.styleFrom(backgroundColor: AppColors.aqua, foregroundColor: AppColors.petroleo),
              onPressed: () => _confirmarAnticipo(context, ref, vista),
              icon: const Icon(Icons.bolt_rounded),
              label: const Text('Pedir depósito anticipado'),
            )
          else
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(14)),
              child: Text(
                vista.mensaje ?? 'Ahora no puedes pedir un depósito anticipado.',
                style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600),
              ),
            ),
        ],
      ),
    );
  }
}

// Hoja de confirmación: cuánto se adelanta, la comisión por tramo y lo que
// llega a la cuenta. Manda el neto que el distribuidor vio; si cambió
// entretanto (409 ACUMULADO_CAMBIO), se recarga la vista previa.
Future<void> _confirmarAnticipo(BuildContext context, WidgetRef ref, VistaAnticipo v) async {
  final confirmado = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (context) => _HojaAnticipo(vista: v),
  );
  if (confirmado != true || !context.mounted) return;
  final mensajero = ScaffoldMessenger.of(context);
  try {
    final l = await ref.read(liquidacionesRepositoryProvider).pedirAnticipo(netoConfirmado: v.netoARecibir);
    mensajero.showSnackBar(SnackBar(
      content: Text('Pediste un depósito anticipado de ${formatearClp(l.montoNeto)}. Te avisaremos cuando se deposite.'),
    ));
  } on Failure catch (f) {
    mensajero.showSnackBar(SnackBar(content: Text(f.message)));
  } finally {
    ref
      ..invalidate(vistaAnticipoProvider)
      ..invalidate(misLiquidacionesProvider)
      ..invalidate(alertasProveedorProvider);
  }
}

class _HojaAnticipo extends StatelessWidget {
  const _HojaAnticipo({required this.vista});

  final VistaAnticipo vista;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    final a = vista.acumulado;
    Widget fila(String etiqueta, String valor, {bool fuerte = false, Color? color}) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 4),
          child: Row(
            children: [
              Expanded(child: Text(etiqueta, style: fuerte ? textTheme.titleSmall : textTheme.bodyMedium)),
              Text(valor,
                  style: (fuerte ? textTheme.titleMedium : textTheme.bodyMedium)
                      ?.copyWith(fontWeight: FontWeight.w800, color: color)),
            ],
          ),
        );
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Depósito anticipado', style: textTheme.titleLarge),
            const SizedBox(height: 4),
            Text(
              'Adelantamos ahora lo que te correspondería el martes, menos una comisión por el pago fuera de fecha.',
              style: textTheme.bodyMedium?.copyWith(color: AppColors.textoSuave),
            ),
            const SizedBox(height: 14),
            fila('Ventas entregadas (${a.envios})', formatearClp(a.montoBruto)),
            fila('Comisión Cotizapp', '-${formatearClp(a.comision)}'),
            fila('Neto acumulado', formatearClp(a.montoNeto)),
            fila('Comisión por anticipo', '-${formatearClp(vista.comisionAnticipo)}', color: AppColors.alerta),
            const Divider(height: 20),
            fila('Recibes', formatearClp(vista.netoARecibir), fuerte: true),
            const SizedBox(height: 14),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: AppColors.superficie, borderRadius: BorderRadius.circular(14)),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Comisión por tramos', style: textTheme.titleSmall),
                  const SizedBox(height: 4),
                  for (final t in vista.tramos)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 2),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Icon(t == vista.tramo ? Icons.arrow_right_rounded : Icons.remove_rounded,
                              size: 18, color: t == vista.tramo ? AppColors.turquesa : AppColors.textoSuave),
                          const SizedBox(width: 4),
                          Expanded(
                            child: Text(t,
                                style: TextStyle(
                                    fontSize: 13,
                                    fontWeight: t == vista.tramo ? FontWeight.w800 : FontWeight.w500,
                                    color: t == vista.tramo ? AppColors.petroleo : AppColors.textoSuave)),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 18),
            FilledButton(
              key: const Key('confirmar-anticipo'),
              onPressed: () => Navigator.of(context).pop(true),
              child: Text('Pedir ${formatearClp(vista.netoARecibir)}'),
            ),
            const SizedBox(height: 8),
            TextButton(onPressed: () => Navigator.of(context).pop(false), child: const Text('Cancelar')),
          ],
        ),
      ),
    );
  }
}

class _FilaLiquidacion extends StatelessWidget {
  const _FilaLiquidacion({required this.liquidacion});

  final Liquidacion liquidacion;

  @override
  Widget build(BuildContext context) {
    final l = liquidacion;
    final textTheme = Theme.of(context).textTheme;
    final (estado, color) = l.pagada ? ('Pagada', AppColors.exito) : ('Pendiente', AppColors.aviso);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('${formatearFecha(l.periodoDesde)} al ${formatearFecha(l.periodoHasta)}',
                      style: textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w800)),
                  Text(
                    [
                      l.tipo.etiqueta,
                      if (l.comisionAnticipo > 0) 'comisión anticipo ${formatearClp(l.comisionAnticipo)}',
                      if (l.pagadaEn != null) 'pagada el ${formatearFecha(l.pagadaEn!)}',
                    ].join(' · '),
                    style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Text(formatearClp(l.montoNeto), style: textTheme.titleMedium),
                Text(estado, style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w800)),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
