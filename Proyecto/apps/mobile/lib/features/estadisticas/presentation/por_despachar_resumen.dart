import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/fake/fake_providers.dart';
import '../../../core/format/formatos.dart';
import '../../../core/router/rutas.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/marca.dart';
import '../../ordenes/domain/orden.dart';
import '../../ordenes/presentation/ordenes_providers.dart';

// "Por despachar" del Resumen (diseño Laguna): los envíos pagados que el
// distribuidor todavía no despacha, con el plazo que vence primero arriba.
// Sale de GET /ordenes, la misma fuente que la pestaña Órdenes (KAN-136).
class PorDespacharResumen extends ConsumerWidget {
  const PorDespacharResumen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ordenes = ref.watch(ordenesProvider).valueOrNull;
    if (ordenes == null) return const SizedBox.shrink();
    final ahora = ref.watch(ahoraProvider)();
    final pendientes = [
      for (final o in ordenes)
        if (!o.pagoPendiente &&
            o.envios.isNotEmpty &&
            const [EstadoEnvio.porDespachar, EstadoEnvio.enPreparacion].contains(o.envios.single.estado))
          (orden: o, vence: (o.pagadoEn ?? o.creadaEn).add(Duration(hours: o.envios.single.plazoHoras ?? 48))),
    ]..sort((a, b) => a.vence.compareTo(b.vence));
    if (pendientes.isEmpty) return const SizedBox.shrink();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Por despachar (${pendientes.length})', style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 8),
        for (final p in pendientes.take(3)) ...[
          _Fila(orden: p.orden, vence: p.vence, ahora: ahora),
          const SizedBox(height: 8),
        ],
      ],
    );
  }
}

class _Fila extends StatelessWidget {
  const _Fila({required this.orden, required this.vence, required this.ahora});

  final Orden orden;
  final DateTime vence;
  final DateTime ahora;

  @override
  Widget build(BuildContext context) {
    final cliente = orden.clienteOrganizacion ?? 'Cliente';
    final hoy = DateTime(ahora.year, ahora.month, ahora.day);
    final diaVence = DateTime(vence.toLocal().year, vence.toLocal().month, vence.toLocal().day);
    final dias = diaVence.difference(hoy).inDays;
    final (texto, fondo, tinta) = dias < 0
        ? ('Atrasado', AppColors.alertaFondo, AppColors.alerta)
        : dias == 0
            ? ('Vence hoy', AppColors.alertaFondo, AppColors.alerta)
            : dias == 1
                ? ('Mañana', AppColors.arena, AppColors.petroleo)
                : (formatearFecha(vence), AppColors.superficie, AppColors.petroleo);
    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: () => context.push(Rutas.ordenProveedor(orden.id)),
        child: Ink(
          decoration: decoracionTarjeta(),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          child: Row(
            children: [
              CircleAvatar(
                radius: 20,
                backgroundColor: AppColors.petroleo,
                child: Text(iniciales(cliente),
                    style: const TextStyle(color: AppColors.arena, fontSize: 13, fontWeight: FontWeight.w800)),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text.rich(
                      TextSpan(text: '$cliente ', children: [
                        TextSpan(
                            text: orden.codigo,
                            style: const TextStyle(color: AppColors.textoSuave, fontWeight: FontWeight.w600)),
                      ]),
                      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    Text(formatearClp(orden.total),
                        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: AppColors.petroleo)),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(color: fondo, borderRadius: BorderRadius.circular(999)),
                child: Text(texto, style: TextStyle(color: tinta, fontSize: 12, fontWeight: FontWeight.w800)),
              ),
              const Icon(Icons.chevron_right_rounded, color: AppColors.textoSuave),
            ],
          ),
        ),
      ),
    );
  }
}
