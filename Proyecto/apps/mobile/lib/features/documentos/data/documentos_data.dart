import '../../../core/fake/fake_backend.dart';
import '../../../core/fake/fake_proveedor_extra.dart';
import '../../../core/fake/fake_providers.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/parseo.dart';
import '../domain/documentos.dart';

// GET /proveedor/documentos (KAN-110; funciona también con la empresa en
// revisión, KAN-259).
abstract interface class DocumentosDatasource {
  Future<Map<String, dynamic>> listar();
}

class DocumentosRemoteDatasource implements DocumentosDatasource {
  const DocumentosRemoteDatasource(this._api);

  final ApiClient _api;

  @override
  Future<Map<String, dynamic>> listar() async =>
      Map<String, dynamic>.from(await _api.get('/proveedor/documentos') as Map);
}

class DocumentosFakeDatasource implements DocumentosDatasource {
  const DocumentosFakeDatasource(this._backend, this._usuario, {this.latencia = Duration.zero});

  final FakeBackend _backend;
  final int Function() _usuario;
  final Duration latencia;

  @override
  Future<Map<String, dynamic>> listar() => llamadaFake(latencia, () => _backend.misDocumentos(_usuario()));
}

class DocumentosRepositoryImpl implements DocumentosRepository {
  const DocumentosRepositoryImpl(this._ds);

  final DocumentosDatasource _ds;

  @override
  Future<DocumentosEmpresa> listar() async {
    final json = await _ds.listar();
    return parsear(() => documentosDesdeJson(json));
  }
}

// Acepta también la forma anterior al 2026-12-12 (sin `revision` ni
// `resumen`, con carpeta_tributaria): la revisión sale de
// actual.revisionEstado y el resumen se calcula.
DocumentosEmpresa documentosDesdeJson(Map<String, dynamic> j) {
  final items = [
    for (final i in (j['items'] as List).cast<Map<String, dynamic>>())
      () {
        final actual = i['actual'] as Map<String, dynamic>?;
        final vence = actual?['venceEn'] as String?;
        final revisado = actual?['revisadoEn'] as String?;
        return DocumentoEmpresa(
          tipo: i['tipo'] as String,
          nombre: i['nombre'] as String? ?? i['tipo'] as String,
          descripcion: i['descripcion'] as String?,
          dondeObtener: i['dondeObtener'] as String?,
          requiereVencimiento: i['requiereVencimiento'] as bool? ?? false,
          vigencia: VigenciaDocumento.desdeCodigo(i['estado'] as String?),
          revision: RevisionEmpresa.desdeCodigo(i['revision'] as String? ?? actual?['revisionEstado'] as String?),
          venceEn: vence == null ? null : DateTime.parse(vence),
          diasParaVencer: actual?['diasParaVencer'] as int?,
          motivoRechazo: actual?['motivoRechazo'] as String?,
          revisadoEn: revisado == null ? null : DateTime.parse(revisado),
        );
      }(),
  ];
  final r = j['resumen'] as Map<String, dynamic>?;
  return DocumentosEmpresa(
    items: items,
    resumen: r == null
        ? ResumenDocumentos.de(items)
        : ResumenDocumentos(
            aprobados: r['aprobados'] as int,
            pendientes: r['pendientes'] as int,
            rechazados: r['rechazados'] as int,
            sinSubir: r['sinSubir'] as int,
            completo: r['completo'] as bool,
          ),
  );
}
