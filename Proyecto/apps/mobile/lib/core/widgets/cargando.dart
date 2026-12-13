import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../theme/app_theme.dart';

// Indicador de carga de Cotizapp (KAN-260, opción 3 "La C que gira"): el
// isotipo con las líneas de velocidad y las ruedas quietas, la C girando una
// vuelta cada 1,2 s alrededor de su centro y el check latiendo en el mismo
// ciclo.
//
// Se dibuja con un CustomPainter usando los mismos paths de
// docs/diseno/logo/isotipo.svg (viewBox 0 0 249 227) en vez de apilar SVG:
// así la C gira sobre un pivote exacto, el primer frame ya sale dibujado (sin
// esperar a que cargue un asset) y no hay que mantener tres archivos más.
// Si el logo cambia, hay que copiar acá los paths nuevos.
//
// Con "reducir movimiento" del sistema (MediaQuery.disableAnimations) muestra
// el logo quieto.
class CargandoCotizapp extends StatefulWidget {
  // Carga de una pantalla o una sección: el logo de [tamano] dp de ancho y,
  // si hay [texto], debajo.
  const CargandoCotizapp({super.key, this.tamano = tamanoPagina, this.texto, this.sobreOscuro = false})
      : _enFila = false;

  // Versión chica para una fila o una tarjeta: el [texto], si lo hay, a la
  // derecha.
  const CargandoCotizapp.mini({super.key, this.texto, this.sobreOscuro = false})
      : tamano = tamanoMini,
        _enFila = true;

  static const tamanoPagina = 68.0;
  static const tamanoMini = 20.0;
  static const duracionCiclo = Duration(milliseconds: 1200);

  // Ancho del logo en dp; el alto sale de la proporción del isotipo.
  final double tamano;
  final String? texto;
  // La C y las ruedas en blanco, para el degradado petróleo.
  final bool sobreOscuro;
  final bool _enFila;

  @override
  State<CargandoCotizapp> createState() => _CargandoCotizappState();
}

class _CargandoCotizappState extends State<CargandoCotizapp> with SingleTickerProviderStateMixin {
  late final AnimationController _ciclo = AnimationController(vsync: this, duration: CargandoCotizapp.duracionCiclo);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final quieto = MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    if (quieto) {
      _ciclo
        ..stop()
        ..value = 0;
    } else if (!_ciclo.isAnimating) {
      _ciclo.repeat();
    }
  }

  @override
  void dispose() {
    _ciclo.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final logo = Semantics(
      label: 'Cargando',
      child: ExcludeSemantics(
        child: RepaintBoundary(
          child: SizedBox(
            width: widget.tamano,
            height: widget.tamano / IsotipoCargandoPainter.proporcion,
            child: CustomPaint(
              painter: IsotipoCargandoPainter(ciclo: _ciclo, sobreOscuro: widget.sobreOscuro),
            ),
          ),
        ),
      ),
    );
    final texto = widget.texto;
    if (texto == null) return Center(child: logo);

    final estilo = Theme.of(context).textTheme.bodyMedium?.copyWith(
          color: widget.sobreOscuro ? AppColors.textoSobreOscuro : AppColors.textoSuave,
          fontWeight: FontWeight.w600,
        );
    final etiqueta = Text(texto, style: estilo, textAlign: TextAlign.center);
    return Center(
      child: widget._enFila
          ? Row(mainAxisSize: MainAxisSize.min, children: [logo, const SizedBox(width: 10), Flexible(child: etiqueta)])
          : Column(mainAxisSize: MainAxisSize.min, children: [logo, const SizedBox(height: 14), etiqueta]),
    );
  }
}

// Pinta el isotipo en el cuadro del widget, escalado desde el viewBox.
// [ciclo] va de 0 a 1 en cada vuelta; con 0 queda como el logo quieto
// (C en su lugar y check a escala y opacidad completas).
class IsotipoCargandoPainter extends CustomPainter {
  IsotipoCargandoPainter({required this.ciclo, required this.sobreOscuro}) : super(repaint: ciclo);

  final Animation<double> ciclo;
  final bool sobreOscuro;

  static const ancho = 249.0;
  static const alto = 227.0;
  static const proporcion = ancho / alto;

