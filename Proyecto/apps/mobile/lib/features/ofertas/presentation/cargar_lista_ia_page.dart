import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/format/formatos.dart';
import '../../../core/router/rutas.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/cargando.dart';
import '../domain/lista_ia.dart';
import 'lista_ia_providers.dart';

// Cargar la lista de precios con IA (KAN-236 en la web; en la app desde el
// 2026-12-12). Se abre desde "Cargar lista con IA" de Mis ofertas, que
// primero pregunta de dónde sale la lista (abrirCargaListaIA).

// Opciones de "Cargar lista con IA": sacar foto, galería, PDF o pegar texto.
// Si elige un archivo y no cancela, abre la pantalla con ese archivo.
Future<void> abrirCargaListaIA(BuildContext context, WidgetRef ref) async {
  final fuente = await showModalBottomSheet<FuenteListaIA>(
    context: context,
    showDragHandle: true,
    isScrollControlled: true,
    builder: (context) => const _OpcionesListaIA(),
  );
  if (fuente == null || !context.mounted) return;
  if (fuente == FuenteListaIA.texto) {
    await context.push(Rutas.proveedorListaIA, extra: const TextoListaIA(''));
    return;
  }
  final archivo = await _elegir(context, ref, fuente);
  if (archivo == null || !context.mounted) return;
  await context.push(Rutas.proveedorListaIA, extra: archivo);
}

Future<ArchivoListaIA?> _elegir(BuildContext context, WidgetRef ref, FuenteListaIA fuente) async {
  final mensajero = ScaffoldMessenger.of(context);
  try {
    return await ref.read(selectorArchivoListaIAProvider).elegir(fuente);
  } on SeleccionArchivoFallida catch (e) {
    mensajero.showSnackBar(SnackBar(content: Text(e.mensaje)));
    return null;
  }
}

typedef _Opcion = ({FuenteListaIA fuente, IconData icono, String titulo, String detalle});

const _opciones = <_Opcion>[
  (
    fuente: FuenteListaIA.camara,
    icono: Icons.photo_camera_outlined,
    titulo: 'Sacar foto',
    detalle: 'A tu lista impresa o en pantalla'
  ),
  (
    fuente: FuenteListaIA.galeria,
    icono: Icons.photo_library_outlined,
    titulo: 'Elegir de la galería',
    detalle: 'Una foto que ya tienes'
  ),
  (fuente: FuenteListaIA.pdf, icono: Icons.picture_as_pdf_outlined, titulo: 'Elegir PDF', detalle: 'Tu lista en PDF'),
  (
    fuente: FuenteListaIA.texto,
    icono: Icons.content_paste_rounded,
    titulo: 'Pegar texto',
    detalle: 'Copiada de un correo o una planilla'
  ),
];

class _OpcionesListaIA extends StatelessWidget {
  const _OpcionesListaIA();

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(8, 0, 8, 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Text('Cargar lista con IA', style: textTheme.titleMedium),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
              child: Text(
                'La IA lee cada producto con su precio por caja. Antes de guardar, revisas lo que leyó.',
                style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
              ),
            ),
            for (final o in _opciones)
              ListTile(
                key: Key('lista-ia-${o.fuente.name}'),
                leading: Icon(o.icono, color: AppColors.turquesa),
                title: Text(o.titulo),
                subtitle: Text(o.detalle),
                onTap: () => Navigator.of(context).pop(o.fuente),
              ),
          ],
        ),
      ),
    );
  }
}

class CargarListaIAPage extends ConsumerStatefulWidget {
  const CargarListaIAPage({super.key, this.inicial});

  // La foto o el PDF ya elegido, o TextoListaIA para pegar el texto. null:
  // la pantalla muestra las opciones.
  final EntradaListaIA? inicial;

  @override
  ConsumerState<CargarListaIAPage> createState() => _CargarListaIAPageState();
}

class _CargarListaIAPageState extends ConsumerState<CargarListaIAPage> {
  final _texto = TextEditingController();

  @override
  void dispose() {
    _texto.dispose();
    super.dispose();
  }

  CargaListaIAController get _controller => ref.read(cargaListaIAProvider(widget.inicial).notifier);

