import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/marca.dart';

// Se ve solo mientras se restaura la sesión guardada. Mismo degradado que el
// login para que la transición no parpadee.
class SplashPage extends StatelessWidget {
  const SplashPage({super.key});

  @override
  Widget build(BuildContext context) {
    return const AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        body: DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: AppColors.degradado,
              stops: [0, 0.62, 1],
            ),
          ),
          child: Stack(
            children: [
              Positioned(
                left: 0,
                right: 0,
                bottom: 0,
                child: OndasLaguna(alto: 140, capas: [AppColors.aqua, AppColors.turquesaClaro, AppColors.fondo]),
              ),
              Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    LogoCotizapp(tamano: 88),
                    SizedBox(height: 20),
                    NombreCotizapp(tamano: 36),
                    SizedBox(height: 32),
                    SizedBox.square(
                      dimension: 24,
                      child: CircularProgressIndicator(strokeWidth: 2.5, color: AppColors.aqua),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
