import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/error/failure.dart';
import '../../../core/format/formatos.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/estado_views.dart';
import '../../alertas/presentation/alertas_providers.dart';
import '../domain/liquidaciones.dart';
import 'liquidaciones_providers.dart';

// Liquidaciones del distribuidor y "Pedir depósito anticipado" (contrato
// del 2026-12-12, con selección de entregas y aprobación del admin desde
// esa tarde). Arriba, lo entregado sin liquidar y el botón (o la solicitud
// pendiente de aprobación); después, el historial corto de solicitudes y
// las liquidaciones (semanales y anticipadas) con su estado.
class LiquidacionesPage extends ConsumerWidget {
  const LiquidacionesPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final vista = ref.watch(vistaAnticipoProvider);
    final lista = ref.watch(misLiquidacionesProvider);
    void recargar() => ref
      ..invalidate(vistaAnticipoProvider)
      ..invalidate(misLiquidacionesProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('Liquidaciones')),
      // Una sola carga para las dos fuentes (ver primeraCargaPendiente).
      body: primeraCargaPendiente([vista, lista])
          ? const CargandoView()
          : switch ((vista, lista)) {
              (AsyncValue(:final error?), _) || (_, AsyncValue(:final error?)) =>
                ErrorView(error: error, onReintentar: recargar),
              _ => RefreshIndicator(
                  onRefresh: () async {
                    recargar();
                    await ref.read(misLiquidacionesProvider.future);
                  },
                  child: ListView(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
                    children: [
                      _TarjetaAnticipo(vista: vista.requireValue),
                      // Historial corto de solicitudes (la pendiente ya va
                      // en la tarjeta).
                      if (vista.requireValue.solicitudes.where((s) => !s.pendiente).toList()
                          case final resueltas when resueltas.isNotEmpty) ...[
                        const SizedBox(height: 20),
                        Text('Solicitudes de depósito anticipado', style: Theme.of(context).textTheme.titleMedium),
                        const SizedBox(height: 8),
                        for (final s in resueltas) ...[
                          _FilaSolicitud(solicitud: s),
                          const SizedBox(height: 8),
                        ],
                      ],
                      const SizedBox(height: 20),
                      Text('Tus liquidaciones', style: Theme.of(context).textTheme.titleMedium),
                      const SizedBox(height: 8),
                      if (lista.requireValue.isEmpty)
                        const VacioView(titulo: 'Todavía no tienes liquidaciones')
                      else
                        for (final l in lista.requireValue) ...[
                          _FilaLiquidacion(liquidacion: l),
                          const SizedBox(height: 8),
                        ],
                    ],
                  ),
                ),
            },
    );
  }
}

class _TarjetaAnticipo extends ConsumerWidget {
  const _TarjetaAnticipo({required this.vista});

  final VistaAnticipo vista;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final a = vista.acumulado;
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(20),
        gradient: const LinearGradient(colors: AppColors.degradado),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text('Entregado sin liquidar', style: TextStyle(color: Colors.white70)),
          Text(formatearClp(a.montoNeto),
              style: const TextStyle(color: Colors.white, fontSize: 30, fontWeight: FontWeight.w800)),
          Text(
            a.envios == 0 ? 'Sin entregas pendientes de pago' : '${a.envios == 1 ? '1 envío' : '${a.envios} envíos'} · neto de comisión',
            style: const TextStyle(color: Colors.white70),
          ),
          const SizedBox(height: 10),
          const Text(
            'Cotizapp deposita cada martes lo entregado la semana anterior. Si necesitas el dinero antes, '
            'pide un depósito anticipado de las entregas que elijas.',
            style: TextStyle(color: Colors.white70, fontSize: 13),
          ),
          const SizedBox(height: 14),
          if (vista.solicitudPendiente case final pendiente?)
            _SolicitudPendiente(solicitud: pendiente)
          else if (vista.disponible)
            FilledButton.icon(
              key: const Key('pedir-anticipo'),
              style: FilledButton.styleFrom(backgroundColor: AppColors.aqua, foregroundColor: AppColors.petroleo),
              onPressed: () => _abrirAnticipo(context, ref, vista),
              icon: const Icon(Icons.bolt_rounded),
              label: const Text('Pedir depósito anticipado'),
            )
          else
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(14)),
              child: Text(
                vista.mensaje ?? 'Ahora no puedes pedir un depósito anticipado.',
                style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600),
              ),
            ),
        ],
      ),
    );
  }
}

