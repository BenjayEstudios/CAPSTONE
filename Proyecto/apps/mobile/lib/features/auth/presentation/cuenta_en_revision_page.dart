import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/error/failure.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/barra_estado.dart';
import '../../../core/widgets/estado_views.dart';
import '../../../core/widgets/marca.dart';
import '../../documentos/presentation/documentos_page.dart';
import '../../documentos/presentation/documentos_providers.dart';
import 'sesion_controller.dart';

// KAN-259: distribuidor cuya organización está en revisión. La API lo deja
// iniciar sesión pero le responde 403 PROVEEDOR_EN_REVISION en todo salvo
// documentos y perfil. La app le muestra el estado de cada documento
// (GET /proveedor/documentos: aprobado, en revisión, rechazado con su
// motivo, sin subir); los archivos se suben desde la web.
//
// Revisión de diseño del 2026-12-12: antes no tenía encabezado ni fijaba el
// estilo de la barra de estado, así que heredaba los íconos blancos del login
// y sobre el fondo claro no se veían. Ahora usa el encabezado Laguna con
// BarraEstadoLaguna, como el Inicio y el Resumen.
class CuentaEnRevisionPage extends ConsumerWidget {
  const CuentaEnRevisionPage({super.key});

  static const sitioWeb = sitioWebDocumentos;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final sesion = ref.watch(sesionProvider).valueOrNull;
    final documentos = ref.watch(documentosEmpresaProvider);
    final textTheme = Theme.of(context).textTheme;

    return BarraEstadoLaguna(
      child: Scaffold(
        body: RefreshIndicator(
          onRefresh: () => ref.refresh(documentosEmpresaProvider.future),
          // Contenido corto: SingleChildScrollView y no ListView, así
          // "Cerrar sesión" siempre está construido (un ListView lo arma recién
          // al acercarse).
          child: SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                EncabezadoLaguna(
                  padding: const EdgeInsets.fromLTRB(20, 18, 20, 6),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const LogoCotizapp.horizontal(alto: 34),
                      const SizedBox(height: 18),
                      const Row(
                        children: [
                          Icon(Icons.hourglass_top_rounded, color: AppColors.aqua),
                          SizedBox(width: 8),
                          Expanded(
                            child: Text('Tu cuenta está en revisión',
                                style: TextStyle(
                                    fontSize: 22,
                                    fontWeight: FontWeight.w800,
                                    letterSpacing: -0.4,
                                    color: Colors.white)),
                          ),
                        ],
                      ),
                      if (sesion != null) ...[
                        const SizedBox(height: 2),
                        Text(sesion.usuario.organizacion.nombre,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: AppColors.aqua)),
                      ],
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        'Sube tus documentos desde la web en $sitioWeb. Cuando el equipo Cotizapp '
                        'apruebe tu cuenta, podrás usar la app.',
                        style: textTheme.bodyLarge,
                      ),
                      const SizedBox(height: 16),
                      documentos.when(
                        loading: () => const SizedBox(height: 200, child: CargandoView()),
                        // Si no se pudo leer (sin red, backend anterior), la
                        // pantalla sigue sirviendo: el aviso y cerrar sesión.
                        error: (e, _) => Text(
                          e is Failure ? 'No pudimos leer el estado de tus documentos: ${e.message}' : '',
                          style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
                        ),
                        data: (d) => ListaDocumentos(documentos: d),
                      ),
                      const SizedBox(height: 20),
                      FilledButton.icon(
                        onPressed: () => ref.read(sesionProvider.notifier).cerrarSesion(),
                        icon: const Icon(Icons.logout_rounded),
                        label: const Text('Cerrar sesión'),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
