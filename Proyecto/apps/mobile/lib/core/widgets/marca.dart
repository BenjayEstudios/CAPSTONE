import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';
import '../theme/app_theme.dart';

// Piezas de marca: el logo de Cotizapp (SVG en assets/marca/, copia de
// docs/diseno/logo/) y los adornos del diseño Laguna, dibujados en código.

// Logo elegido el 2026-12-11: una C petróleo con un check turquesa, líneas de
// velocidad y dos ruedas. Va en SVG (nítido en cualquier densidad y sin red).
// `sobreOscuro` elige la variante con la C, las ruedas y "Cotiz" en blanco,
// para los encabezados y el login con degradado petróleo.
// Ocupa siempre su caja (alto × proporción del SVG), así el layout no salta
// mientras se carga el asset.
class LogoCotizapp extends StatelessWidget {
  // Solo el símbolo (249 × 227): encabezados, donde no cabe el nombre.
  const LogoCotizapp.isotipo({super.key, this.alto = 36, this.sobreOscuro = true}) : horizontal = false;

  // Símbolo + "Cotizapp" (884 × 227): login, splash y fondos claros.
  const LogoCotizapp.horizontal({super.key, this.alto = 56, this.sobreOscuro = true}) : horizontal = true;

  final double alto;
  final bool sobreOscuro;
  final bool horizontal;

  static const _proporcionIsotipo = 249 / 227;
  static const _proporcionHorizontal = 884 / 227;

  String get asset => switch ((horizontal, sobreOscuro)) {
        (true, true) => 'assets/marca/logo-horizontal-fondo-oscuro.svg',
        (true, false) => 'assets/marca/logo-horizontal.svg',
        (false, true) => 'assets/marca/isotipo-blanco.svg',
        (false, false) => 'assets/marca/isotipo.svg',
      };

  double get ancho => alto * (horizontal ? _proporcionHorizontal : _proporcionIsotipo);

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: ancho,
      height: alto,
      child: SvgPicture.asset(asset, semanticsLabel: 'Cotizapp', fit: BoxFit.contain),
    );
  }
}

// Ondas del pie de los encabezados: capas de color de atrás hacia adelante;
// la última suele ser el color del fondo de la pantalla, para fundirse.
class OndasLaguna extends StatelessWidget {
  const OndasLaguna({super.key, required this.capas, this.alto = 46});

  final List<Color> capas;
  final double alto;

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: SizedBox(
        height: alto,
        width: double.infinity,
        child: CustomPaint(painter: _OndasPainter(capas)),
      ),
    );
  }
}

class _OndasPainter extends CustomPainter {
  _OndasPainter(this.capas);

  final List<Color> capas;

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final n = capas.length;
    for (final (i, color) in capas.indexed) {
      // Cada capa empieza un poco más abajo y desfasada, como en el diseño.
      final base = h * (0.28 + 0.62 * i / (n == 1 ? 1 : n - 1)) * (n == 1 ? 0.5 : 1);
      final amp = h * 0.16;
      final fase = i * 0.08 * w;
      final path = Path()..moveTo(0, base);
      path.cubicTo(w * 0.18 + fase, base - amp, w * 0.36 + fase, base + amp, w * 0.54, base);
      path.cubicTo(w * 0.72, base - amp, w * 0.86, base - amp * 0.4, w, base - amp * 0.3);
      path
        ..lineTo(w, h)
        ..lineTo(0, h)
        ..close();
      canvas.drawPath(path, Paint()..color = color);
    }
  }

  @override
  bool shouldRepaint(covariant _OndasPainter old) => old.capas != capas;
}

// Círculo decorativo (anillo o relleno) de los encabezados.
class _Burbuja extends StatelessWidget {
  const _Burbuja({required this.tamano, this.anillo = false});

  final double tamano;
  final bool anillo;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: tamano,
      height: tamano,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: anillo ? null : AppColors.aqua.withValues(alpha: 0.12),
        border: anillo ? Border.all(color: AppColors.aqua.withValues(alpha: 0.6), width: 2) : null,
      ),
    );
  }
}

// Sol arena (círculo con degradado radial) de login y panel del distribuidor.
class SolArena extends StatelessWidget {
  const SolArena({super.key, required this.tamano});

  final double tamano;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: tamano,
      height: tamano,
      decoration: const BoxDecoration(
        shape: BoxShape.circle,
        gradient: RadialGradient(
          center: Alignment(-0.2, -0.3),
          colors: [AppColors.arenaClara, AppColors.arena, AppColors.arenaOscura],
          stops: [0, 0.62, 1],
        ),
      ),
    );
  }
}

// Encabezado Laguna: degradado petróleo → turquesa, círculos decorativos y
// ondas que lo funden con el fondo. Respeta el área segura de arriba.
// conAnillo=false quita el anillo chico de arriba a la derecha, que cae justo
// donde va una acción alineada a la derecha del título (Reseñas del Resumen).
class EncabezadoLaguna extends StatelessWidget {
  const EncabezadoLaguna({
    super.key,
    required this.child,
    this.conSol = false,
    this.conAnillo = true,
    this.capasOndas = const [AppColors.aqua, AppColors.fondo],
    this.padding = const EdgeInsets.fromLTRB(20, 16, 20, 0),
  });

  final Widget child;
  final bool conSol;
  final bool conAnillo;
  final List<Color> capasOndas;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: AppColors.degradado,
          stops: [0, 0.7, 1],
        ),
      ),
      child: Stack(
        clipBehavior: Clip.hardEdge,
        children: [
          const Positioned(right: -40, top: -40, child: _Burbuja(tamano: 150)),
          if (conAnillo) const Positioned(right: 96, top: 40, child: _Burbuja(tamano: 12, anillo: true)),
          if (conSol) const Positioned(right: -50, bottom: 24, child: SolArena(tamano: 170)),
          Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              SafeArea(bottom: false, child: Padding(padding: padding, child: child)),
              OndasLaguna(capas: capasOndas),
            ],
          ),
        ],
      ),
    );
  }
}

// Tarjeta del diseño: blanca translúcida con borde agua.
BoxDecoration decoracionTarjeta({Color? color}) => BoxDecoration(
      color: color ?? Colors.white.withValues(alpha: 0.78),
      borderRadius: BorderRadius.circular(18),
      border: color == null ? Border.all(color: AppColors.borde) : null,
    );
