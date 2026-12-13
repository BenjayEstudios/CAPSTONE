import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/format/formatos.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/estado_views.dart';
import '../domain/documentos.dart';
import 'documentos_providers.dart';

// Sitio web donde se suben los documentos (la app solo muestra su estado).
const sitioWebDocumentos = 'cotizapp.duckdns.org';

// Documentos de la empresa (GET /proveedor/documentos): el estado de cada
// uno según la revisión del equipo Cotizapp (aprobado, en revisión,
// rechazado con su motivo, sin subir) y su vigencia. Se suben desde el
// panel web: la app no maneja archivos.
class DocumentosPage extends ConsumerWidget {
  const DocumentosPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final datos = ref.watch(documentosEmpresaProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Documentos')),
      body: AsyncValueView(
        value: datos,
        onReintentar: () => ref.invalidate(documentosEmpresaProvider),
        data: (d) => RefreshIndicator(
          onRefresh: () => ref.refresh(documentosEmpresaProvider.future),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
            children: [ListaDocumentos(documentos: d)],
          ),
        ),
      ),
    );
  }
}

// Resumen y tarjetas de los documentos. La usa también la pantalla del
// distribuidor en revisión, que ve lo mismo antes de que lo aprueben.
class ListaDocumentos extends StatelessWidget {
  const ListaDocumentos({super.key, required this.documentos});

  final DocumentosEmpresa documentos;

  @override
  Widget build(BuildContext context) {
    final r = documentos.resumen;
    final textTheme = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          r.completo
              ? 'Tus ${documentos.items.length} documentos están aprobados.'
              : [
                  '${r.aprobados} de ${documentos.items.length} aprobados',
                  if (r.pendientes > 0) '${r.pendientes} en revisión',
                  if (r.rechazados > 0) '${r.rechazados} ${r.rechazados == 1 ? 'rechazado' : 'rechazados'}',
                  if (r.sinSubir > 0) '${r.sinSubir} sin subir',
                ].join(' · '),
          style: textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w700, color: AppColors.petroleo),
        ),
        const SizedBox(height: 4),
        Text(
          'El equipo Cotizapp revisa cada documento. Se suben desde el panel web en $sitioWebDocumentos.',
          style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
        ),
        const SizedBox(height: 12),
        for (final doc in documentos.items) ...[
          TarjetaDocumento(documento: doc),
          const SizedBox(height: 10),
        ],
      ],
    );
  }
}

class TarjetaDocumento extends StatelessWidget {
  const TarjetaDocumento({super.key, required this.documento});

  final DocumentoEmpresa documento;

  @override
  Widget build(BuildContext context) {
    final d = documento;
    final textTheme = Theme.of(context).textTheme;
    final (color, icono) = switch (d.revision) {
      RevisionEmpresa.aprobado => (AppColors.exito, Icons.check_circle_rounded),
      RevisionEmpresa.pendiente => (AppColors.aviso, Icons.hourglass_top_rounded),
      RevisionEmpresa.rechazado => (AppColors.alerta, Icons.cancel_rounded),
      RevisionEmpresa.sinSubir => (AppColors.textoSuave, Icons.upload_file_rounded),
    };
    final vigencia = switch (d.vigencia) {
      _ when d.revision == RevisionEmpresa.sinSubir => null,
      VigenciaDocumento.vencido => 'Venció el ${formatearFecha(d.venceEn!)}',
      VigenciaDocumento.porVencer =>
        'Vence el ${formatearFecha(d.venceEn!)}${d.diasParaVencer == null ? '' : ' (en ${d.diasParaVencer} días)'}',
      _ when d.venceEn != null => 'Vence el ${formatearFecha(d.venceEn!)}',
      _ => d.requiereVencimiento ? null : 'Sin vencimiento',
    };
    final vigenciaMala = d.vigencia == VigenciaDocumento.vencido || d.vigencia == VigenciaDocumento.porVencer;

    return Card(
      key: Key('documento-${d.tipo}'),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: BorderSide(
            color: d.revision == RevisionEmpresa.rechazado ? AppColors.alerta : AppColors.borde,
            width: d.revision == RevisionEmpresa.rechazado ? 1.5 : 1),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(icono, color: color),
                const SizedBox(width: 10),
                Expanded(child: Text(d.nombre, style: textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w800))),
                const SizedBox(width: 8),
                // Estado con texto, no solo color.
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(color: color.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(20)),
                  child: Text(d.revision.etiqueta,
                      style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w800)),
                ),
              ],
            ),
            if (d.descripcion != null) ...[
              const SizedBox(height: 6),
              Text(d.descripcion!, style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave)),
            ],
            if (vigencia != null) ...[
              const SizedBox(height: 6),
              Text(vigencia,
                  style: textTheme.bodySmall?.copyWith(
                      color: vigenciaMala ? AppColors.alerta : AppColors.textoSuave,
                      fontWeight: vigenciaMala ? FontWeight.w800 : FontWeight.w600)),
            ],
            if (d.revision == RevisionEmpresa.rechazado) ...[
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(color: AppColors.alertaFondo, borderRadius: BorderRadius.circular(12)),
                child: Text(
                  'Motivo del rechazo: ${d.motivoRechazo ?? 'sin detalle'}. Vuelve a subirlo desde el panel web.',
                  style: const TextStyle(color: AppColors.alerta, fontWeight: FontWeight.w600, fontSize: 13),
                ),
              ),
            ],
            if (d.revision == RevisionEmpresa.sinSubir && d.dondeObtener != null) ...[
              const SizedBox(height: 8),
              Text('Dónde obtenerlo: ${d.dondeObtener}', style: textTheme.bodySmall),
            ],
          ],
        ),
      ),
    );
  }
}