  Future<void> _cambiar(FuenteListaIA fuente) async {
    if (fuente == FuenteListaIA.texto) {
      _controller.usarTexto();
      return;
    }
    final archivo = await _elegir(context, ref, fuente);
    if (archivo != null && mounted) _controller.usarArchivo(archivo);
  }

  @override
  Widget build(BuildContext context) {
    final estado = ref.watch(cargaListaIAProvider(widget.inicial));
    return Scaffold(
      appBar: AppBar(title: const Text('Cargar lista con IA')),
      body: switch (estado.fase) {
        // Una sola carga en la pantalla mientras la IA lee.
        FaseListaIA.leyendo => const Center(
            child: Padding(
              padding: EdgeInsets.all(24),
              child: CargandoCotizapp(texto: 'Leyendo tu lista con IA…\nPuede tardar hasta un minuto.'),
            ),
          ),
        FaseListaIA.eligiendo => _Elegir(
            estado: estado,
            texto: _texto,
            onCambiar: _cambiar,
            onLeer: () => _controller.leer(texto: _texto.text),
          ),
        FaseListaIA.revisando || FaseListaIA.aplicando => _Revisar(estado: estado, controller: _controller),
        FaseListaIA.aplicada => _Aplicada(
            estado: estado,
            onOtra: () {
              _texto.clear();
              _controller.reiniciar();
            },
          ),
      },
      bottomNavigationBar: switch (estado.fase) {
        FaseListaIA.revisando || FaseListaIA.aplicando => _BarraAplicar(estado: estado, controller: _controller),
        _ => null,
      },
    );
  }
}

// ---------------------------------------------------------------- elegir

class _Elegir extends StatelessWidget {
  const _Elegir({required this.estado, required this.texto, required this.onCambiar, required this.onLeer});

  final EstadoListaIA estado;
  final TextEditingController texto;
  final void Function(FuenteListaIA) onCambiar;
  final VoidCallback onLeer;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    final archivo = estado.archivo;
    final hayLista = estado.modoTexto || archivo != null;
    return ListView(
      key: const Key('lista-ia-elegir'),
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      children: [
        // Sin lista elegida, primero cómo funciona; con lista, primero la
        // lista y el botón (que en un teléfono chico no quede bajo el pliegue).
        if (!hayLista) ...[const _Pasos(), const SizedBox(height: 8)],
        if (archivo != null) _VistaArchivo(archivo: archivo),
        if (estado.modoTexto)
          ValueListenableBuilder(
            valueListenable: texto,
            builder: (context, _, __) => TextField(
              key: const Key('lista-ia-texto'),
              controller: texto,
              minLines: 5,
              maxLines: 10,
              keyboardType: TextInputType.multiline,
              decoration: const InputDecoration(
                labelText: 'Texto de la lista',
                hintText: 'Producto | Marca | Formato | Precio caja | Unidades | Stock',
                alignLabelWithHint: true,
              ),
            ),
          ),
        if (estado.error case final e?) ...[
          const SizedBox(height: 12),
          _Aviso(mensaje: e, error: true),
        ],
        if (hayLista) ...[
          const SizedBox(height: 16),
          ValueListenableBuilder(
            valueListenable: texto,
            builder: (context, valor, _) {
              final listo = estado.modoTexto
                  ? valor.text.trim().isNotEmpty
                  : archivo != null && archivo.tamano <= maxBytesListaIA;
              return FilledButton.icon(
                key: const Key('lista-ia-leer'),
                onPressed: listo ? onLeer : null,
                icon: const Icon(Icons.auto_awesome_outlined),
                label: const Text('Leer con IA y simular'),
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
              );
            },
          ),
          const SizedBox(height: 8),
          Text(
            'Todavía no se guarda nada: primero revisas lo que leyó la IA.',
            style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
            textAlign: TextAlign.center,
          ),
        ],
        if (hayLista) ...[const SizedBox(height: 20), const _Pasos()],
        const SizedBox(height: 20),
        Text(hayLista ? 'Usar otra lista' : '¿De dónde sacamos tu lista?', style: textTheme.titleSmall),
        const SizedBox(height: 4),
        Card(
          child: Column(
            children: [
              for (final o in _opciones)
                ListTile(
                  key: Key('lista-ia-cambiar-${o.fuente.name}'),
                  leading: Icon(o.icono, color: AppColors.turquesa),
                  title: Text(o.titulo),
                  dense: true,
                  onTap: () => onCambiar(o.fuente),
                ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Text(
          'El archivo no se guarda: se lee una vez para esta carga y se descarta.',
          style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
        ),
      ],
    );
  }
}

class _Pasos extends StatelessWidget {
  const _Pasos();

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    Widget paso(int n, String texto) => Padding(
          padding: const EdgeInsets.only(bottom: 6),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              CircleAvatar(
                radius: 11,
                backgroundColor: AppColors.superficie,
                child: Text('$n', style: textTheme.labelSmall?.copyWith(color: AppColors.petroleo)),
              ),
              const SizedBox(width: 10),
              Expanded(child: Text(texto, style: textTheme.bodySmall)),
            ],
          ),
        );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        paso(1, 'Sube tu lista como la tienes: una foto, un PDF o el texto.'),
        paso(2,
            'La IA lee cada producto con su precio por caja y lo asocia al catálogo de Cotizapp, con una confianza.'),
        paso(3, 'Revisa, desmarca lo que no quieras y aplica. Valen las mismas reglas que al importar desde Excel.'),
      ],
    );
  }
}

