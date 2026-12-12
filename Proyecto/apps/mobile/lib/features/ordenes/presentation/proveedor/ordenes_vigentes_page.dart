import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../../core/format/formatos.dart';
import '../../../../core/router/rutas.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/estado_views.dart';
import '../../domain/orden.dart';
import '../estado_chip.dart';
import '../ordenes_providers.dart';
import 'avanzar_envio.dart';

// Filtros de la pestaña Órdenes (revisión del 2026-12-12): las vigentes por
// defecto, cada estado por separado y todas. Se filtra en el teléfono sobre
// GET /ordenes (hasta 100), así los contadores salen de la misma lista y
// buscar no espera a la red.
enum FiltroOrdenes {
  vigentes('Vigentes'),
  porDespachar('Por preparar'),
  enPreparacion('En preparación'),
  enCamino('Despachados o listos'),
  entregados('Entregados'),
  cancelados('Cancelados'),
  todas('Todas');

  const FiltroOrdenes(this.etiqueta);
  final String etiqueta;

  bool incluye(EstadoEnvio e) => switch (this) {
        vigentes => e.vigente,
        porDespachar => e == EstadoEnvio.porDespachar,
        enPreparacion => e == EstadoEnvio.enPreparacion,
        enCamino => e == EstadoEnvio.despachado || e == EstadoEnvio.listoRetiro,
        entregados => e == EstadoEnvio.entregado,
        cancelados => e == EstadoEnvio.cancelado,
        todas => true,
      };
}

// Búsqueda por folio, cliente o producto, sin mayúsculas ni tildes.
bool coincideBusqueda(Orden o, String texto) {
  final t = _normalizar(texto);
  if (t.isEmpty) return true;
  final campos = [
    o.codigo,
    o.clienteOrganizacion ?? '',
    o.clienteNombre ?? '',
    o.comuna ?? '',
    for (final e in o.envios)
      for (final l in e.lineas) l.nombreProducto,
  ];
  return campos.any((c) => _normalizar(c).contains(t));
}

String _normalizar(String s) {
  const conTilde = 'áéíóúüñ';
  const sinTilde = 'aeiouun';
  final b = StringBuffer();
  for (final ch in s.trim().toLowerCase().split('')) {
    final i = conTilde.indexOf(ch);
    b.write(i >= 0 ? sinTilde[i] : ch);
  }
  return b.toString();
}

// Órdenes del distribuidor (KAN-136): sus envíos con filtros por estado y
// búsqueda, del más antiguo al más nuevo en los vigentes (lo que vence
// primero arriba) y del más nuevo al más antiguo en el resto, con el botón
// para avanzar cada uno.
class OrdenesVigentesPage extends ConsumerStatefulWidget {
  const OrdenesVigentesPage({super.key});

  @override
  ConsumerState<OrdenesVigentesPage> createState() => _OrdenesVigentesPageState();
}

class _OrdenesVigentesPageState extends ConsumerState<OrdenesVigentesPage> {
  FiltroOrdenes _filtro = FiltroOrdenes.vigentes;
  final _buscar = TextEditingController();

