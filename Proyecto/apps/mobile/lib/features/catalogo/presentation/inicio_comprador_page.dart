import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/format/formatos.dart';
import '../../../core/router/rutas.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/estado_views.dart';
import '../../../core/widgets/barra_estado.dart';
import '../../../core/widgets/marca.dart';
import '../../auth/presentation/sesion_controller.dart';
import '../../carro/presentation/agregar_rapido.dart';
import '../domain/categoria.dart';
import 'catalogo_providers.dart';
import 'widgets/producto_card.dart';
import 'widgets/visual_categoria.dart';

// Inicio del comprador (KAN-127, diseño Laguna): encabezado con saludo y
// buscador, categorías en círculos y los productos donde más se ahorra
// eligiendo bien el proveedor, con "+" para agregar la oferta más barata.
class InicioCompradorPage extends ConsumerWidget {
  const InicioCompradorPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final categorias = ref.watch(categoriasProvider);
    final destacados = ref.watch(destacadosProvider);

    return BarraEstadoLaguna(
      child: Scaffold(
        body: RefreshIndicator(
          onRefresh: () async {
            ref.invalidate(categoriasProvider);
            ref.invalidate(destacadosProvider);
            await ref.read(destacadosProvider.future);
          },
          child: ListView(
            padding: EdgeInsets.zero,
            children: [
              const _Encabezado(),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 6, 20, 24),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // Una sola carga para las dos secciones: antes cada una
                    // tenía su isotipo y se veían dos girando a la vez.
                    if (primeraCargaPendiente([categorias, destacados]))
                      const SizedBox(height: 320, child: CargandoView())
                    else ...[
                      categorias.when(
                        skipLoadingOnReload: true,
                        loading: () => const SizedBox.shrink(),
                        error: (e, _) => ErrorView(error: e, onReintentar: () => ref.invalidate(categoriasProvider)),
                        data: (lista) => _GrillaCategorias(categorias: lista.raices),
                      ),
                      const SizedBox(height: 20),
                      Row(
                        children: [
                          Expanded(
                            child: Text('Mayor diferencia de precio hoy', style: Theme.of(context).textTheme.titleMedium),
                          ),
                          TextButton(onPressed: () => context.push(Rutas.catalogo()), child: const Text('Ver todo')),
                        ],
                      ),
                      const SizedBox(height: 8),
                      destacados.when(
                        skipLoadingOnReload: true,
                        loading: () => const SizedBox.shrink(),
                        error: (e, _) => ErrorView(error: e, onReintentar: () => ref.invalidate(destacadosProvider)),
                        data: (productos) => Column(
                          children: [
                            for (final p in productos) ...[
                              ProductoCard(
                                producto: p,
                                onTap: () => context.push(Rutas.producto(p.id, origen: 'catalogo')),
                                onAgregar: () => agregarMasBarato(context, ref, p),
                              ),
                              const SizedBox(height: 10),
                            ],
                          ],
                        ),
                      ),
                    ],
                    const SizedBox(height: 6),
                    OutlinedButton.icon(
                      onPressed: () => context.push(Rutas.catalogo()),
                      icon: const Icon(Icons.grid_view_rounded),
                      label: const Text('Ver catálogo completo'),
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

// Encabezado: logo, "Hola," con el nombre del usuario, iniciales de la
// organización y el buscador (abre el listado con el teclado listo).
class _Encabezado extends ConsumerWidget {
  const _Encabezado();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final sesion = ref.watch(sesionProvider).valueOrNull;
    final organizacion = sesion?.usuario.organizacion.nombre ?? '';
    return EncabezadoLaguna(
      padding: const EdgeInsets.fromLTRB(20, 18, 20, 6),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const LogoCotizapp.isotipo(alto: 34),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Hola,',
                        style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.aqua)),
                    Text(
                      sesion?.usuario.nombre ?? '',
                      style: const TextStyle(
                          fontSize: 22, fontWeight: FontWeight.w800, letterSpacing: -0.4, color: Colors.white),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ],
                ),
              ),
              Tooltip(
                message: organizacion,
                child: CircleAvatar(
                  radius: 21,
                  backgroundColor: AppColors.arena,
                  child: Text(
                    iniciales(organizacion),
                    style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: AppColors.petroleo),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),
          _BuscadorFalso(onTap: () => context.push(Rutas.catalogo(buscar: true))),
        ],
      ),
    );
  }
}

// Parece un campo de texto, pero abre el listado con el teclado listo: la
// búsqueda real vive en una sola pantalla.
class _BuscadorFalso extends StatelessWidget {
  const _BuscadorFalso({required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: 'Buscar productos',
      child: Material(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: onTap,
          child: const SizedBox(
            height: 48,
            child: Row(
              children: [
                SizedBox(width: 16),
                Icon(Icons.search_rounded, color: AppColors.textoSuave),
                SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'Busca aceite, harina, queso…',
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.w500, color: AppColors.textoSuave),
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

class _GrillaCategorias extends StatelessWidget {
  const _GrillaCategorias({required this.categorias});

  final List<Categoria> categorias;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        // 4 por fila en un teléfono normal; 3 si la pantalla es angosta.
        final porFila = constraints.maxWidth < 300 ? 3 : 4;
        final ancho = (constraints.maxWidth - (porFila - 1) * 8) / porFila;
        return Wrap(
          spacing: 8,
          runSpacing: 14,
          children: [
            for (final c in categorias) SizedBox(width: ancho, child: _TarjetaCategoria(categoria: c)),
          ],
        );
      },
    );
  }
}

class _TarjetaCategoria extends StatelessWidget {
  const _TarjetaCategoria({required this.categoria});

  final Categoria categoria;

  @override
  Widget build(BuildContext context) {
    final visual = visualCategoria(categoria.id);
    return InkWell(
      borderRadius: BorderRadius.circular(16),
      onTap: () => context.push(Rutas.catalogo(categoriaId: categoria.id)),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Column(
          children: [
            Container(
              width: 60,
              height: 60,
              decoration: BoxDecoration(color: visual.fondo, shape: BoxShape.circle),
              child: Icon(visual.icono, color: visual.tinta, size: 26),
            ),
            const SizedBox(height: 8),
            Text(
              categoria.nombre,
              textAlign: TextAlign.center,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, height: 1.2, color: AppColors.texto),
            ),
          ],
        ),
      ),
    );
  }
}