// Resultado de la hoja: la liquidación creada o el error que la cerró.
typedef _ResultadoAnticipo = ({PedidoAnticipo? pedido, Failure? error});

// Abre la hoja del depósito anticipado (elegir entregas, ver los totales que
// calcula el backend y confirmar) y, al cerrarse, avisa el resultado y
// recarga la pantalla.
Future<void> _abrirAnticipo(BuildContext context, WidgetRef ref, VistaAnticipo v) async {
  final r = await showModalBottomSheet<_ResultadoAnticipo>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    useSafeArea: true,
    builder: (context) => _HojaAnticipo(vista: v),
  );
  if (r == null || !context.mounted) return;
  final mensaje = switch (r) {
    // Contrato v2: queda pendiente de aprobación del admin.
    (pedido: PedidoAnticipo(solicitud: final _?), error: _) =>
      'Enviamos tu solicitud; Cotizapp la revisa y te avisamos por correo.',
    // Backend anterior: liquidó al tiro.
    (pedido: PedidoAnticipo(liquidacion: final l?), error: _) =>
      'Pediste un depósito anticipado de ${formatearClp(l.montoNeto)}. Te avisaremos cuando se deposite.',
    (pedido: _, error: final f?) => f.message,
    _ => null,
  };
  if (mensaje != null) _avisar(ScaffoldMessenger.of(context), mensaje);
  _recargarAnticipo(ref);
}

// Hoja del depósito anticipado: la lista de entregas elegibles (todas
// marcadas al abrir), los totales de lo marcado (comisión y tramo los
// calcula el backend, ver SeleccionAnticipoController) y el botón, que pide
// confirmación con el resumen. Manda las entregas y el neto que el
// distribuidor vio; ante ENVIO_NO_ELEGIBLE o ACUMULADO_CAMBIO avisa y
// recarga la lista sin cerrar la hoja. Con un backend sin lista de
// elegibles, muestra el resumen de todo como antes.
class _HojaAnticipo extends ConsumerStatefulWidget {
  const _HojaAnticipo({required this.vista});

  final VistaAnticipo vista;

  @override
  ConsumerState<_HojaAnticipo> createState() => _HojaAnticipoState();
}

class _HojaAnticipoState extends ConsumerState<_HojaAnticipo> {
  var _enviando = false;

  AutoDisposeFamilyNotifierProvider<SeleccionAnticipoController, SeleccionAnticipo, VistaAnticipo> get _provider => seleccionAnticipoProvider(widget.vista);