  // Centro del arco exterior de la C (radio 85,5), calculado desde sus
  // extremos: es el pivote para que la C gire sin bambolearse.
  static const centroC = Offset(162, 94.5);
  // Centro de la caja del check, para que lata sin desplazarse.
  static const centroCheck = Offset((159 + 236.5) / 2, (69 + 120) / 2);

  // Colores del SVG del logo (la arena del logo no es AppColors.arena).
  static const _petroleo = AppColors.petroleo;
  static const _arena = Color(0xFFF6D29A);
  static const _aqua = AppColors.aqua;
  static const _turquesa = AppColors.turquesaClaro;

  static const _giro = Cubic(.6, .1, .4, .9);

  // Ángulo de la C (radianes) en el instante [t] del ciclo.
  static double anguloEn(double t) => 2 * math.pi * _giro.transform(t);

  // Latido del check: 1 (completo) al inicio y al final del ciclo, cuando la
  // C va lenta y queda derecha, y 0 a la mitad, cuando gira más rápido. Así
  // t = 0 es también el logo quieto.
  static double latidoEn(double t) => 0.5 + 0.5 * math.cos(2 * math.pi * t);

  static final List<(Path, Color)> _lineas = [
    (_linea(11, 55.5, 61.29, 55.35, 77.5), _arena),
    (_linea(19, 93.5, 54, 56.06, 115.5), _aqua),
    (_linea(42, 130.5, 60.18, 70.9, 152.5), _turquesa),
  ];

  // Línea de velocidad: recta arriba, borde derecho en arco de radio 108 y
  // extremo izquierdo redondeado (radio 11).
  static Path _linea(double x0, double yArriba, double xArriba, double xAbajo, double yAbajo) => Path()
    ..moveTo(x0, yArriba)
    ..lineTo(xArriba, yArriba)
    ..arcToPoint(Offset(xAbajo, yAbajo), radius: const Radius.circular(108), clockwise: false)
    ..lineTo(x0, yAbajo)
    ..arcToPoint(Offset(x0, yArriba), radius: const Radius.circular(11))
    ..close();

  static final Path _c = Path()
    ..moveTo(220.72, 32.35)
    ..arcToPoint(const Offset(219.15, 158.09), radius: const Radius.circular(85.5), largeArc: true, clockwise: false)
    ..lineTo(201.03, 154.11)
    ..arcToPoint(const Offset(200.44, 39.53), radius: const Radius.circular(67), largeArc: true)
    ..close();

  static final Path _check = Path()
    ..moveTo(159, 93.5)
    ..lineTo(185.5, 120)
    ..lineTo(236.5, 69);

  @override
  void paint(Canvas canvas, Size size) {
    final t = ciclo.value;
    final escala = size.width / ancho;
    final colorC = sobreOscuro ? Colors.white : _petroleo;

    canvas
      ..save()
      ..scale(escala);

    for (final (path, color) in _lineas) {
      canvas.drawPath(path, Paint()..color = color);
    }

    // La C: relleno y trazo de 18 con uniones redondas, girando sobre su centro.
    canvas
      ..save()
      ..translate(centroC.dx, centroC.dy)
      ..rotate(anguloEn(t))
      ..translate(-centroC.dx, -centroC.dy);
    canvas
      ..drawPath(_c, Paint()..color = colorC)
      ..drawPath(
        _c,
        Paint()
          ..color = colorC
          ..style = PaintingStyle.stroke
          ..strokeWidth = 18
          ..strokeJoin = StrokeJoin.round,
      )
      ..restore();

    // El check late: escala 0,85 → 1 y opacidad 0,6 → 1.
    final latido = latidoEn(t);
    final escalaCheck = 0.85 + 0.15 * latido;
    canvas
      ..save()
      ..translate(centroCheck.dx, centroCheck.dy)
      ..scale(escalaCheck)
      ..translate(-centroCheck.dx, -centroCheck.dy)
      ..drawPath(
        _check,
        Paint()
          ..color = _turquesa.withValues(alpha: 0.6 + 0.4 * latido)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 27
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round,
      )
      ..restore();

    canvas
      ..drawCircle(const Offset(128.5, 211.5), 15.5, Paint()..color = colorC)
      ..drawCircle(const Offset(191, 211.5), 15.5, Paint()..color = colorC)
      ..restore();
  }

  @override
  bool shouldRepaint(covariant IsotipoCargandoPainter old) => old.ciclo != ciclo || old.sobreOscuro != sobreOscuro;
}
