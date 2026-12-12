import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/error/failure.dart';
import '../../../core/format/rut.dart';
import '../../../core/format/telefono.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/estado_views.dart';
import '../../auth/presentation/sesion_controller.dart';
import '../domain/perfil_cuenta.dart';
import 'cuenta_providers.dart';
import 'mensajes_cuenta.dart';

// "Mi perfil" (GET/PATCH /cuenta/perfil): ver y editar los datos personales
// y, si es comprador, los de su empresa (los de la factura). El correo no se
// edita (es el usuario de ingreso). La dirección principal se muestra: se
// cambia al pagar, en el checkout.
class MiPerfilPage extends ConsumerWidget {
  const MiPerfilPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final perfil = ref.watch(perfilCuentaProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Mi perfil')),
      body: AsyncValueView(
        value: perfil,
        onReintentar: () => ref.invalidate(perfilCuentaProvider),
        data: (p) => _Formulario(perfil: p),
      ),
    );
  }
}

class _Formulario extends ConsumerStatefulWidget {
  const _Formulario({required this.perfil});

  final PerfilCuenta perfil;

  @override
  ConsumerState<_Formulario> createState() => _FormularioState();
}

class _FormularioState extends ConsumerState<_Formulario> {
  final _formKey = GlobalKey<FormState>();
  late final _nombre = TextEditingController(text: widget.perfil.usuario.nombre);
  late final _telefono = TextEditingController(text: telefonoParaCampo(widget.perfil.usuario.telefono));
  late final _razonSocial = TextEditingController(text: widget.perfil.organizacion.razonSocial);
  late final _rutEmpresa =
      TextEditingController(text: widget.perfil.organizacion.rut == null ? '' : formatearRut(widget.perfil.organizacion.rut!));
  late final _fantasia = TextEditingController(text: widget.perfil.organizacion.nombreFantasia ?? '');
  late final _giro = TextEditingController(text: widget.perfil.organizacion.giro ?? '');
  late final _telefonoEmpresa = TextEditingController(text: telefonoParaCampo(widget.perfil.organizacion.telefono));
  bool _guardando = false;
  String? _error;

  List<TextEditingController> get _controles =>
      [_nombre, _telefono, _razonSocial, _rutEmpresa, _fantasia, _giro, _telefonoEmpresa];

  @override
  void dispose() {
    for (final c in _controles) {
      c.dispose();
    }
    super.dispose();
  }

  String? _opcional(TextEditingController c) => c.text.trim().isEmpty ? null : c.text.trim();