  Future<void> _confirmar() async {
    final s = ref.read(_provider);
    final ok = await showDialog<bool>(context: context, builder: (_) => _DialogoConfirmacion(estado: s));
    if (ok != true || !mounted) return;
    final ctrl = ref.read(_provider.notifier);
    setState(() => _enviando = true);
    try {
      final pedido = await ctrl.pedir();
      if (mounted) Navigator.of(context).pop<_ResultadoAnticipo>((pedido: pedido, error: null));
    } on Failure catch (f) {
      if (!mounted) return;
      if (f.code == codigoEnvioNoElegible || f.code == codigoAcumuladoCambio) {
        setState(() => _enviando = false);
        await ctrl.recargar(aviso: f.message, quitar: {for (final e in enviosNoElegiblesDe(f)) e.envioId});
      } else {
        Navigator.of(context).pop<_ResultadoAnticipo>((pedido: null, error: f));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(_provider);
    final ctrl = ref.read(_provider.notifier);
    final textTheme = Theme.of(context).textTheme;
    final v = s.vista;
    final sinSeleccion = v.permiteElegir && s.seleccion.isEmpty;
    final textoBoton = sinSeleccion
        ? 'Elige al menos una entrega'
        : s.recalculando
            ? 'Calculando...'
            : 'Solicitar ${formatearClp(v.netoARecibir)}';

    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.9),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Flexible(
            child: ListView(
              key: const Key('hoja-anticipo'),
              shrinkWrap: true,
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
              children: [
                Text('Depósito anticipado', style: textTheme.titleLarge),
                const SizedBox(height: 4),
                Text(
                  v.permiteElegir
                      ? 'Elige qué entregas quieres recibir ahora. Pagas una comisión por el pago fuera de fecha; '
                          'lo que no elijas se paga el martes, sin comisión. Cotizapp revisa la solicitud antes '
                          'de depositar.'
                      : 'Adelantamos ahora lo que te correspondería el martes, menos una comisión por el pago fuera de fecha.',
                  style: textTheme.bodyMedium?.copyWith(color: AppColors.textoSuave),
                ),
                if (s.aviso != null) ...[
                  const SizedBox(height: 12),
                  _Aviso(
                    key: const Key('aviso-anticipo'),
                    icono: Icons.info_outline_rounded,
                    texto: '${s.aviso} Actualizamos la lista y los montos.',
                  ),
                ],
                if (v.permiteElegir) ...[
                  const SizedBox(height: 12),
                  _EncabezadoLista(estado: s, controller: ctrl),
                  for (final e in s.elegibles)
                    _FilaElegible(
                      envio: e,
                      marcado: s.seleccion.contains(e.envioId),
                      onCambiar: _enviando ? null : () => ctrl.alternar(e.envioId),
                    ),
                  const SizedBox(height: 4),
                  Text(
                    s.noElegidas == 0
                        ? 'Lo que no elijas se paga el martes, sin comisión.'
                        : s.noElegidas == 1
                            ? 'La entrega que no elegiste se paga el martes, sin comisión.'
                            : 'Las ${s.noElegidas} entregas que no elegiste se pagan el martes, sin comisión.',
                    key: const Key('anticipo-no-elegidas'),
                    style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
                  ),
                ],
                const SizedBox(height: 14),
                if (sinSeleccion)
                  const _Aviso(icono: Icons.checklist_rounded, texto: 'Elige al menos una entrega para ver cuánto recibes.')
                else if (s.error != null)
                  _Aviso(
                    icono: Icons.error_outline_rounded,
                    texto: s.error!.message,
                    accion: TextButton(onPressed: ctrl.reintentar, child: const Text('Reintentar')),
                  )
                else ...[
                  // Mientras recalcula, los montos anteriores quedan atenuados.
                  AnimatedOpacity(
                    opacity: s.recalculando ? 0.4 : 1,
                    duration: const Duration(milliseconds: 150),
                    child: _Totales(vista: v),
                  ),
                  if (!s.recalculando && !v.disponible && v.mensaje != null) ...[
                    const SizedBox(height: 10),
                    _Aviso(icono: Icons.warning_amber_rounded, texto: v.mensaje!),
                  ],
                ],
                const SizedBox(height: 14),
                _Tramos(vista: v),
              ],
            ),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (s.recalculando || _enviando) ...[
                    const LinearProgressIndicator(minHeight: 3),
                    const SizedBox(height: 8),
                  ],
                  FilledButton(
                    key: const Key('confirmar-anticipo'),
                    onPressed: s.puedePedir && !_enviando ? _confirmar : null,
                    child: Text(textoBoton, textAlign: TextAlign.center),
                  ),
                  TextButton(
                    onPressed: _enviando ? null : () => Navigator.of(context).pop(),
                    child: const Text('Cancelar'),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _EncabezadoLista extends StatelessWidget {
  const _EncabezadoLista({required this.estado, required this.controller});

  final SeleccionAnticipo estado;
  final SeleccionAnticipoController controller;

  @override
  Widget build(BuildContext context) {
    final s = estado;
    // Wrap: en pantallas angostas el botón baja a otra línea.
    return Wrap(
      alignment: WrapAlignment.spaceBetween,
      crossAxisAlignment: WrapCrossAlignment.center,
      spacing: 8,
      children: [
        Text('Entregas a adelantar: ${s.seleccion.length} de ${s.elegibles.length}',
            style: Theme.of(context).textTheme.titleSmall),
        TextButton.icon(
          key: const Key('alternar-todo'),
          onPressed: s.todasMarcadas ? controller.desmarcarTodo : controller.marcarTodo,
          icon: Icon(s.todasMarcadas ? Icons.check_box_outline_blank_rounded : Icons.select_all_rounded, size: 20),
          label: Text(s.todasMarcadas ? 'Desmarcar todo' : 'Marcar todo'),
        ),
      ],
    );
  }
}

// Una entrega elegible: folio y neto arriba; cliente, fecha de entrega,
// bruto y comisión Cotizapp abajo. CheckboxListTile junta todo en un solo
// nodo de accesibilidad con el estado marcado/desmarcado.
class _FilaElegible extends StatelessWidget {
  const _FilaElegible({required this.envio, required this.marcado, required this.onCambiar});

  final EnvioElegibleAnticipo envio;
  final bool marcado;
  final VoidCallback? onCambiar;

  @override
  Widget build(BuildContext context) {
    final e = envio;
    final textTheme = Theme.of(context).textTheme;
    return CheckboxListTile(
      key: Key('elegible-${e.envioId}'),
      value: marcado,
      onChanged: onCambiar == null ? null : (_) => onCambiar!(),
      controlAffinity: ListTileControlAffinity.leading,
      contentPadding: EdgeInsets.zero,
      title: Row(
        children: [
          Expanded(
            child: Text(e.ordenCodigo,
                overflow: TextOverflow.ellipsis, style: textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w800)),
          ),
          const SizedBox(width: 8),
          Text(formatearClp(e.montoNeto), style: textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w800)),
        ],
      ),
      subtitle: Text(
        [
          [e.cliente, if (e.entregadoEn != null) 'entregada el ${formatearFecha(e.entregadoEn!)}'].join(' · '),
          'Bruto ${formatearClp(e.montoBruto)} · comisión Cotizapp ${formatearClp(e.comision)}',
        ].join('\n'),
        style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
      ),
    );
  }
}

Widget _filaMonto(BuildContext context, String etiqueta, String valor, {bool fuerte = false, Color? color}) {
  final textTheme = Theme.of(context).textTheme;
  return Padding(
    padding: const EdgeInsets.symmetric(vertical: 4),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(child: Text(etiqueta, style: fuerte ? textTheme.titleSmall : textTheme.bodyMedium)),
        const SizedBox(width: 8),
        Text(valor,
            style: (fuerte ? textTheme.titleMedium : textTheme.bodyMedium)
                ?.copyWith(fontWeight: FontWeight.w800, color: color)),
      ],
    ),
  );
}

// Totales de lo elegido, tal como los devuelve el backend.
class _Totales extends StatelessWidget {
  const _Totales({required this.vista});