class _VistaArchivo extends StatelessWidget {
  const _VistaArchivo({required this.archivo});

  final ArchivoListaIA archivo;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    final kb = (archivo.tamano / 1024).ceil();
    final tamano =
        kb >= 1024 ? '${(kb / 1024).toStringAsFixed(1).replaceAll('.', ',')} MB' : '${formatearEntero(kb)} KB';
    return Card(
      key: const Key('lista-ia-archivo'),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Row(
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(10),
              child: Container(
                width: 72,
                height: 72,
                color: AppColors.superficie,
                child: archivo.tipo.esImagen
                    ? Image.memory(archivo.bytes,
                        fit: BoxFit.cover,
                        cacheWidth: 216,
                        errorBuilder: (_, __, ___) => const Icon(Icons.image_outlined, color: AppColors.turquesa))
                    : const Icon(Icons.picture_as_pdf_outlined, size: 36, color: AppColors.turquesa),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(archivo.tipo.esImagen ? 'Foto de la lista' : 'Lista en PDF', style: textTheme.titleSmall),
                  Text(archivo.nombre,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave)),
                  Text(tamano, style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// --------------------------------------------------------------- revisar

class _Revisar extends StatelessWidget {
  const _Revisar({required this.estado, required this.controller});

  final EstadoListaIA estado;
  final CargaListaIAController controller;

  @override
  Widget build(BuildContext context) {
    final r = estado.simulacion!;
    final textTheme = Theme.of(context).textTheme;
    final aplicables = estado.aplicables;
    final todas = estado.seleccionadas.length == aplicables.length;
    return ListView(
      key: const Key('lista-ia-revision'),
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      children: [
        const _Aviso(mensaje: 'Simulación: todavía no se guardó nada. Revisa cada fila y desmarca lo que no quieras.'),
        if (estado.error case final e?) ...[
          const SizedBox(height: 8),
          _Aviso(mensaje: e, error: true),
        ],
        const SizedBox(height: 12),
        _Resumen(resultado: r, simulacion: true),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: Text(
                aplicables.isEmpty
                    ? 'No hay nada que guardar.'
                    : 'Las de confianza baja quedan sin marcar: revísalas antes.',
                style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
              ),
            ),
            if (aplicables.isNotEmpty)
              TextButton(
                onPressed: estado.fase == FaseListaIA.aplicando ? null : () => controller.marcarTodas(!todas),
                child: Text(todas ? 'Desmarcar todas' : 'Marcar todas'),
              ),
          ],
        ),
        const SizedBox(height: 4),
        for (final f in r.filas) ...[
          FilaListaIACard(
            key: ValueKey('lista-ia-fila-${f.fila}'),
            fila: f,
            simulacion: true,
            marcada: estado.marcadas.contains(f.fila),
            onAlternar: f.aplicable && estado.fase == FaseListaIA.revisando ? () => controller.alternar(f.fila) : null,
          ),
          const SizedBox(height: 8),
        ],
        // "falso" = IA_EXTRACTOR=falso o el modo fake de la app (sin IA real).
        if (r.modelo case final m?)
          Text(m == 'falso' ? 'Leída sin IA real (modo de prueba).' : 'Leída con $m.',
              style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave)),
      ],
    );
  }
}