  @override
  void dispose() {
    _buscar.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ordenes = ref.watch(ordenesProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Órdenes')),
      body: AsyncValueView(
        value: ordenes,
        onReintentar: () => ref.invalidate(ordenesProvider),
        data: (todas) {
          // El proveedor ve una orden por cada envío suyo (siempre uno).
          final pagadas = todas.where((o) => !o.pagoPendiente && o.envios.isNotEmpty).toList();
          final buscadas = pagadas.where((o) => coincideBusqueda(o, _buscar.text)).toList();
          int contar(FiltroOrdenes f) => buscadas.where((o) => f.incluye(o.envios.single.estado)).length;
          final vigentes = buscadas.where((o) => o.envios.single.estado.vigente).toList();
          final lista = buscadas.where((o) => _filtro.incluye(o.envios.single.estado)).toList()
            ..sort((a, b) => _filtro == FiltroOrdenes.vigentes ||
                    _filtro == FiltroOrdenes.porDespachar ||
                    _filtro == FiltroOrdenes.enPreparacion
                ? a.creadaEn.compareTo(b.creadaEn)
                : b.creadaEn.compareTo(a.creadaEn));

          return RefreshIndicator(
            onRefresh: () => ref.refresh(ordenesProvider.future),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
              children: [
                TextField(
                  key: const Key('ordenes-buscar'),
                  controller: _buscar,
                  onChanged: (_) => setState(() {}),
                  textInputAction: TextInputAction.search,
                  decoration: InputDecoration(
                    hintText: 'Busca folio, cliente o producto',
                    prefixIcon: const Icon(Icons.search_rounded),
                    suffixIcon: _buscar.text.isEmpty
                        ? null
                        : IconButton(
                            tooltip: 'Borrar búsqueda',
                            icon: const Icon(Icons.close_rounded),
                            onPressed: () => setState(_buscar.clear),
                          ),
                  ),
                ),
                const SizedBox(height: 10),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      for (final f in FiltroOrdenes.values) ...[
                        ChoiceChip(
                          key: Key('filtro-${f.name}'),
                          label: Text('${f.etiqueta} (${contar(f)})'),
                          selected: _filtro == f,
                          showCheckmark: false,
                          onSelected: (_) => setState(() => _filtro = f),
                        ),
                        const SizedBox(width: 8),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                if (_filtro == FiltroOrdenes.vigentes && vigentes.isNotEmpty) ...[
                  _ResumenEstados(vigentes: vigentes),
                  const SizedBox(height: 12),
                ],
                if (lista.isEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 48),
                    child: VacioView(
                      titulo: _buscar.text.isNotEmpty
                          ? 'Ninguna orden calza con la búsqueda'
                          : _filtro == FiltroOrdenes.vigentes
                              ? 'No tienes envíos pendientes'
                              : 'Sin órdenes en "${_filtro.etiqueta}"',
                      mensaje: _filtro == FiltroOrdenes.vigentes && _buscar.text.isEmpty
                          ? 'Cuando un cliente pague una orden con tus productos, aparece acá.'
                          : null,
                    ),
                  ),
                for (final o in lista) ...[
                  _TarjetaOrden(orden: o),
                  const SizedBox(height: 10),
                ],
              ],
            ),
          );
        },
      ),
    );
  }
}

class _ResumenEstados extends StatelessWidget {
  const _ResumenEstados({required this.vigentes});

  final List<Orden> vigentes;

  @override
  Widget build(BuildContext context) {
    final porEstado = <EstadoEnvio, int>{};
    for (final o in vigentes) {
      porEstado.update(o.envios.single.estado, (n) => n + 1, ifAbsent: () => 1);
    }
    final monto = vigentes.fold(0, (s, o) => s + o.total);
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(16),
        gradient: const LinearGradient(colors: AppColors.degradado),
      ),
      child: Row(
        children: [
          Expanded(
            child: Wrap(
              spacing: 12,
              runSpacing: 4,
              children: [
                for (final e in EstadoEnvio.values)
                  if (porEstado[e] != null)
                    Text('${porEstado[e]} ${e.etiqueta.toLowerCase()}', style: const TextStyle(color: Colors.white70)),
              ],
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              const Text('En curso', style: TextStyle(color: Colors.white70, fontSize: 12)),
              Text(formatearClp(monto),
                  style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800)),
            ],
          ),
        ],
      ),
    );
  }
}

class _TarjetaOrden extends ConsumerWidget {
  const _TarjetaOrden({required this.orden});

  final Orden orden;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final textTheme = Theme.of(context).textTheme;
    final envio = orden.envios.single;
    final siguiente = envio.estado.siguiente(esRetiro: envio.esRetiro);
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => context.push(Rutas.ordenProveedor(orden.id)),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(child: Text(orden.codigo, style: textTheme.titleMedium)),
                  const SizedBox(width: 8),
                  EstadoChip.envio(envio.estado),
                ],
              ),
              const SizedBox(height: 6),
              Text(orden.clienteOrganizacion ?? orden.clienteNombre ?? 'Cliente',
                  style: textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600)),
              Text(
                [
                  formatearFecha(orden.creadaEn),
                  envio.esRetiro ? 'retiro en bodega' : 'despacho${orden.comuna != null ? ' a ${orden.comuna}' : ''}',
                ].join(' · '),
                style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      envio.montoALiquidar == null ? '' : 'Recibes ${formatearClp(envio.montoALiquidar!)}',
                      style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
                    ),
                  ),
                  Text(formatearClp(orden.total), style: textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
                ],
              ),
              if (siguiente != null) ...[
                const SizedBox(height: 10),
                FilledButton.tonalIcon(
                  onPressed: () => avanzarEnvio(context, ref, orden, envio),
                  icon: const Icon(Icons.arrow_forward_rounded),
                  label: Text(accionAvanzar(siguiente)),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