  final VistaAnticipo vista;

  @override
  Widget build(BuildContext context) {
    final a = vista.acumulado;
    final textTheme = Theme.of(context).textTheme;
    final ventas = a.envios == 1 ? '1 entrega' : '${a.envios} entregas';
    return Column(
      key: const Key('totales-anticipo'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _filaMonto(context, 'Ventas elegidas ($ventas)', formatearClp(a.montoBruto)),
        _filaMonto(context, 'Comisión Cotizapp', '-${formatearClp(a.comision)}'),
        _filaMonto(context, 'Monto elegido', formatearClp(a.montoNeto)),
        _filaMonto(context, 'Comisión por anticipo', '-${formatearClp(vista.comisionAnticipo)}',
            color: AppColors.alerta),
        if (vista.tramo != null)
          Text('Tramo: ${vista.tramo}', style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave)),
        const Divider(height: 20),
        _filaMonto(context, 'Recibes', formatearClp(vista.netoARecibir), fuerte: true),
      ],
    );
  }
}

class _Tramos extends StatelessWidget {
  const _Tramos({required this.vista});

  final VistaAnticipo vista;

  @override
  Widget build(BuildContext context) {
    final textTheme = Theme.of(context).textTheme;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: AppColors.superficie, borderRadius: BorderRadius.circular(14)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Comisión por tramos, sobre el monto elegido', style: textTheme.titleSmall),
          const SizedBox(height: 4),
          for (final t in vista.tramos)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 2),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(t == vista.tramo ? Icons.arrow_right_rounded : Icons.remove_rounded,
                      size: 18, color: t == vista.tramo ? AppColors.turquesa : AppColors.textoSuave),
                  const SizedBox(width: 4),
                  Expanded(
                    child: Text(t,
                        style: TextStyle(
                            fontSize: 13,
                            fontWeight: t == vista.tramo ? FontWeight.w800 : FontWeight.w500,
                            color: t == vista.tramo ? AppColors.petroleo : AppColors.textoSuave)),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _Aviso extends StatelessWidget {
  const _Aviso({super.key, required this.icono, required this.texto, this.accion});

  final IconData icono;
  final String texto;
  final Widget? accion;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: AppColors.superficie, borderRadius: BorderRadius.circular(14)),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icono, size: 20, color: AppColors.petroleo),
          const SizedBox(width: 8),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(texto, style: Theme.of(context).textTheme.bodyMedium),
                if (accion != null) accion!,
              ],
            ),
          ),
        ],
      ),
    );
  }
}

