# App mobile: Cargar lista con IA desde la cámara

- **Fecha:** 2026-12-12
- **Épica:** KAN-87 (app mobile); la función es la de KAN-236 (lista de
  precios con IA), que hasta hoy existía solo en la web.
- **Aprobado por:** Samuel, para la presentación del 12-12.

## Qué cambió

El distribuidor puede cargar su lista de precios desde la app:
**Ofertas → Cargar lista con IA** (botón al principio de la lista y el ícono
de la barra superior) → **Sacar foto**, **Elegir de la galería**, **Elegir
PDF** o **Pegar texto**.

1. Con un archivo, la pantalla muestra la foto (miniatura), el nombre y el
   tamaño, y el botón **Leer con IA y simular**. Con texto, un campo de varias
   líneas.
2. Mientras la IA lee hay una sola carga (`CargandoCotizapp`, "Puede tardar
   hasta un minuto").
3. La simulación muestra el resumen (por crear, por actualizar, sin cambios,
   con error, no encontradas) y una tarjeta por fila: lo que leyó la IA
   (nombre, marca, formato, precio por caja, unidades y cupo), el producto del
   catálogo asociado (nombre, formato, SKU) con su **confianza en color, ícono
   y texto** ("Confianza alta/media/baja"), qué pasa con la oferta ("Se crea",
   "Se actualiza", "Sin cambios", "No encontrado", "Error") y el detalle
   ("Precio $49.960 → $48.960 · Cajas 40 → 35", la nota de la IA, el aviso de
   revisión de precio o el error de la fila). Como en la web, vienen marcadas
   las filas aplicables salvo las de confianza baja.
4. El distribuidor desmarca lo que no quiera (o "Marcar/Desmarcar todas") y
   toca **Aplicar N filas**: se reenvían solo las filas marcadas con su
   producto (`simular=false` con `{filas}`), sin volver a llamar a la IA.
5. Resumen final: "Lista aplicada: X ofertas creadas y Y actualizadas. Z
   filas omitidas." con cifras, lo que se guardó fila por fila, **Ver mis
   ofertas** (ya recargada: se invalidan Mis ofertas y las alertas) y
   **Cargar otra lista**.

Errores de toda la carga con mensaje propio: 503 `IA_NO_CONFIGURADA`, 429
`RATE_LIMIT`, 413 (backend o Nginx), 422 foto ilegible (`LISTA_SIN_FILAS`,
`IA_RECHAZO`), 400 archivo inválido, 403 empresa en revisión o suspendida,
504 o sin respuesta a tiempo. Una foto de más de 5 MB no se sube (se avisa
antes). Cancelar la cámara no abre nada; sin permiso de cámara o con una
imagen que no es JPG ni PNG, un aviso.

**Modo fake** (`USE_FAKES=true`, APK de respaldo): imita
`IA_EXTRACTOR=falso`. La foto o el PDF "leen" siempre una lista de ejemplo
con productos del seed de la app (la de `IA-LISTA-DE-PRECIOS.md`, con el
azúcar por SKU en vez del Spaghetti por EAN, que en la app no existe): para
Los Andes, aceite, leche y azúcar se actualizan, crema y mozzarella se crean
(la mozzarella con confianza media) y la salsa de soya no está en el
catálogo. El texto pegado se lee de verdad, sin IA. Se asocia (EAN/SKU o
nombre + marca + formato) y se simula con las reglas de
`importar-ofertas-ia.use-case.ts` e `importar-ofertas.use-case.ts` (tope de
precio, empresa activa, producto publicado, repetidos), y lo aplicado cambia
las ofertas vivas: lo ve Mis ofertas y el comprador en el comparador.

## Por qué

Es la tecnología emergente del proyecto y el distribuidor típico tiene su
lista en papel o en una foto de WhatsApp: sacarle una foto desde el teléfono
es el caso de uso natural, y en la web había que pasar la foto al
computador. Se usa la misma ruta del backend (sin cambios en la API) y el
mismo flujo de la web (`cargar-lista-ia.component.ts`), así las reglas
siguen en un solo lugar.

## Decisiones

- **Sin permiso `CAMERA`.** image_picker abre la app de cámara del sistema
  (`ACTION_IMAGE_CAPTURE`) y la galería con el selector de fotos; file_picker
  usa el selector de documentos. Ninguno necesita permisos, y declarar
  `CAMERA` sin pedirlo en tiempo de ejecución hace que Android rechace abrir
  la cámara. El manifiesto declara la cámara como opcional y la consulta a
  `IMAGE_CAPTURE` en `<queries>` (Android 11+).
- **La foto se achica en el teléfono** con las opciones de image_picker
  (`maxWidth`/`maxHeight` 2000, `imageQuality` 80): sin paquete de imágenes
  extra, entra holgada en el tope de 5 MB y sube rápido con datos móviles.
- **75 s de espera** para esta ruta (el resto de la app, 15 s): el backend
  corta la IA a los 55 s y Nginx a los 60 s. Para distinguirlo,
  `NetworkFailure` lleva `tiempoAgotado` y `ServerFailure` el `status` HTTP
  (413, 429, 503, 504 llegan como `ServerFailure`).
- **El botón va dentro de la lista y en la barra, no flotante:** un botón
  flotante tapaba los botones de la última oferta.
- La cámara, la galería y el PDF están detrás de un puerto
  (`SelectorArchivoListaIA`) para poder probar el flujo sin plugins nativos.

## Archivos

Nuevos:

- `apps/mobile/lib/features/ofertas/domain/lista_ia.dart` — entidades
  (resultado, fila, confianza, acción, entrada) y el puerto del selector.
- `apps/mobile/lib/features/ofertas/data/selector_archivo_dispositivo.dart` —
  image_picker y file_picker.
- `apps/mobile/lib/features/ofertas/presentation/lista_ia_providers.dart` —
  `CargaListaIAController` y los mensajes de error.
- `apps/mobile/lib/features/ofertas/presentation/cargar_lista_ia_page.dart` —
  opciones, pantalla y tarjetas de fila.
- `apps/mobile/lib/core/fake/fake_lista_ia.dart` — el fake.
- Tests: `test/features/ofertas/lista_ia_test.dart` (fake, API simulada,
  mensajes), `test/features/ofertas/lista_ia_flujo_test.dart` (flujo
  completo, carga única, cancelar, 5 MB, 503, 429, 422, 360 dp con letra al
  130 %), `test/integracion/lista_ia_api_local_test.dart` (backend local con
  `IA_EXTRACTOR=falso`) y `test/capturas/lista_ia_capturas_test.dart`
  (capturas PNG, solo con `--dart-define=CAPTURAS`).

Modificados:

- `apps/mobile/lib/features/ofertas/{data,domain}/...` — datasource remoto
  (multipart `archivo`, JSON `texto` y `filas`), fake y repositorio.
- `apps/mobile/lib/features/ofertas/presentation/mis_ofertas_page.dart` — el
  botón.
- `apps/mobile/lib/core/router/{rutas,app_router}.dart` —
  `/proveedor/ofertas/lista-ia`.
- `apps/mobile/lib/core/network/api_client.dart`,
  `lib/core/error/failure.dart`, `lib/core/fake/fake_backend.dart` —
  `tiempoMaximo` y `query` en `post`, `status` y `tiempoAgotado`.
- `apps/mobile/android/app/src/main/AndroidManifest.xml` — cámara opcional y
  `<queries>` de `IMAGE_CAPTURE`.
- `apps/mobile/pubspec.yaml` y `pubspec.lock` — `image_picker ^1.2.4`,
  `file_picker ^13.6.1`.
- Docs: `apps/mobile/README.md`, `apps/mobile/API_CONTRACT.md`,
  `apps/mobile/lib/features/README.md`,
  `docs/desarrollo/IA-LISTA-DE-PRECIOS.md`,
  `docs/epicas/EPICA-KAN-87-app-mobile.md`, `docs/epicas/README.md`.

## Verificación

- `flutter analyze` sin problemas; `flutter test` en verde.
- `flutter build apk --debug` compila con los dos plugins nuevos.
- Contra un backend local (puerto propio, base propia ya borrada,
  `IA_EXTRACTOR=falso`): la foto en multipart, el texto en JSON, aplicar y
  `ARCHIVO_INVALIDO` responden con el contrato.
- Falta: generar el APK y probar la cámara en el teléfono de la demo, y en QA
  con `ANTHROPIC_API_KEY` configurada (sin clave, la app muestra "no está
  configurada").