class _BarraAplicar extends StatelessWidget {
  const _BarraAplicar({required this.estado, required this.controller});

  final EstadoListaIA estado;
  final CargaListaIAController controller;

  @override
  Widget build(BuildContext context) {
    final n = estado.seleccionadas.length;
    final aplicando = estado.fase == FaseListaIA.aplicando;
    return DecoratedBox(
      decoration: const BoxDecoration(
        color: Colors.white,
        border: Border(top: BorderSide(color: AppColors.borde)),
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
          child: FilledButton.icon(
            key: const Key('lista-ia-aplicar'),
            onPressed: estado.puedeAplicar ? controller.aplicar : null,
            icon: aplicando
                ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                : const Icon(Icons.check_rounded),
            label: Text(aplicando ? 'Aplicando…' : 'Aplicar $n ${n == 1 ? 'fila' : 'filas'}'),
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
          ),
        ),
      ),
    );
  }
}

// -------------------------------------------------------------- aplicada

class _Aplicada extends StatelessWidget {
  const _Aplicada({required this.estado, required this.onOtra});

  final EstadoListaIA estado;
  final VoidCallback onOtra;

  @override
  Widget build(BuildContext context) {
    final r = estado.aplicado!;
    final textTheme = Theme.of(context).textTheme;
    final omitidas = estado.omitidas;
    return ListView(
      key: const Key('lista-ia-aplicada'),
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      children: [
        _Aviso(
          exito: true,
          mensaje: 'Lista aplicada: ${_n(r.resumen.creadas, 'oferta creada', 'ofertas creadas')} y '
              '${_n(r.resumen.actualizadas, 'actualizada', 'actualizadas')}.'
              '${omitidas > 0 ? ' ${_n(omitidas, 'fila omitida', 'filas omitidas')}.' : ''}'
              '${r.resumen.errores > 0 ? ' ${_n(r.resumen.errores, 'fila con error no se guardó', 'filas con error no se guardaron')}.' : ''}',
        ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            _Cifra(
                valor: r.resumen.creadas,
                etiqueta: r.resumen.creadas == 1 ? 'creada' : 'creadas',
                color: AppColors.turquesa),
            _Cifra(
                valor: r.resumen.actualizadas,
                etiqueta: r.resumen.actualizadas == 1 ? 'actualizada' : 'actualizadas',
                color: AppColors.petroleo),
            _Cifra(valor: omitidas, etiqueta: omitidas == 1 ? 'omitida' : 'omitidas', color: AppColors.textoSuave),
            if (r.resumen.errores > 0) _Cifra(valor: r.resumen.errores, etiqueta: 'con error', color: AppColors.alerta),
          ],
        ),
        const SizedBox(height: 16),
        FilledButton.icon(
          key: const Key('lista-ia-ver-ofertas'),
          onPressed: () => context.canPop() ? context.pop() : context.go(Rutas.proveedorOfertas),
          icon: const Icon(Icons.sell_outlined),
          label: const Text('Ver mis ofertas'),
          style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
        ),
        const SizedBox(height: 8),
        OutlinedButton.icon(
          key: const Key('lista-ia-otra'),
          onPressed: onOtra,
          icon: const Icon(Icons.refresh_rounded),
          label: const Text('Cargar otra lista'),
          style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(48)),
        ),
        const SizedBox(height: 16),
        Text('Lo que se guardó', style: textTheme.titleSmall),
        const SizedBox(height: 8),
        for (final f in r.filas) ...[
          FilaListaIACard(key: ValueKey('lista-ia-aplicada-${f.fila}'), fila: f, simulacion: false),
          const SizedBox(height: 8),
        ],
      ],
    );
  }
}

