import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/format/formatos.dart';
import '../../../core/format/precio_caja.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/estado_views.dart';
import '../domain/oferta_proveedor.dart';
import 'acciones_oferta.dart';
import 'cargar_lista_ia_page.dart';
import 'editar_oferta_sheet.dart';
import 'ofertas_providers.dart';

// Pestaña Ofertas del distribuidor (KAN-229): sus ofertas con precio por caja
// y cupo Cotizapp, filtro por estado y búsqueda. Pausar o reanudar es un
// toque (con confirmación): es lo que usa quien también vende en su local
// cuando se le acaba un producto. Editar cambia el precio por caja y el cupo.
class MisOfertasPage extends ConsumerStatefulWidget {
  const MisOfertasPage({super.key});

  @override
  ConsumerState<MisOfertasPage> createState() => _MisOfertasPageState();
}

class _MisOfertasPageState extends ConsumerState<MisOfertasPage> {
  final _busqueda = TextEditingController();

  @override
  void dispose() {
    _busqueda.dispose();
    super.dispose();
  }

  void _buscar(String texto) {
    setState(() {}); // muestra u oculta el botón de borrar
    ref.read(filtroOfertasProvider.notifier).update((f) => (estado: f.estado, texto: texto));
  }

  @override
  Widget build(BuildContext context) {
    final ofertas = ref.watch(misOfertasProvider);
    // Mantiene vivo el filtro mientras la pantalla exista (también cargando).
    ref.watch(filtroOfertasProvider);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Mis ofertas'),
        actions: [
          // Cargar la lista de precios con IA (KAN-236). También está al
          // principio de la lista; este queda a mano después de bajar.
          IconButton(
            key: const Key('ofertas-lista-ia-barra'),
            tooltip: 'Cargar lista con IA',
            onPressed: () => abrirCargaListaIA(context, ref),
            icon: const Icon(Icons.document_scanner_outlined),
          ),
        ],
      ),

      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
            child: TextField(
              key: const Key('ofertas-buscar'),
              controller: _busqueda,
              onChanged: _buscar,
              textInputAction: TextInputAction.search,
              decoration: InputDecoration(
                hintText: 'Buscar por nombre o SKU',
                prefixIcon: const Icon(Icons.search_rounded),
                suffixIcon: _busqueda.text.isEmpty
                    ? null
                    : IconButton(
                        tooltip: 'Borrar búsqueda',
                        icon: const Icon(Icons.close_rounded),
                        onPressed: () {
                          _busqueda.clear();
                          _buscar('');
                        },
                      ),
              ),
            ),
          ),
          Expanded(
            child: AsyncValueView(
              value: ofertas,
              onReintentar: () => ref.invalidate(misOfertasProvider),
              data: (pagina) => _Lista(pagina: pagina),
            ),
          ),
        ],
      ),
    );
  }
}

class _Lista extends ConsumerWidget {
  const _Lista({required this.pagina});

  final PaginaOfertas pagina;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final filtro = ref.watch(filtroOfertasProvider);
    final todas = pagina.items;
    final visibles = filtrarOfertas(todas, filtro);
    int cuantas(EstadoOferta e) => todas.where((o) => o.estado == e).length;
    final textTheme = Theme.of(context).textTheme;

    Widget chip(EstadoOferta? estado, String etiqueta, int n) => ChoiceChip(
          label: Text('$etiqueta ($n)'),
          selected: filtro.estado == estado,
          onSelected: (_) => ref.read(filtroOfertasProvider.notifier).update((f) => (estado: estado, texto: f.texto)),
        );

    return RefreshIndicator(
      onRefresh: () => ref.refresh(misOfertasProvider.future),
      child: ListView(
        key: const Key('ofertas-lista'),
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
        children: [
          // Cargar la lista de precios con IA (KAN-236): sacarle una foto a la
          // lista y publicarla después de revisarla. Va dentro de la lista (no
          // flotante) para no tapar los botones de la última oferta.
          FilledButton.tonalIcon(
            key: const Key('ofertas-lista-ia'),
            onPressed: () => abrirCargaListaIA(context, ref),
            icon: const Icon(Icons.document_scanner_outlined),
            label: const Text('Cargar lista con IA'),
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(44)),
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 4,
            children: [
              chip(null, 'Todas', todas.length),
              chip(EstadoOferta.publicada, 'Publicadas', cuantas(EstadoOferta.publicada)),
              chip(EstadoOferta.pausada, 'Pausadas', cuantas(EstadoOferta.pausada)),
              chip(EstadoOferta.borrador, 'Borradores', cuantas(EstadoOferta.borrador)),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            'El cupo Cotizapp son las cajas que separas para vender aquí. '
            'Si se te acaba en el local, pausa la oferta y reanúdala cuando vuelvas a tener.',
            style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
          ),
          if (pagina.total > todas.length) ...[
            const SizedBox(height: 6),
            Text(
              'Se muestran ${todas.length} de ${pagina.total} ofertas. Las demás están en el panel web.',
              style: textTheme.bodySmall?.copyWith(color: AppColors.aviso),
            ),
          ],
          const SizedBox(height: 12),
          if (visibles.isEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 32),
              child: VacioView(
                titulo: todas.isEmpty ? 'Todavía no tienes ofertas' : 'Ninguna oferta coincide',
                mensaje: todas.isEmpty
                    ? 'Crea tus ofertas con "Cargar lista con IA" o desde el panel web de Cotizapp.'
                    : 'Prueba con otro estado o con otra palabra.',
              ),
            ),
          for (final o in visibles) ...[
            TarjetaOferta(key: ValueKey('oferta-${o.id}'), oferta: o),
            const SizedBox(height: 10),
          ],
        ],
      ),
    );
  }
}

