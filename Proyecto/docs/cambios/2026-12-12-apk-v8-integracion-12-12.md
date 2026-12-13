# APK 1.0.0+8 con la integración del 12-12

- **Fecha:** 2026-12-12
- **Épica:** KAN-87 (app mobile)
- **Ticket:** KAN-236 en la app, más las funciones de la revisión del 12-12.
  El código entró con la integración del segundo lote
  ([entrada](2026-12-12-integracion-segundo-lote.md)); este paso solo
  genera, registra y documenta los APK.
- **Autor:** agente backend (documentación del APK que generó el agente
  mobile)

## Qué cambió

- **Dos APK nuevos, versión 1.0.0+8** (versionCode 8), compilados desde la
  base `351959b` (integración del 12-12, segundo lote). Incluyen todo lo del
  +7 (logo, isotipo animado, pantalla del distribuidor en revisión) más:
  - **Cargar lista con IA** en Mis ofertas, desde la cámara, la galería, un
    PDF o texto pegado, con revisión por fila y aplicar
    ([entrada](2026-12-12-mobile-lista-con-ia.md));
  - **depósito anticipado** con selección de entregas y aprobación del
    admin ([entrada](2026-12-12-anticipo-con-seleccion.md));
  - **Mi perfil** y **Cambiar contraseña**;
  - **órdenes del proveedor** con anulación de productos
    ([entrada](2026-12-12-ordenes-del-proveedor.md)).
- **`pubspec.yaml` pasa a `version: 1.0.0+8`.** Los APK se generaron con
  `--build-name=1.0.0 --build-number=8`, que manda sobre `pubspec.yaml`; el
  archivo seguía en `1.0.0+7`. Se sube para que el repo diga la misma versión
  que los APK entregados y que el próximo build parta de ahí.
- **README de mobile:** la sección Demo apunta a los +8, las filas nuevas en
  [APK entregados](../../apps/mobile/README.md#apk-entregados) y, en
  "Generar el APK", cómo compilar en un worktree y cómo correr `apksigner`.

### APK

Quedaron en `~/Desktop/PROJECTS/cotizapp-apk/`, sin borrar los anteriores,
junto con `LEEME-v8.md` (instrucciones de instalación y qué probar).

| Archivo | Versión | API | Tamaño | SHA-256 |
|---|---|---|---|---|
| `cotizapp-qa-2026-12-12-v8.apk` | 1.0.0+8 (versionCode 8) | `https://cotizapp.duckdns.org/api` (`USE_FAKES=false`) | 61.360.220 bytes (61,4 MB) | `44eaee13830d6a860afbb95e6f7822dc9adca8613f883d7b209b218085ef70f4` |
| `cotizapp-fake-2026-12-12-v8.apk` | 1.0.0+8 (versionCode 8) | Ninguna (`USE_FAKES=true`, reloj fijo en el 18-11-2026) | 62.113.884 bytes (62,1 MB) | `1adf340aa312dba12bff2e35a26a625c72cfa5e6ca55c1948a79d8fff0e062d8` |

**Firma:** `apksigner verify --print-certs` sobre los dos da un firmante,
`CN=Cotizapp Demo, OU=Capstone, O=Duoc UC, L=Santiago, C=CL`, con SHA-256 de
certificado `6ce373ad5c698f659cf2860d3d448a62d8bf42926ff1e3b4906d2cf79aa75230`.
Es el mismo del +7 y el `applicationId` no cambió
(`cl.cotizapp.cotizapp_mobile`), así que el +8 **se instala encima del +7**
sin desinstalar.

**Manifiesto** (`aapt2 dump badging` y `dump xmltree`):

- **sin el permiso `CAMERA`:** la foto la saca la app de cámara del sistema
  (intent `IMAGE_CAPTURE`), que no necesita que Cotizapp lo pida;
- `uses-feature android.hardware.camera` con `required=false`: el APK se
  puede instalar en equipos sin cámara (ahí quedan galería, PDF y texto);
- `<queries>` con `android.media.action.IMAGE_CAPTURE`, que Android 11+ exige
  para encontrar la app de cámara.

### Cómo se compiló en un worktree

El agente mobile compiló en su worktree, que no trae `key.properties` ni la
keystore (no se versionan). Los **enlazó** desde la carpeta principal
(`android/key.properties` y `android/cotizapp-demo.jks`), compiló y los
**desenlazó**; nunca los copió ni imprimió su contenido. Para verificar la
firma, `apksigner` necesita el Java de Android Studio
(`JAVA_HOME=/snap/android-studio/current/jbr`, con su `bin` en el `PATH`).
El procedimiento quedó en el
[README de mobile](../../apps/mobile/README.md#en-un-worktree).

## Cómo se probó

- **Emulador Pixel 8** (agente mobile): Cargar lista con IA → **Sacar foto**
  abre la cámara del sistema, que en el emulador entrega la escena simulada.
- **Al documentar** (2026-12-12): se recalcularon tamaño y SHA-256 de los
  dos archivos (`ls -l`, `sha256sum`), coinciden con la tabla; se repitió
  `apksigner verify --print-certs` (firmante y certificado de arriba) y
  `aapt2 dump badging` (versionCode 8, versionName 1.0.0, ningún
  `uses-permission` de `CAMERA`, `uses-feature-not-required` de la cámara).

## Pendiente

- Probar el +8 de QA en el teléfono de la demo. La lectura con IA real
  necesita `ANTHROPIC_API_KEY` en QA; sin ella la app avisa "no está
  configurada", que no es un error de la app.

## Archivos

- **`apps/mobile/pubspec.yaml`:** versión 1.0.0+8.
- **`apps/mobile/README.md`:** Demo, Generar el APK (En un worktree,
  `apksigner`), Firma, Instalar y APK entregados.
- **`docs/epicas/EPICA-KAN-87-app-mobile.md`:** estado, fila de KAN-236 y
  párrafo de los APK.
- **`docs/desarrollo/DEMO-12-12.md`** y
  **`docs/desarrollo/DEMO-12-12-CHECKLIST-QA.md`:** el nombre del APK.
- **Esta entrada** y su fila en `cambios/README.md`.
