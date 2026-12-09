import 'package:flutter/material.dart';

// Diseño "Laguna" (canvas de diseño Cotizapp, ronda 2): petróleo, turquesa,
// aqua y arena sobre un fondo agua clara, tipografía Manrope. Los
// encabezados van en degradado petróleo → turquesa con ondas; la acción
// principal es turquesa.
abstract final class AppColors {
  static const petroleo = Color(0xFF0B3C5D);
  static const petroleoMedio = Color(0xFF0F4C70);
  static const turquesa = Color(0xFF13807B);
  static const turquesaClaro = Color(0xFF1FA6A0);
  static const aqua = Color(0xFF9BE7DB);
  static const arena = Color(0xFFF2E3C6);
  static const arenaClara = Color(0xFFFBF4E6);
  static const arenaOscura = Color(0xFFE8D3A8);

  static const fondo = Color(0xFFEAF4F3);
  static const superficie = Color(0xFFD7ECEA);
  static const borde = Color(0xFFC3E1DE);
  static const divisor = Color(0xFFB9D8D5);
  static const bordeInput = Color(0xFF5B7F8A);

  static const texto = Color(0xFF0E2433);
  static const textoSuave = Color(0xFF3E5A66);
  // Texto claro sobre el degradado del encabezado.
  static const textoSobreOscuro = Color(0xFFD7ECEA);

  // Estados. Alerta en rojo ladrillo sobre rosa pálido, como el "Vence hoy"
  // del diseño; éxito y estrellas son colores funcionales fuera de la paleta.
  static const alerta = Color(0xFF8A2A1E);
  static const alertaFondo = Color(0xFFF6DCD5);
  static const aviso = Color(0xFF8A5A0B);
  static const exito = Color(0xFF1F7A4D);
  static const estrella = Color(0xFFB7791F);

  // Degradado de los encabezados y tarjetas destacadas.
  static const degradado = [petroleo, petroleoMedio, turquesa];
}

const _radioTarjeta = BorderRadius.all(Radius.circular(18));
const _radioControl = BorderRadius.all(Radius.circular(16));

final ThemeData appTheme = _construirTema();

