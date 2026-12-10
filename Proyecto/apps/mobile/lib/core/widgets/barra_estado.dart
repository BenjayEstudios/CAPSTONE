import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../theme/app_theme.dart';

// Pantallas con EncabezadoLaguna (sin AppBar): la barra de estado va con
// íconos claros sobre el degradado. Al hacer scroll, el contenido claro
// pasaría por detrás de esos íconos y no se leerían, así que aparece una
// franja petróleo del alto de la barra de estado. En reposo no se ve, para
// no cortar el degradado del encabezado.
class BarraEstadoLaguna extends StatefulWidget {
  const BarraEstadoLaguna({super.key, required this.child});

  // Scaffold con el scroll de la pantalla.
  final Widget child;

  @override
  State<BarraEstadoLaguna> createState() => _BarraEstadoLagunaState();
}

class _BarraEstadoLagunaState extends State<BarraEstadoLaguna> {
  bool _cubierta = false;

  bool _alScroll(ScrollNotification n) {
    if (n.depth == 0 && n.metrics.axis == Axis.vertical) {
      final cubierta = n.metrics.pixels > 12;
      if (cubierta != _cubierta) setState(() => _cubierta = cubierta);
    }
    return false;
  }

  @override
  Widget build(BuildContext context) {
    final alto = MediaQuery.paddingOf(context).top;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: NotificationListener<ScrollNotification>(
        onNotification: _alScroll,
        child: Stack(
          children: [
            widget.child,
            Positioned(
              top: 0,
              left: 0,
              right: 0,
              height: alto,
              child: IgnorePointer(
                child: AnimatedOpacity(
                  opacity: _cubierta ? 1 : 0,
                  duration: const Duration(milliseconds: 160),
                  child: const ColoredBox(color: AppColors.petroleo),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