String _n(int n, String uno, String varios) => '$n ${n == 1 ? uno : varios}';

// --------------------------------------------------------------- widgets

class _Resumen extends StatelessWidget {
  const _Resumen({required this.resultado, required this.simulacion});

  final ResultadoImportacionIA resultado;
  final bool simulacion;

  @override
  Widget build(BuildContext context) {
    final r = resultado.resumen;
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        _Cifra(valor: r.creadas, etiqueta: 'por crear', color: AppColors.turquesa),
        _Cifra(valor: r.actualizadas, etiqueta: 'por actualizar', color: AppColors.petroleo),
        _Cifra(valor: r.sinCambios, etiqueta: 'sin cambios', color: AppColors.textoSuave),
        if (r.errores > 0) _Cifra(valor: r.errores, etiqueta: 'con error', color: AppColors.alerta),
        if (r.noEncontradas > 0)
          _Cifra(
              valor: r.noEncontradas,
              etiqueta: r.noEncontradas == 1 ? 'no encontrada' : 'no encontradas',
              color: AppColors.aviso),
      ],
    );
  }
}

class _Cifra extends StatelessWidget {
  const _Cifra({required this.valor, required this.etiqueta, required this.color});

  final int valor;
  final String etiqueta;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      decoration: BoxDecoration(color: color.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(20)),
      child: Text.rich(
        TextSpan(children: [
          TextSpan(text: '$valor ', style: TextStyle(color: color, fontWeight: FontWeight.w800)),
          TextSpan(text: etiqueta, style: TextStyle(color: color)),
        ]),
      ),
    );
  }
}

class _Aviso extends StatelessWidget {
  const _Aviso({required this.mensaje, this.error = false, this.exito = false});

  final String mensaje;
  final bool error;
  final bool exito;

  @override
  Widget build(BuildContext context) {
    final (color, fondo, icono) = error
        ? (AppColors.alerta, AppColors.alertaFondo, Icons.error_outline_rounded)
        : exito
            ? (AppColors.exito, AppColors.exito.withValues(alpha: 0.1), Icons.check_circle_outline_rounded)
            : (AppColors.petroleo, AppColors.arenaClara, Icons.info_outline_rounded);
    return Semantics(
      liveRegion: true,
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: fondo, borderRadius: BorderRadius.circular(14)),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(icono, color: color, size: 20),
            const SizedBox(width: 8),
            Expanded(child: Text(mensaje, style: TextStyle(color: color))),
          ],
        ),
      ),
    );
  }
}

// Una fila de la lista: lo que leyó la IA, el producto del catálogo con su
// confianza (color, ícono y texto), qué pasa con la oferta y el detalle.
class FilaListaIACard extends StatelessWidget {
  const FilaListaIACard(
      {super.key, required this.fila, required this.simulacion, this.marcada = false, this.onAlternar});

  final FilaImportacionIA fila;
  final bool simulacion;
  final bool marcada;
  // null: no se puede marcar (no aplicable, o aplicando).
  final VoidCallback? onAlternar;