// Confirmación con el resumen de lo que se pide.
class _DialogoConfirmacion extends StatelessWidget {
  const _DialogoConfirmacion({required this.estado});

  final SeleccionAnticipo estado;

  @override
  Widget build(BuildContext context) {
    final v = estado.vista;
    final a = v.acumulado;
    final textTheme = Theme.of(context).textTheme;
    final entregas = a.envios == 1 ? '1 entrega' : '${a.envios} entregas';
    return AlertDialog(
      title: const Text('¿Enviar la solicitud de depósito anticipado?'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _filaMonto(context, 'Monto elegido ($entregas)', formatearClp(a.montoNeto)),
            _filaMonto(context, 'Comisión por anticipo', '-${formatearClp(v.comisionAnticipo)}', color: AppColors.alerta),
            if (v.tramo != null)
              Text('Tramo: ${v.tramo}', style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave)),
            const Divider(height: 20),
            _filaMonto(context, 'Recibes', formatearClp(v.netoARecibir), fuerte: true),
            const SizedBox(height: 10),
            Text(
              estado.noElegidas == 0
                  ? 'Se liquidan ahora todas tus entregas pendientes.'
                  : 'Lo que no elegiste (${estado.noElegidas == 1 ? '1 entrega' : '${estado.noElegidas} entregas'}) '
                      'se paga el martes, sin comisión.',
              style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
            ),
            const SizedBox(height: 6),
            Text(
              'Cotizapp revisa la solicitud antes de depositar y te avisa por correo. Mientras tanto, estas '
              'entregas quedan reservadas; puedes cancelar la solicitud si cambias de idea.',
              style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
            ),
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.of(context).pop(false), child: const Text('Volver')),
        FilledButton(
          key: const Key('aceptar-anticipo'),
          onPressed: () => Navigator.of(context).pop(true),
          child: const Text('Enviar solicitud'),
        ),
      ],
    );
  }
}