ThemeData _construirTema() {
  final scheme = ColorScheme.fromSeed(
    seedColor: AppColors.turquesa,
    primary: AppColors.turquesa,
    onPrimary: Colors.white,
    secondary: AppColors.petroleo,
    onSecondary: Colors.white,
    tertiary: AppColors.arena,
    onTertiary: AppColors.petroleo,
    surface: AppColors.fondo,
    onSurface: AppColors.texto,
    onSurfaceVariant: AppColors.textoSuave,
    surfaceContainerLowest: Colors.white,
    surfaceContainerLow: Colors.white,
    surfaceContainer: AppColors.superficie,
    outline: AppColors.bordeInput,
    outlineVariant: AppColors.borde,
    error: AppColors.alerta,
  );

  final base = ThemeData(useMaterial3: true, colorScheme: scheme, fontFamily: 'Manrope');
  return base.copyWith(
    scaffoldBackgroundColor: AppColors.fondo,
    dividerColor: AppColors.divisor,
    textTheme: base.textTheme.copyWith(
      headlineSmall: base.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.4),
      titleLarge: base.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.2),
      titleMedium: base.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800, color: AppColors.petroleo),
      titleSmall: base.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700),
      bodyMedium: base.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w500),
      bodySmall: base.textTheme.bodySmall?.copyWith(fontWeight: FontWeight.w600),
      labelLarge: base.textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700),
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: AppColors.fondo,
      foregroundColor: AppColors.petroleo,
      elevation: 0,
      scrolledUnderElevation: 0.5,
      centerTitle: false,
      titleTextStyle: TextStyle(
        fontFamily: 'Manrope',
        fontSize: 22,
        fontWeight: FontWeight.w800,
        letterSpacing: -0.4,
        color: AppColors.petroleo,
      ),
    ),
    cardTheme: const CardThemeData(
      color: Colors.white,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: _radioTarjeta, side: BorderSide(color: AppColors.borde)),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        shape: const RoundedRectangleBorder(borderRadius: _radioControl),
        minimumSize: const Size(64, 52),
        textStyle: const TextStyle(fontFamily: 'Manrope', fontSize: 16, fontWeight: FontWeight.w800),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: AppColors.turquesa,
        side: const BorderSide(color: AppColors.turquesa, width: 1.5),
        shape: const RoundedRectangleBorder(borderRadius: _radioControl),
        minimumSize: const Size(64, 48),
        textStyle: const TextStyle(fontFamily: 'Manrope', fontWeight: FontWeight.w700),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: AppColors.turquesa,
        textStyle: const TextStyle(fontFamily: 'Manrope', fontWeight: FontWeight.w700),
      ),
    ),
    inputDecorationTheme: const InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      contentPadding: EdgeInsets.symmetric(horizontal: 16, vertical: 15),
      border: OutlineInputBorder(borderRadius: _radioControl),
      enabledBorder: OutlineInputBorder(
        borderRadius: _radioControl,
        borderSide: BorderSide(color: AppColors.bordeInput, width: 1.5),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: _radioControl,
        borderSide: BorderSide(color: AppColors.turquesa, width: 2),
      ),
    ),
    chipTheme: const ChipThemeData(
      shape: StadiumBorder(),
      side: BorderSide(color: AppColors.borde),
      backgroundColor: Colors.white,
      selectedColor: AppColors.aqua,
      checkmarkColor: AppColors.petroleo,
      labelStyle: TextStyle(fontFamily: 'Manrope', fontWeight: FontWeight.w700, color: AppColors.petroleo),
    ),
    segmentedButtonTheme: SegmentedButtonThemeData(
      style: ButtonStyle(
        shape: const WidgetStatePropertyAll(RoundedRectangleBorder(borderRadius: _radioControl)),
        side: const WidgetStatePropertyAll(BorderSide(color: AppColors.borde)),
        backgroundColor: WidgetStateProperty.resolveWith(
          (s) => s.contains(WidgetState.selected) ? AppColors.aqua : Colors.white,
        ),
        foregroundColor: const WidgetStatePropertyAll(AppColors.petroleo),
        textStyle: const WidgetStatePropertyAll(TextStyle(fontFamily: 'Manrope', fontWeight: FontWeight.w800)),
      ),
    ),
    badgeTheme: const BadgeThemeData(
      backgroundColor: AppColors.arena,
      textColor: AppColors.petroleo,
      textStyle: TextStyle(fontFamily: 'Manrope', fontSize: 11, fontWeight: FontWeight.w800),
    ),
    snackBarTheme: const SnackBarThemeData(
      backgroundColor: AppColors.petroleo,
      actionTextColor: AppColors.aqua,
      behavior: SnackBarBehavior.floating,
      shape: RoundedRectangleBorder(borderRadius: _radioControl),
    ),
    progressIndicatorTheme: const ProgressIndicatorThemeData(color: AppColors.turquesa),
    // Barra inferior petróleo con el ítem activo en una píldora aqua.
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: AppColors.petroleo,
      surfaceTintColor: Colors.transparent,
      indicatorColor: AppColors.aqua,
      indicatorShape: const StadiumBorder(),
      height: 72,
      iconTheme: WidgetStateProperty.resolveWith(
        (s) => IconThemeData(color: s.contains(WidgetState.selected) ? AppColors.petroleo : AppColors.textoSobreOscuro),
      ),
      labelTextStyle: WidgetStateProperty.resolveWith(
        (s) => TextStyle(
          fontFamily: 'Manrope',
          fontSize: 12,
          fontWeight: s.contains(WidgetState.selected) ? FontWeight.w800 : FontWeight.w600,
          color: s.contains(WidgetState.selected) ? AppColors.aqua : AppColors.textoSobreOscuro,
        ),
      ),
    ),
  );
}
