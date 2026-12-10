import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../../core/theme/app_theme.dart';
import '../../domain/atribucion_imagen.dart';

// Atribución discreta bajo la foto del producto (KAN-222). Sin atribución
// (foto propia) no ocupa espacio. Si hay página de origen, tocarla la abre
// en el navegador (y ahí está el enlace a la licencia).
class AtribucionFoto extends StatelessWidget {
  const AtribucionFoto({super.key, required this.atribucion, this.abrir = _abrirEnNavegador});

  final AtribucionImagen? atribucion;
  final Future<void> Function(Uri uri) abrir;

  static Future<void> _abrirEnNavegador(Uri uri) async {
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  @override
  Widget build(BuildContext context) {
    final a = atribucion;
    if (a == null) return const SizedBox.shrink();
    final destino = a.urlFuente ?? a.licenciaUrl;
    final uri = destino == null ? null : Uri.tryParse(destino);
    final enlace = uri != null && (uri.scheme == 'https' || uri.scheme == 'http');
    final estilo = Theme.of(context).textTheme.labelSmall?.copyWith(
          color: AppColors.textoSuave,
          decoration: enlace ? TextDecoration.underline : null,
        );
    final texto = Text(a.texto, key: const Key('atribucion-foto'), style: estilo, textAlign: TextAlign.center);
    if (!enlace) return Center(child: texto);
    return Center(
      child: Semantics(
        link: true,
        label: '${a.texto}. Abrir el origen de la foto',
        child: InkWell(onTap: () => abrir(uri), child: Padding(padding: const EdgeInsets.all(4), child: texto)),
      ),
    );
  }
}