class TarjetaOferta extends ConsumerStatefulWidget {
  const TarjetaOferta({super.key, required this.oferta});

  final OfertaProveedor oferta;

  @override
  ConsumerState<TarjetaOferta> createState() => _TarjetaOfertaState();
}

class _TarjetaOfertaState extends ConsumerState<TarjetaOferta> {
  bool _guardando = false;

  // El indicador de carga aparece recién después de confirmar.
  Future<void> _cambiarEstado() async {
    final o = widget.oferta;
    if (!await confirmarCambioEstado(context, o) || !mounted) return;
    final mensajero = ScaffoldMessenger.of(context);
    setState(() => _guardando = true);
    try {
      await aplicarCambioEstado(mensajero, ref, o);
    } finally {
      if (mounted) setState(() => _guardando = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final o = widget.oferta;
    final textTheme = Theme.of(context).textTheme;
    final unidades = unidadesDeCaja(o.unidadesPorCaja);
    final aviso = switch (o.estado) {
      EstadoOferta.borrador => 'Borrador: todavía no se muestra a los compradores.',
      EstadoOferta.publicada when o.cajasDisponibles == 0 =>
        'Sin cupo: los compradores no la ven hasta que le subas el cupo.',
      _ => null,
    };

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _Foto(url: o.imagenUrl),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(o.nombreProducto,
                          style: textTheme.titleSmall?.copyWith(color: AppColors.texto),
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis),
                      const SizedBox(height: 2),
                      Text(
                        [if (o.formato != null) o.formato!, o.sku].join(' · '),
                        style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                ChipEstadoOferta(estado: o.estado),
              ],
            ),
            const SizedBox(height: 12),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: _Dato(
                    etiqueta: 'Precio por caja',
                    valor: formatearClp(o.precioCaja),
                    detalle: unidades == 1 ? null : '$unidades un. · ${formatearClp(o.precioPorUnidad)} c/u',
                  ),
                ),
                Expanded(
                  child: _Dato(
                    etiqueta: 'Cupo Cotizapp',
                    valor: o.sinCifra ? 'Sin cifra' : textoCupo(o.cajasDisponibles),
                    detalle: o.sinCifra ? 'disponible' : null,
                  ),
                ),
              ],
            ),
            if (aviso != null) ...[
              const SizedBox(height: 8),
              Text(aviso, style: textTheme.bodySmall?.copyWith(color: AppColors.aviso)),
            ],
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(child: _botonEstado(o)),
                const SizedBox(width: 8),
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: _guardando ? null : () => editarOferta(context, o),
                    icon: const Icon(Icons.edit_outlined, size: 18),
                    label: const Text('Editar'),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _botonEstado(OfertaProveedor o) {
    final icono = _guardando
        ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
        : Icon(o.estado == EstadoOferta.publicada ? Icons.pause_rounded : Icons.play_arrow_rounded, size: 20);
    final onPressed = _guardando ? null : _cambiarEstado;
    // Pausar es la acción de un toque más usada: tonal; reanudar y publicar,
    // la principal (turquesa).
    return o.estado == EstadoOferta.publicada
        ? FilledButton.tonalIcon(
            onPressed: onPressed,
            icon: icono,
            label: Text(textoAccion(o)),
            style: FilledButton.styleFrom(minimumSize: const Size(0, 48)),
          )
        : FilledButton.icon(
            onPressed: onPressed,
            icon: icono,
            label: Text(textoAccion(o)),
            style: FilledButton.styleFrom(minimumSize: const Size(0, 48)),
          );
  }
}

class _Dato extends StatelessWidget {
  const _Dato({required this.etiqueta, required this.valor, this.detalle});

  final String etiqueta;
  final String valor;
  final String? detalle;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(etiqueta, style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave)),
        Text(valor, style: textTheme.titleMedium),
        if (detalle != null) Text(detalle!, style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave)),
      ],
    );
  }
}

// Foto del producto si la API la trae; si no (o si no carga), un ícono.
class _Foto extends StatelessWidget {
  const _Foto({this.url});

  final String? url;

  @override
  Widget build(BuildContext context) {
    const icono = Center(child: Icon(Icons.shopping_basket_outlined, color: AppColors.turquesa));
    return ClipRRect(
      borderRadius: BorderRadius.circular(12),
      child: Container(
        width: 52,
        height: 52,
        color: url == null ? AppColors.superficie : Colors.white,
        // contain: la foto completa, sin recortes.
        child: url == null
            ? icono
            : Image.network(url!, fit: BoxFit.contain, errorBuilder: (_, __, ___) => icono),
      ),
    );
  }
}

class ChipEstadoOferta extends StatelessWidget {
  const ChipEstadoOferta({super.key, required this.estado});

  final EstadoOferta estado;

  static Color color(EstadoOferta e) => switch (e) {
        EstadoOferta.publicada => AppColors.exito,
        EstadoOferta.pausada => AppColors.aviso,
        EstadoOferta.borrador => AppColors.textoSuave,
      };

  @override
  Widget build(BuildContext context) {
    final c = color(estado);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(color: c.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(20)),
      child: Text(estado.etiqueta, style: TextStyle(color: c, fontSize: 12, fontWeight: FontWeight.w700)),
    );
  }
}