// La solicitud esperando aprobación, dentro de la tarjeta: monto, entregas,
// fecha y "Cancelar solicitud". Con fakes suma los botones del admin
// simulado, para mostrar la aprobación y el rechazo sin backend.
class _SolicitudPendiente extends ConsumerWidget {
  const _SolicitudPendiente({required this.solicitud});

  final SolicitudAnticipo solicitud;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = solicitud;
    final simulador = ref.watch(simuladorAdminAnticipoProvider);
    final entregas = s.cantidadEnvios == 1 ? '1 entrega' : '${s.cantidadEnvios} entregas';
    const blanco = TextStyle(color: Colors.white);
    return Container(
      key: const Key('solicitud-pendiente'),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(14)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const Icon(Icons.hourglass_top_rounded, color: Colors.white, size: 20),
              const SizedBox(width: 6),
              Expanded(
                child: Text(EstadoSolicitudAnticipo.pendiente.etiqueta,
                    style: blanco.copyWith(fontWeight: FontWeight.w800)),
              ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            'Solicitaste ${formatearClp(s.montoNeto)} por $entregas'
            '${s.solicitadaEn == null ? '' : ' el ${formatearFecha(s.solicitadaEn!)}'}. '
            'Cotizapp la revisa y te avisamos por correo.',
            style: blanco,
          ),
          if (s.comisionAnticipo > 0)
            Text('Comisión por anticipo: ${formatearClp(s.comisionAnticipo)}',
                style: const TextStyle(color: Colors.white70, fontSize: 13)),
          const SizedBox(height: 10),
          OutlinedButton.icon(
            key: const Key('cancelar-solicitud'),
            style: OutlinedButton.styleFrom(
                foregroundColor: Colors.white, side: const BorderSide(color: Colors.white70)),
            onPressed: () => _cancelarSolicitud(context, ref, s),
            icon: const Icon(Icons.close_rounded),
            label: const Text('Cancelar solicitud'),
          ),
          if (simulador != null) ...[
            const SizedBox(height: 6),
            const Text('Demo sin backend: resolver como el admin',
                style: TextStyle(color: Colors.white70, fontSize: 12)),
            Wrap(
              spacing: 8,
              children: [
                TextButton(
                  key: const Key('demo-aprobar'),
                  style: TextButton.styleFrom(foregroundColor: Colors.white),
                  onPressed: () => _simular(context, ref, () => simulador.aprobar(s.id), 'Cotizapp aprobó tu solicitud.'),
                  child: const Text('Aprobar'),
                ),
                TextButton(
                  key: const Key('demo-rechazar'),
                  style: TextButton.styleFrom(foregroundColor: Colors.white),
                  onPressed: () =>
                      _simular(context, ref, () => simulador.rechazar(s.id), 'Cotizapp rechazó tu solicitud.'),
                  child: const Text('Rechazar'),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

// Un aviso reemplaza al anterior en vez de quedar en cola detrás de él.
void _avisar(ScaffoldMessengerState mensajero, String texto) => mensajero
  ..hideCurrentSnackBar()
  ..showSnackBar(SnackBar(content: Text(texto)));

void _recargarAnticipo(WidgetRef ref) => ref
  ..invalidate(vistaAnticipoProvider)
  ..invalidate(misLiquidacionesProvider)
  ..invalidate(alertasProveedorProvider);

void _simular(BuildContext context, WidgetRef ref, void Function() accion, String mensaje) {
  final mensajero = ScaffoldMessenger.of(context);
  try {
    accion();
    _avisar(mensajero, mensaje);
  } on Failure catch (f) {
    _avisar(mensajero, f.message);
  }
  _recargarAnticipo(ref);
}

// Cancelar la solicitud pendiente, con confirmación. Si el admin ya la
// resolvió (409 SOLICITUD_NO_PENDIENTE), avisa y recarga el estado.
Future<void> _cancelarSolicitud(BuildContext context, WidgetRef ref, SolicitudAnticipo s) async {
  final ok = await showDialog<bool>(
    context: context,
    builder: (context) => AlertDialog(
      title: const Text('¿Cancelar la solicitud?'),
      content: Text(
        'Retiras la solicitud de ${formatearClp(s.montoNeto)}. Las entregas vuelven a quedar libres: se pagan el '
        'martes sin comisión, o puedes pedir otro depósito anticipado.',
      ),
      actions: [
        TextButton(onPressed: () => Navigator.of(context).pop(false), child: const Text('Volver')),
        FilledButton(
          key: const Key('confirmar-cancelar-solicitud'),
          onPressed: () => Navigator.of(context).pop(true),
          child: const Text('Cancelar solicitud'),
        ),
      ],
    ),
  );
  if (ok != true || !context.mounted) return;
  final mensajero = ScaffoldMessenger.of(context);
  try {
    await ref.read(liquidacionesRepositoryProvider).cancelarSolicitud(s.id);
    _avisar(mensajero, 'Cancelaste la solicitud. Tus entregas quedan libres.');
  } on Failure catch (f) {
    _avisar(mensajero, f.code == codigoSolicitudNoPendiente ? '${f.message} Actualizamos el estado.' : f.message);
  } finally {
    _recargarAnticipo(ref);
  }
}

// Una solicitud ya resuelta del historial corto: estado, monto, entregas y,
// si se rechazó, el motivo.
class _FilaSolicitud extends StatelessWidget {
  const _FilaSolicitud({required this.solicitud});

  final SolicitudAnticipo solicitud;

  @override
  Widget build(BuildContext context) {
    final s = solicitud;
    final textTheme = Theme.of(context).textTheme;
    final color = switch (s.estado) {
      EstadoSolicitudAnticipo.aprobada => AppColors.exito,
      EstadoSolicitudAnticipo.rechazada => AppColors.alerta,
      EstadoSolicitudAnticipo.pendiente => AppColors.aviso,
      EstadoSolicitudAnticipo.cancelada => AppColors.textoSuave,
    };
    final entregas = s.cantidadEnvios == 1 ? '1 entrega' : '${s.cantidadEnvios} entregas';
    final fecha = s.resueltaEn ?? s.solicitadaEn;
    return Card(
      key: Key('solicitud-${s.id}'),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(s.estado.etiqueta, style: TextStyle(color: color, fontWeight: FontWeight.w800)),
                  Text(
                    [entregas, if (fecha != null) formatearFecha(fecha)].join(' · '),
                    style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
                  ),
                  if (s.estado == EstadoSolicitudAnticipo.rechazada && s.motivoRechazo != null)
                    Text('Motivo: ${s.motivoRechazo}', style: textTheme.bodySmall),
                ],
              ),
            ),
            const SizedBox(width: 8),
            Text(formatearClp(s.montoNeto), style: textTheme.titleMedium),
          ],
        ),
      ),
    );
  }
}

class _FilaLiquidacion extends StatelessWidget {
  const _FilaLiquidacion({required this.liquidacion});

  final Liquidacion liquidacion;

  @override
  Widget build(BuildContext context) {
    final l = liquidacion;
    final textTheme = Theme.of(context).textTheme;
    final (estado, color) = l.pagada ? ('Pagada', AppColors.exito) : ('Pendiente', AppColors.aviso);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('${formatearFecha(l.periodoDesde)} al ${formatearFecha(l.periodoHasta)}',
                      style: textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w800)),
                  Text(
                    [
                      l.tipo.etiqueta,
                      if (l.comisionAnticipo > 0) 'comisión anticipo ${formatearClp(l.comisionAnticipo)}',
                      if (l.pagadaEn != null) 'pagada el ${formatearFecha(l.pagadaEn!)}',
                    ].join(' · '),
                    style: textTheme.bodySmall?.copyWith(color: AppColors.textoSuave),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Text(formatearClp(l.montoNeto), style: textTheme.titleMedium),
                Text(estado, style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w800)),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
