import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/marca.dart';
import 'sesion_controller.dart';

// KAN-259: distribuidor cuya organización está en revisión. La API lo deja
// iniciar sesión pero le responde 403 PROVEEDOR_EN_REVISION en todo salvo
// documentos y perfil, que en la app no existen: se suben desde la web.
class CuentaEnRevisionPage extends ConsumerWidget {
  const CuentaEnRevisionPage({super.key});

  static const sitioWeb = 'cotizapp.duckdns.org';

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final sesion = ref.watch(sesionProvider).valueOrNull;
    final textTheme = Theme.of(context).textTheme;

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.hourglass_top_rounded, size: 56, color: AppColors.turquesa),
                const SizedBox(height: 20),
                Text('Tu cuenta está en revisión', style: textTheme.titleLarge, textAlign: TextAlign.center),
                if (sesion != null) ...[
                  const SizedBox(height: 4),
                  Text(sesion.usuario.organizacion.nombre, style: textTheme.bodyMedium, textAlign: TextAlign.center),
                ],
                const SizedBox(height: 16),
                Text(
                  'Sube tus documentos desde la web en $sitioWeb. Cuando el equipo Cotizapp '
                  'apruebe tu cuenta, podrás usar la app.',
                  style: textTheme.bodyLarge,
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 28),
                FilledButton.icon(
                  onPressed: () => ref.read(sesionProvider.notifier).cerrarSesion(),
                  icon: const Icon(Icons.logout_rounded),
                  label: const Text('Cerrar sesión'),
                ),
                const SizedBox(height: 32),
                const LogoCotizapp.horizontal(alto: 28, sobreOscuro: false),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
