import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/config/app_config.dart';
import '../../../core/error/failure.dart';
import '../../../core/fake/seed.dart';
import '../../../core/router/rutas.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/marca.dart';
import 'sesion_controller.dart';

// Usuarios del seed para entrar con un toque en la demo.
const _accesosDemo = [
  (
    titulo: 'Comprador',
    detalle: 'El Fogón',
    email: 'compras@elfogon.test',
    icono: Icons.shopping_cart_outlined,
    fondo: AppColors.aqua
  ),
  (
    titulo: 'Distribuidor',
    detalle: 'Los Andes',
    email: 'ventas@losandes.test',
    icono: Icons.local_shipping_outlined,
    fondo: AppColors.arena
  ),
];

final _formatoEmail = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

// El backend responde en texto técnico y sin tildes; la app traduce por code.
String _mensajeLogin(Failure f) => switch (f.code) {
      'CREDENCIALES_INVALIDAS' => 'Correo o clave incorrectos.',
      'USUARIO_NO_ACTIVO' => 'Tu cuenta todavía no está activa. Te avisaremos cuando se apruebe.',
      'VALIDACION' => 'Revisa el correo y la clave.',
      _ => f.message,
    };

class LoginPage extends ConsumerStatefulWidget {
  const LoginPage({super.key});

  @override
  ConsumerState<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends ConsumerState<LoginPage> {
  final _formKey = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _clave = TextEditingController();
  bool _enviando = false;
  bool _verClave = false;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    _clave.dispose();
    super.dispose();
  }

