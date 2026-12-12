import 'package:flutter/material.dart';
import '../format/politica_clave.dart';
import '../theme/app_theme.dart';

// Campo de contraseña con el "ojito" para mostrarla u ocultarla. Lo usan
// todos los campos de contraseña de la app (login, cambiar contraseña), así
// el botón se ve y se comporta igual en todas partes.
class CampoClave extends StatefulWidget {
  const CampoClave({
    super.key,
    required this.controller,
    this.hintText,
    this.validator,
    this.autofillHints = const [AutofillHints.password],
    this.textInputAction = TextInputAction.done,
    this.onFieldSubmitted,
    this.onChanged,
    this.enabled = true,
  });

  final TextEditingController controller;
  final String? hintText;
  final FormFieldValidator<String>? validator;
  final Iterable<String>? autofillHints;
  final TextInputAction textInputAction;
  final ValueChanged<String>? onFieldSubmitted;
  final ValueChanged<String>? onChanged;
  final bool enabled;

  @override
  State<CampoClave> createState() => _CampoClaveState();
}

class _CampoClaveState extends State<CampoClave> {
  bool _visible = false;

  @override
  Widget build(BuildContext context) {
    return TextFormField(
      controller: widget.controller,
      enabled: widget.enabled,
      obscureText: !_visible,
      autocorrect: false,
      enableSuggestions: false,
      keyboardType: TextInputType.visiblePassword,
      autofillHints: widget.autofillHints,
      textInputAction: widget.textInputAction,
      onFieldSubmitted: widget.onFieldSubmitted,
      onChanged: widget.onChanged,
      validator: widget.validator,
      decoration: InputDecoration(
        hintText: widget.hintText,
        suffixIcon: Padding(
          padding: const EdgeInsets.all(3),
          child: IconButton(
            style: IconButton.styleFrom(
              backgroundColor: AppColors.superficie,
              foregroundColor: AppColors.petroleo,
              shape: const RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(13))),
            ),
            icon: Icon(_visible ? Icons.visibility_off_outlined : Icons.visibility_outlined, size: 20),
            tooltip: _visible ? 'Ocultar contraseña' : 'Mostrar contraseña',
            onPressed: () => setState(() => _visible = !_visible),
          ),
        ),
      ),
    );
  }
}

// Lista de requisitos de la política de contraseña con un check por cada uno
// que ya se cumple, actualizada mientras se escribe en [controller].
class IndicadorPoliticaClave extends StatelessWidget {
  const IndicadorPoliticaClave({super.key, required this.controller});

  final TextEditingController controller;

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<TextEditingValue>(
      valueListenable: controller,
      builder: (context, valor, _) {
        final clave = valor.text;
        return Semantics(
          container: true,
          label: 'Requisitos de la contraseña',
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (final r in RequisitoClave.values) _Requisito(requisito: r, cumple: r.cumple(clave)),
            ],
          ),
        );
      },
    );
  }
}

class _Requisito extends StatelessWidget {
  const _Requisito({required this.requisito, required this.cumple});

  final RequisitoClave requisito;
  final bool cumple;

  @override
  Widget build(BuildContext context) {
    final color = cumple ? AppColors.exito : AppColors.textoSuave;
    return Padding(
      key: Key('requisito-${requisito.name}-${cumple ? 'ok' : 'falta'}'),
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(
        children: [
          Icon(cumple ? Icons.check_circle_rounded : Icons.radio_button_unchecked_rounded, size: 18, color: color),
          const SizedBox(width: 8),
          Expanded(
            child: Semantics(
              label: '${requisito.texto}: ${cumple ? 'cumple' : 'falta'}',
              excludeSemantics: true,
              child: Text(
                requisito.texto,
                style:
                    TextStyle(fontSize: 13, fontWeight: cumple ? FontWeight.w700 : FontWeight.w600, color: color),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