  Future<void> _guardar() async {
    if (_guardando || !_formKey.currentState!.validate()) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _guardando = true;
      _error = null;
    });
    final mensajero = ScaffoldMessenger.of(context);
    final org = widget.perfil.organizacion;
    final cambios = CambiosPerfil(
      nombre: _nombre.text.trim(),
      telefono: _telefono.text.trim().isEmpty ? null : normalizarTelefono(_telefono.text),
      empresa: !org.editable
          ? null
          : CambiosEmpresa(
              razonSocial: _razonSocial.text.trim(),
              rut: normalizarRut(_rutEmpresa.text)!,
              nombreFantasia: _opcional(_fantasia),
              giro: _opcional(_giro),
              telefono: _telefonoEmpresa.text.trim().isEmpty ? null : normalizarTelefono(_telefonoEmpresa.text),
            ),
    );
    try {
      final nuevo = await ref.read(cuentaRepositoryProvider).actualizarPerfil(cambios);
      ref.read(sesionProvider.notifier).renombrar(nuevo.usuario.nombre);
      ref.invalidate(perfilCuentaProvider);
      mensajero.showSnackBar(const SnackBar(content: Text('Tus datos se guardaron.')));
    } on Failure catch (f) {
      if (mounted) setState(() => _error = mensajeCuenta(f));
    } finally {
      if (mounted) setState(() => _guardando = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.perfil;
    final org = p.organizacion;
    final textTheme = Theme.of(context).textTheme;
    return Form(
      key: _formKey,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
        children: [
          _Seccion(titulo: 'Tus datos', children: [
            TextFormField(
              key: const Key('perfil-nombre'),
              controller: _nombre,
              enabled: !_guardando,
              decoration: const InputDecoration(labelText: 'Nombre y apellido'),
              textCapitalization: TextCapitalization.words,
              validator: (v) => (v == null || v.trim().isEmpty) ? 'Ingresa tu nombre' : null,
            ),
            const SizedBox(height: 12),
            TextFormField(
              initialValue: p.usuario.email,
              enabled: false,
              decoration: const InputDecoration(
                labelText: 'Correo',
                helperText: 'Es tu usuario para ingresar; no se puede cambiar.',
              ),
            ),
            const SizedBox(height: 12),
            _CampoTelefono(
              key: const Key('perfil-telefono'),
              controller: _telefono,
              enabled: !_guardando,
              etiqueta: 'Teléfono (opcional)',
            ),
          ]),
          const SizedBox(height: 16),
          _Seccion(
            titulo: org.tipo == 'cliente' ? 'Tu empresa' : 'Empresa',
            subtitulo: org.editable
                ? 'Estos datos van en tus facturas.'
                : 'Los datos de la empresa del distribuidor se editan en el panel web.',
            children: org.editable
                ? [
                    TextFormField(
                      key: const Key('perfil-razon-social'),
                      controller: _razonSocial,
                      enabled: !_guardando,
                      decoration: const InputDecoration(labelText: 'Razón social'),
                      validator: (v) => (v == null || v.trim().isEmpty) ? 'Ingresa la razón social' : null,
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      key: const Key('perfil-rut-empresa'),
                      controller: _rutEmpresa,
                      enabled: !_guardando,
                      decoration: const InputDecoration(labelText: 'RUT de la empresa', hintText: '76.086.428-5'),
                      keyboardType: TextInputType.visiblePassword,
                      autocorrect: false,
                      inputFormatters: const [RutInputFormatter()],
                      validator: validarRut,
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _fantasia,
                      enabled: !_guardando,
                      decoration: const InputDecoration(labelText: 'Nombre de fantasía (opcional)'),
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _giro,
                      enabled: !_guardando,
                      decoration: const InputDecoration(labelText: 'Giro (opcional)'),
                    ),
                    const SizedBox(height: 12),
                    _CampoTelefono(
                      controller: _telefonoEmpresa,
                      enabled: !_guardando,
                      etiqueta: 'Teléfono de la empresa (opcional)',
                    ),
                  ]
                : [
                    _Dato(etiqueta: 'Razón social', valor: org.razonSocial),
                    if (org.rut != null) _Dato(etiqueta: 'RUT', valor: formatearRut(org.rut!)),
                    if (org.nombreFantasia != null) _Dato(etiqueta: 'Nombre de fantasía', valor: org.nombreFantasia!),
                    if (org.giro != null) _Dato(etiqueta: 'Giro', valor: org.giro!),
                    if (org.telefono != null) _Dato(etiqueta: 'Teléfono', valor: org.telefono!),
                  ],
          ),
          if (p.direccion case final d?) ...[
            const SizedBox(height: 16),
            _Seccion(
              titulo: 'Dirección principal',
              subtitulo: 'Para despachar a otra dirección, cámbiala al pagar.',
              children: [
                Text(d.texto, style: textTheme.bodyLarge),
                if (d.region != null)
                  Text(d.region!, style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave)),
              ],
            ),
          ],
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
                : const Text('Guardar cambios'),
          ),
        ],
      ),
    );
  }
}

// Teléfono chileno: "+56" fijo y los 9 dígitos agrupados mientras se escriben.
class _CampoTelefono extends StatelessWidget {
  const _CampoTelefono({super.key, required this.controller, required this.etiqueta, this.enabled = true});

  final TextEditingController controller;
  final String etiqueta;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    return TextFormField(
      controller: controller,
      enabled: enabled,
      decoration: InputDecoration(labelText: etiqueta, prefixText: '+56 ', hintText: '9 1234 5678'),
      keyboardType: TextInputType.phone,
      autofillHints: const [AutofillHints.telephoneNumberNational],
      inputFormatters: const [TelefonoInputFormatter()],
      validator: validarTelefono,
    );
  }
}

class _Seccion extends StatelessWidget {
  const _Seccion({required this.titulo, required this.children, this.subtitulo});

  final String titulo;
  final String? subtitulo;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(titulo, style: textTheme.titleMedium),
            if (subtitulo != null) ...[
              const SizedBox(height: 2),
              Text(subtitulo!, style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave)),
            ],
            const SizedBox(height: 14),
            ...children,
          ],
        ),
      ),
    );
  }
}

class _Dato extends StatelessWidget {
  const _Dato({required this.etiqueta, required this.valor});

  final String etiqueta;
  final String valor;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(etiqueta, style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave)),
          Text(valor, style: textTheme.bodyLarge),
        ],
      ),
    );
  }
}