  @override
  Widget build(BuildContext context) {
    final f = fila;
    final e = f.extraida;
    final textTheme = Theme.of(context).textTheme;
    final suave = textTheme.bodySmall?.copyWith(color: AppColors.textoSuave);
    final desmarcada = simulacion && f.aplicable && !marcada;
    final detalle = detalleFilaIA(f);
    return Opacity(
      opacity: desmarcada ? 0.6 : 1,
      child: Card(
        child: InkWell(
          borderRadius: BorderRadius.circular(18),
          onTap: onAlternar,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(4, 10, 12, 12),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (simulacion && f.aplicable)
                  Checkbox(
                    value: marcada,
                    onChanged: onAlternar == null ? null : (_) => onAlternar!(),
                    semanticLabel: 'Aplicar fila ${f.fila}',
                  )
                else
                  const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(child: Text('Fila ${f.fila} · lo que leyó la IA', style: suave)),
                          const SizedBox(width: 8),
                          Flexible(child: EtiquetaAccionIA(accion: f.accion, simulacion: simulacion)),
                        ],
                      ),
                      const SizedBox(height: 2),
                      Text(textoExtraido(e), style: textTheme.titleSmall),
                      Text(datosExtraidos(e), style: suave),
                      const Divider(height: 16),
                      if (f.productoAsociado case final p?) ...[
                        Text(p.nombre, style: textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600)),
                        Text([if (p.formato != null) p.formato!, 'SKU ${p.sku}'].join(' · '), style: suave),
                        if (f.confianza case final c?) ...[
                          const SizedBox(height: 6),
                          ChipConfianzaIA(confianza: c),
                        ],
                      ] else
                        Text('Sin producto parecido en el catálogo', style: suave),
                      if (detalle.isNotEmpty) ...[
                        const SizedBox(height: 6),
                        Text(detalle,
                            style: f.error != null ? textTheme.bodySmall?.copyWith(color: AppColors.alerta) : suave),
                      ],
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

// La confianza nunca va solo en color: ícono y texto ("Confianza alta").
class ChipConfianzaIA extends StatelessWidget {
  const ChipConfianzaIA({super.key, required this.confianza});

  final NivelConfianza confianza;

  static (Color, IconData) estilo(NivelConfianza c) => switch (c) {
        NivelConfianza.alta => (AppColors.exito, Icons.verified_outlined),
        NivelConfianza.media => (AppColors.aviso, Icons.help_outline_rounded),
        NivelConfianza.baja => (AppColors.alerta, Icons.warning_amber_rounded),
      };

  @override
  Widget build(BuildContext context) {
    final (color, icono) = estilo(confianza);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.1),
        border: Border.all(color: color.withValues(alpha: 0.4)),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icono, size: 14, color: color),
          const SizedBox(width: 4),
          // Con la letra grande en un teléfono chico, baja de línea en vez de desbordar.
          Flexible(
            child: Text(confianza.etiqueta, style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w700)),
          ),
        ],
      ),
    );
  }
}

class EtiquetaAccionIA extends StatelessWidget {
  const EtiquetaAccionIA({super.key, required this.accion, required this.simulacion});

  final AccionFilaIA accion;
  final bool simulacion;

  static Color color(AccionFilaIA a) => switch (a) {
        AccionFilaIA.crear => AppColors.turquesa,
        AccionFilaIA.actualizar => AppColors.petroleo,
        AccionFilaIA.sinCambios => AppColors.textoSuave,
        AccionFilaIA.error => AppColors.alerta,
        AccionFilaIA.noEncontrado => AppColors.aviso,
      };

  @override
  Widget build(BuildContext context) {
    final c = color(accion);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: c.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(8)),
      child: Text(simulacion ? accion.enSimulacion : accion.aplicada,
          style: TextStyle(color: c, fontSize: 12, fontWeight: FontWeight.w700)),
    );
  }
}

// "Aceite vegetal maravilla · Belmont · Bidón 5 L"
String textoExtraido(FilaListaExtraida e) => [e.nombre, e.marca, e.formato].whereType<String>().join(' · ');

// "$48.960 la caja · 4 un. · 35 cajas"
String datosExtraidos(FilaListaExtraida e) => [
      '${formatearClp(e.precioCaja)} la caja',
      if (e.unidadesPorCaja != null) '${formatearEntero(e.unidadesPorCaja!)} un.',
      if (e.cajasDisponibles != null) '${formatearEntero(e.cajasDisponibles!)} cajas',
    ].join(' · ');

// Los cambios, la nota de la IA, el aviso, la revisión de precio o el error.
String detalleFilaIA(FilaImportacionIA f) {
  if (f.error != null && f.accion != AccionFilaIA.noEncontrado) return f.error!;
  return [
    for (final c in f.cambios) _primeraMayuscula(c.replaceAll(' -> ', ' → ')),
    if (f.extraida.nota != null) 'IA: ${f.extraida.nota}',
    if (f.aviso != null) f.aviso!,
    if (f.revisionPrecio) 'El precio por unidad supera el tope de la ficha: el equipo de Cotizapp lo revisará',
  ].join(' · ');
}

String _primeraMayuscula(String s) => s.isEmpty ? s : s[0].toUpperCase() + s.substring(1);