  // Si sale bien, el router redirige solo al inicio del perfil.
  Future<void> _ingresar() async {
    if (_enviando || !_formKey.currentState!.validate()) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _enviando = true;
      _error = null;
    });
    try {
      await ref.read(sesionProvider.notifier).iniciarSesion(email: _email.text, clave: _clave.text);
    } on Failure catch (f) {
      if (mounted) setState(() => _error = _mensajeLogin(f));
    } catch (_) {
      if (mounted) setState(() => _error = 'Ocurrió un error inesperado.');
    } finally {
      if (mounted) setState(() => _enviando = false);
    }
  }

  // Llena el formulario a la vista (para que se entienda en la demo) e
  // ingresa.
  void _entrarComo(String email) {
    _email.text = email;
    _clave.text = claveSeed;
    _ingresar();
  }

  @override
  Widget build(BuildContext context) {
    final usarFakes = ref.watch(appConfigProvider).usarFakes;
    final alto = MediaQuery.sizeOf(context).height;
    // 410 px en un teléfono de 844, como el diseño; menos en pantallas bajas.
    final altoHeroe = math.min(410.0, alto * 0.46);

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: AppColors.fondo,
        body: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _Heroe(alto: altoHeroe, onDiagnostico: () => context.push(Rutas.conexion)),
              Padding(
                padding: const EdgeInsets.fromLTRB(24, 6, 24, 24),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 420),
                  child: _formulario(context, usarFakes),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _formulario(BuildContext context, bool usarFakes) {
    const etiqueta = TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: AppColors.texto);
    return Form(
      key: _formKey,
      child: AutofillGroup(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('Correo', style: etiqueta),
            const SizedBox(height: 8),
            TextFormField(
              key: const Key('login-correo'),
              controller: _email,
              decoration: const InputDecoration(hintText: 'tu@empresa.cl'),
              keyboardType: TextInputType.emailAddress,
              autofillHints: const [AutofillHints.email],
              textInputAction: TextInputAction.next,
              autocorrect: false,
              validator: (v) {
                if (v == null || v.trim().isEmpty) return 'Ingresa tu correo';
                if (!_formatoEmail.hasMatch(v.trim())) return 'Correo no válido';
                return null;
              },
            ),
            const SizedBox(height: 14),
            const Text('Clave', style: etiqueta),
            const SizedBox(height: 8),
            TextFormField(
              key: const Key('login-clave'),
              controller: _clave,
              decoration: InputDecoration(
                suffixIcon: Padding(
                  padding: const EdgeInsets.all(3),
                  child: IconButton(
                    style: IconButton.styleFrom(
                      backgroundColor: AppColors.superficie,
                      foregroundColor: AppColors.petroleo,
                      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(13))),
                    ),
                    icon: Icon(_verClave ? Icons.visibility_off_outlined : Icons.visibility_outlined, size: 20),
                    tooltip: _verClave ? 'Ocultar clave' : 'Mostrar clave',
                    onPressed: () => setState(() => _verClave = !_verClave),
                  ),
                ),
              ),
              obscureText: !_verClave,
              autofillHints: const [AutofillHints.password],
              textInputAction: TextInputAction.done,
              onFieldSubmitted: (_) => _ingresar(),
              validator: (v) => v == null || v.isEmpty ? 'Ingresa tu clave' : null,
            ),
            if (_error != null) ...[
              const SizedBox(height: 14),
              _AvisoError(mensaje: _error!),
            ],
            const SizedBox(height: 20),
            FilledButton(
              style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(54)),
              onPressed: _enviando ? null : _ingresar,
              child: _enviando
                  ? const SizedBox.square(
                      dimension: 22,
                      child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white),
                    )
                  : const Text('Ingresar', style: TextStyle(fontSize: 17)),
            ),
            if (usarFakes) ...[
              const SizedBox(height: 22),
              const Row(
                children: [
                  Expanded(child: Divider(color: AppColors.divisor)),
                  Padding(
                    padding: EdgeInsets.symmetric(horizontal: 10),
                    child: Text(
                      'Acceso rápido de demo',
                      style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.textoSuave),
                    ),
                  ),
                  Expanded(child: Divider(color: AppColors.divisor)),
                ],
              ),
              const SizedBox(height: 14),
              Row(
                children: [
                  for (final (i, acceso) in _accesosDemo.indexed) ...[
                    if (i > 0) const SizedBox(width: 10),
                    Expanded(
                      child: _TarjetaDemo(
                        titulo: acceso.titulo,
                        detalle: acceso.detalle,
                        icono: acceso.icono,
                        fondo: acceso.fondo,
                        onTap: _enviando ? null : () => _entrarComo(acceso.email),
                      ),
                    ),
                  ],
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}

// Bloque superior: degradado, burbujas, sol arena, logo, nombre y bajada,
// cerrado por tres ondas que lo funden con el fondo del formulario.
class _Heroe extends StatelessWidget {
  const _Heroe({required this.alto, required this.onDiagnostico});

  final double alto;
  final VoidCallback onDiagnostico;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: alto,
      child: DecoratedBox(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: AppColors.degradado,
            stops: [0, 0.62, 1],
          ),
        ),
        child: Stack(
          clipBehavior: Clip.hardEdge,
          children: [
            Positioned(left: -60, top: -50, child: _anillo(200, 0.22)),
            Positioned(
              right: -30,
              top: 60,
              child: Container(
                width: 110,
                height: 110,
                decoration: BoxDecoration(shape: BoxShape.circle, color: AppColors.aqua.withValues(alpha: 0.12)),
              ),
            ),
            Positioned(left: 44, top: alto * 0.41, child: _anillo(16, 0.7)),
            // Más bajo, chico y a la derecha que en el canvas (bottom 58, 150 px): ahí tapaba el eslogan
            // y el texto claro sobre arena no se leía.
            const Positioned(right: 10, bottom: 34, child: SolArena(tamano: 112)),
            const Positioned(
                left: 0,
                right: 0,
                bottom: 0,
                child: OndasLaguna(alto: 120, capas: [
                  AppColors.aqua,
                  AppColors.turquesaClaro,
                  AppColors.fondo,
                ])),
            SafeArea(
              bottom: false,
              child: Align(
                alignment: Alignment.topRight,
                child: IconButton(
                  icon: const Icon(Icons.wifi_tethering_rounded, color: Colors.white70),
                  tooltip: 'Diagnóstico de conexión',
                  onPressed: onDiagnostico,
                ),
              ),
            ),
            // En pantallas bajas el bloque se achica en vez de desbordar.
            Positioned.fill(
              top: alto * 0.14,
              bottom: 28,
              child: FittedBox(
                fit: BoxFit.scaleDown,
                alignment: Alignment.topCenter,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 96,
                      height: 96,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(30),
                        color: AppColors.aqua.withValues(alpha: 0.12),
                        border: Border.all(color: AppColors.aqua.withValues(alpha: 0.35)),
                        boxShadow: const [
                          BoxShadow(color: Color(0x66000000), blurRadius: 40, offset: Offset(0, 20), spreadRadius: -20)
                        ],
                      ),
                      alignment: Alignment.center,
                      child: const LogoCotizapp(tamano: 72),
                    ),
                    const SizedBox(height: 18),
                    const NombreCotizapp(tamano: 40),
                    const SizedBox(height: 12),
                    const SizedBox(
                      width: 260,
                      child: Text(
                        'Compara, cotiza y compra tus insumos al mejor precio.',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                            fontSize: 16, height: 1.45, fontWeight: FontWeight.w500, color: AppColors.textoSobreOscuro),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _anillo(double tamano, double opacidad) => Container(
        width: tamano,
        height: tamano,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          border: Border.all(color: AppColors.aqua.withValues(alpha: opacidad), width: 2),
        ),
      );
}

class _AvisoError extends StatelessWidget {
  const _AvisoError({required this.mensaje});

  final String mensaje;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(color: AppColors.alertaFondo, borderRadius: BorderRadius.circular(16)),
      child: Row(
        children: [
          const Icon(Icons.info_outline_rounded, color: AppColors.alerta, size: 20),
          const SizedBox(width: 10),
          Expanded(
            child: Text(mensaje, style: const TextStyle(color: AppColors.alerta, fontWeight: FontWeight.w600)),
          ),
        ],
      ),
    );
  }
}

class _TarjetaDemo extends StatelessWidget {
  const _TarjetaDemo({
    required this.titulo,
    required this.detalle,
    required this.icono,
    required this.fondo,
    this.onTap,
  });

  final String titulo;
  final String detalle;
  final IconData icono;
  final Color fondo;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: fondo,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 62),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            child: Row(
              children: [
                CircleAvatar(
                    radius: 17, backgroundColor: AppColors.petroleo, child: Icon(icono, size: 18, color: fondo)),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(titulo,
                          style: const TextStyle(color: AppColors.petroleo, fontSize: 14, fontWeight: FontWeight.w800)),
                      Text(
                        detalle,
                        style: const TextStyle(color: AppColors.petroleo, fontSize: 13, fontWeight: FontWeight.w500),
                        overflow: TextOverflow.ellipsis,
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
