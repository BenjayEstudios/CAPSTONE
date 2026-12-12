import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import '../../../core/format/formatos.dart';
import '../../../core/router/rutas.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/barra_estado.dart';
import '../../../core/widgets/marca.dart';
import '../../auth/presentation/sesion_controller.dart';
import '../domain/estadisticas.dart';
import 'estadisticas_providers.dart';
import 'ventas_view.dart';
import 'visitas_view.dart';

final _mesLargo = DateFormat('MMMM', 'es_CL');

// Pestaña Resumen del distribuidor (diseño Laguna): encabezado con el
// selector Ventas / Visitas y la cifra principal; debajo, ventas (KAN-133)
// o visitas y conversión (KAN-134).
class ResumenProveedorPage extends StatefulWidget {
  const ResumenProveedorPage({super.key});

  @override
  State<ResumenProveedorPage> createState() => _ResumenProveedorPageState();
}

class _ResumenProveedorPageState extends State<ResumenProveedorPage> {
  bool _visitas = false;

  @override
  Widget build(BuildContext context) {
    return BarraEstadoLaguna(
      child: Scaffold(
        body: ListView(
          padding: EdgeInsets.zero,
          children: [
            _Encabezado(visitas: _visitas, onCambiar: (v) => setState(() => _visitas = v)),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
              child: _visitas ? const VisitasView() : const VentasView(),
            ),
          ],
        ),
      ),
    );
  }
}

class _Encabezado extends ConsumerWidget {
  const _Encabezado({required this.visitas, required this.onCambiar});

  final bool visitas;
  final ValueChanged<bool> onCambiar;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final organizacion = ref.watch(sesionProvider).valueOrNull?.usuario.organizacion.nombre ?? '';
    return EncabezadoLaguna(
      conSol: true,
      // El anillo decorativo caía sobre la estrella del botón Reseñas.
      conAnillo: false,
      capasOndas: const [AppColors.turquesaClaro, AppColors.aqua, AppColors.fondo],
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const LogoCotizapp.isotipo(alto: 34),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Resumen',
                        style: TextStyle(
                            fontSize: 22, fontWeight: FontWeight.w800, letterSpacing: -0.4, color: Colors.white)),
                    Text(organizacion,
                        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.aqua),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              // Reseñas (KAN-135) dejó de ser pestaña con KAN-229: se abre desde acá.
              // Fondo petróleo opaco con borde aqua: la burbuja grande del
              // encabezado no se transparenta y contrasta con el degradado.
              TextButton.icon(
                onPressed: () => context.go(Rutas.proveedorCalificaciones),
                icon: const Icon(Icons.star_rounded, size: 18),
                label: const Text('Reseñas'),
                style: TextButton.styleFrom(
                  foregroundColor: AppColors.aqua,
                  backgroundColor: AppColors.petroleo,
                  shape: const StadiumBorder(side: BorderSide(color: AppColors.aqua, width: 1.2)),
                  padding: const EdgeInsets.symmetric(horizontal: 14),
                  minimumSize: const Size(0, 40),
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          _Selector(visitas: visitas, onCambiar: onCambiar),
          const SizedBox(height: 18),
          if (visitas) const _CifraVisitas() else const _CifraVentas(),
        ],
      ),
    );
  }
}

// Ventas / Visitas sobre el degradado: contenedor translúcido, opción activa
// en aqua.
class _Selector extends StatelessWidget {
  const _Selector({required this.visitas, required this.onCambiar});

  final bool visitas;
  final ValueChanged<bool> onCambiar;

  @override
  Widget build(BuildContext context) {
    // Cada opción ocupa la mitad: en 360 dp con letra grande se desbordaba.
    Widget opcion(String texto, bool activa, VoidCallback onTap) => Expanded(
          child: Semantics(
            selected: activa,
            button: true,
            child: TextButton(
              onPressed: onTap,
              style: TextButton.styleFrom(
                minimumSize: const Size(0, 44),
                padding: const EdgeInsets.symmetric(horizontal: 22),
                backgroundColor: activa ? AppColors.aqua : Colors.transparent,
                foregroundColor: activa ? AppColors.petroleo : Colors.white,
                shape: const RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(11))),
                textStyle: TextStyle(
                    fontFamily: 'Manrope', fontSize: 14, fontWeight: activa ? FontWeight.w800 : FontWeight.w700),
              ),
              child: Text(texto, maxLines: 1, overflow: TextOverflow.ellipsis),
            ),
          ),
        );
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.aqua.withValues(alpha: 0.3)),
      ),
      child: Row(
        children: [
          opcion('Ventas', !visitas, () => onCambiar(false)),
          opcion('Visitas', visitas, () => onCambiar(true)),
        ],
      ),
    );
  }
}

class _Cifra extends StatelessWidget {
  const _Cifra({required this.etiqueta, required this.valor, this.pildora});

  final String etiqueta;
  final String valor;
  final String? pildora;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(etiqueta,
            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.textoSobreOscuro)),
        const SizedBox(height: 2),
        Wrap(
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: 10,
          runSpacing: 4,
          children: [
            Text(valor,
                style: const TextStyle(
                    fontSize: 38, fontWeight: FontWeight.w800, letterSpacing: -1.3, color: Colors.white)),
            if (pildora != null)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                decoration: BoxDecoration(color: AppColors.aqua, borderRadius: BorderRadius.circular(999)),
                child: Text(pildora!,
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: AppColors.petroleo)),
              ),
          ],
        ),
      ],
    );
  }
}

class _CifraVentas extends ConsumerWidget {
  const _CifraVentas();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final mes = ref.watch(mesResumenProvider);
    if (mes == null) return const _Cifra(etiqueta: 'Recibes (neto)', valor: '—');
    final c = ref.watch(comparacionMensualProvider(mes)).valueOrNull;
    final anterior = _mesLargo.format(DateTime(mes.year, mes.month - 1));
    final variacion = c == null ? null : ComparacionMensual.variacion(c.actual.neto, c.anterior.neto);
    return _Cifra(
      etiqueta: 'Recibes (neto) · ${_mesLargo.format(mes)}',
      valor: c == null ? '—' : formatearClp(c.actual.neto),
      pildora: variacion == null ? null : '${variacion > 0 ? '+' : ''}${(variacion * 100).round()} % vs $anterior',
    );
  }
}

class _CifraVisitas extends ConsumerWidget {
  const _CifraVisitas();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final dias = ref.watch(diasVisitasProvider);
    final v = ref.watch(visitasProvider(dias)).valueOrNull;
    return _Cifra(
      etiqueta: 'Vistas de tus productos · últimos $dias días',
      valor: v == null ? '—' : '${v.vistas}',
      pildora: v == null ? null : '${pct(v.conversion)} conversión',
    );
  }
}

// Título de sección con subtítulo opcional y acción a la derecha.
class TituloSeccion extends StatelessWidget {
  const TituloSeccion({super.key, required this.titulo, this.subtitulo, this.accion});

  final String titulo;
  final String? subtitulo;
  final Widget? accion;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(top: 8, bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(titulo,
                    style: textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w800, color: AppColors.petroleo)),
                if (subtitulo != null)
                  Text(subtitulo!, style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave)),
              ],
            ),
          ),
          if (accion != null) accion!,
        ],
      ),
    );
  }
}
