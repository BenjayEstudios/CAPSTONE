import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../theme/app_theme.dart';

// Scaffold con la barra de navegación inferior de cada perfil. Cada pestaña
// es una rama de StatefulShellRoute y conserva su propio stack.
class PerfilShell extends StatelessWidget {
  const PerfilShell({super.key, required this.shell, required this.destinos, this.envolver});

  final StatefulNavigationShell shell;
  final List<NavigationDestination> destinos;
  // Para envolver el contenido del perfil (el distribuidor escucha ahí si
  // llega una orden nueva).
  final Widget Function(Widget hijo)? envolver;

  @override
  Widget build(BuildContext context) {
    // Atrás de Android desde otra pestaña vuelve a la primera en vez de
    // cerrar la app; solo desde la primera sale.
    return PopScope(
      canPop: shell.currentIndex == 0,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) shell.goBranch(0);
      },
      child: Scaffold(
        backgroundColor: AppColors.fondo,
        body: envolver?.call(shell) ?? shell,
        // Barra petróleo con las esquinas de arriba redondeadas (diseño
        // Laguna); colores e indicador en navigationBarTheme.
        bottomNavigationBar: ClipRRect(
          borderRadius: const BorderRadius.vertical(top: Radius.circular(22)),
          child: NavigationBar(
            selectedIndex: shell.currentIndex,
            destinations: destinos,
            // Tocar la pestaña activa vuelve a su raíz.
            onDestinationSelected: (i) => shell.goBranch(i, initialLocation: i == shell.currentIndex),
          ),
        ),
      ),
    );
  }
}
