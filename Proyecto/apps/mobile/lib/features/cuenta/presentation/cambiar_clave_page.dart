import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/error/failure.dart';
import '../../../core/format/politica_clave.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/campo_clave.dart';
import 'cuenta_providers.dart';
import 'mensajes_cuenta.dart';

// Cambiar contraseña con la sesión abierta (POST /cuenta/contrasena). La
// nueva tiene que cumplir la política (indicador en vivo); la sesión sigue
// abierta después del cambio.
class CambiarClavePage extends ConsumerStatefulWidget {
  const CambiarClavePage({super.key});

  @override
  ConsumerState<CambiarClavePage> createState() => _CambiarClavePageState();
}

class _CambiarClavePageState extends ConsumerState<CambiarClavePage> {
  final _formKey = GlobalKey<FormState>();
  final _actual = TextEditingController();
  final _nueva = TextEditingController();
  final _repetir = TextEditingController();
  bool _guardando = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [_actual, _nueva, _repetir]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _guardar() async {
    if (_guardando || !_formKey.currentState!.validate()) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _guardando = true;
      _error = null;
    });
    final mensajero = ScaffoldMessenger.of(context);
    try {
      await ref.read(cuentaRepositoryProvider).cambiarClave(actual: _actual.text, nueva: _nueva.text);
      if (!mounted) return;
      mensajero.showSnackBar(const SnackBar(content: Text('Tu contraseña se cambió.')));
      context.pop();
    } on Failure catch (f) {
      if (mounted) setState(() => _error = mensajeCuenta(f));
    } finally {
      if (mounted) setState(() => _guardando = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    const etiqueta = TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: AppColors.texto);
    return Scaffold(
      appBar: AppBar(title: const Text('Cambiar contraseña')),
      body: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
          children: [
            const Text('Contraseña actual', style: etiqueta),
            const SizedBox(height: 8),
            CampoClave(
              key: const Key('clave-actual'),
              controller: _actual,
              textInputAction: TextInputAction.next,
              validator: (v) => v == null || v.isEmpty ? 'Ingresa tu contraseña actual' : null,
            ),
            const SizedBox(height: 18),
            const Text('Contraseña nueva', style: etiqueta),
            const SizedBox(height: 8),
            CampoClave(
              key: const Key('clave-nueva'),
              controller: _nueva,
              autofillHints: const [AutofillHints.newPassword],
              textInputAction: TextInputAction.next,
              validator: validarClaveNueva,
            ),
            const SizedBox(height: 10),
            IndicadorPoliticaClave(controller: _nueva),
            const SizedBox(height: 18),
            const Text('Repite la contraseña nueva', style: etiqueta),
            const SizedBox(height: 8),
            CampoClave(
              key: const Key('clave-repetir'),
              controller: _repetir,
              autofillHints: const [AutofillHints.newPassword],
              onFieldSubmitted: (_) => _guardar(),
              validator: (v) => v != _nueva.text ? 'Las contraseñas no coinciden' : null,
            ),
            if (_error != null) ...[
              const SizedBox(height: 16),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                decoration: BoxDecoration(color: AppColors.alertaFondo, borderRadius: BorderRadius.circular(16)),
                child: Text(_error!, style: const TextStyle(color: AppColors.alerta, fontWeight: FontWeight.w600)),
              ),
            ],
            const SizedBox(height: 24),
            FilledButton(
              onPressed: _guardando ? null : _guardar,
              child: _guardando
                  ? const SizedBox.square(
                      dimension: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                  : const Text('Guardar contraseña'),
            ),
          ],
        ),
      ),
    );
  }
}
