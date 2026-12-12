import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/error/failure.dart';
import '../../../core/router/rutas.dart';
import '../../../core/theme/app_theme.dart';
import 'cuenta_providers.dart';
import 'mensajes_cuenta.dart';

final _formatoEmail = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

// "¿Olvidaste tu contraseña?" (contrato "Cuenta y seguridad" del 2026-12-12):
// pide el correo y llama POST /auth/recuperar. La respuesta es siempre la
// misma (exista o no la cuenta), así que el aviso no confirma si el correo
// está registrado. El enlace del correo se abre en el navegador: la página
// de la web fija la contraseña nueva (vence en 30 minutos, un solo uso).
class RecuperarClavePage extends ConsumerStatefulWidget {
  const RecuperarClavePage({super.key, this.email});

  // Correo que ya se había escrito en el login, para no repetirlo.
  final String? email;

  @override
  ConsumerState<RecuperarClavePage> createState() => _RecuperarClavePageState();
}

class _RecuperarClavePageState extends ConsumerState<RecuperarClavePage> {
  final _formKey = GlobalKey<FormState>();
  late final _email = TextEditingController(text: widget.email ?? '');
  bool _enviando = false;
  String? _enviadoA;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  Future<void> _enviar() async {
    if (_enviando || !_formKey.currentState!.validate()) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _enviando = true;
      _error = null;
    });
    try {
      await ref.read(cuentaRepositoryProvider).solicitarRecuperacion(_email.text);
      if (mounted) setState(() => _enviadoA = _email.text.trim());
    } on Failure catch (f) {
      if (mounted) setState(() => _error = mensajeCuenta(f));
    } finally {
      if (mounted) setState(() => _enviando = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: const Text('Recuperar contraseña')),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(24, 8, 24, 24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: _enviadoA != null ? _enviado(textTheme) : _formulario(textTheme),
            ),
          ),
        ),
      ),
    );
  }

  Widget _formulario(TextTheme textTheme) {
    return Form(
      key: _formKey,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'Escribe el correo de tu cuenta y te enviaremos un enlace para crear una contraseña nueva.',
            style: textTheme.bodyLarge,
          ),
          const SizedBox(height: 20),
          const Text('Correo', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          TextFormField(
            key: const Key('recuperar-correo'),
            controller: _email,
            decoration: const InputDecoration(hintText: 'tu@empresa.cl'),
            keyboardType: TextInputType.emailAddress,
            autofillHints: const [AutofillHints.email],
            autocorrect: false,
            textInputAction: TextInputAction.send,
            onFieldSubmitted: (_) => _enviar(),
            validator: (v) {
              if (v == null || v.trim().isEmpty) return 'Ingresa tu correo';
              if (!_formatoEmail.hasMatch(v.trim())) return 'Correo no válido';
              return null;
            },
          ),
          if (_error != null) ...[
            const SizedBox(height: 14),
            Text(_error!, style: const TextStyle(color: AppColors.alerta, fontWeight: FontWeight.w600)),
          ],
          const SizedBox(height: 20),
          FilledButton(
            onPressed: _enviando ? null : _enviar,
            child: _enviando
                ? const SizedBox.square(
                    dimension: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                : const Text('Enviar enlace'),
          ),
        ],
      ),
    );
  }

  Widget _enviado(TextTheme textTheme) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Icon(Icons.mark_email_read_outlined, size: 56, color: AppColors.turquesa),
        const SizedBox(height: 16),
        Text('Revisa tu correo', style: textTheme.titleLarge, textAlign: TextAlign.center),
        const SizedBox(height: 10),
        Text(
          'Si $_enviadoA tiene una cuenta en Cotizapp, te enviamos un enlace para crear una '
          'contraseña nueva. Ábrelo en el navegador del teléfono o del computador: vence en 30 minutos '
          'y sirve una sola vez.',
          style: textTheme.bodyLarge,
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: 8),
        Text(
          'Si no llega en unos minutos, revisa la carpeta de spam.',
          style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: 24),
        FilledButton(onPressed: () => context.go(Rutas.login), child: const Text('Volver a ingresar')),
      ],
    );
  }
}
