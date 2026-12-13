# APK 1.0.0+7 con la pantalla del distribuidor en revisión

- **Fecha:** 2026-12-11
- **Épica:** KAN-87 (app mobile)
- **Ticket:** KAN-259. La pantalla entró con el commit `258be78`; el
  detalle del cambio está en la
  [entrada del proveedor en revisión](2026-12-11-proveedor-en-revision.md).
- **Autor:** agente mobile

## Qué cambió

- **Versión 1.0.0+7** en `pubspec.yaml`: se instala encima de la +6.
- **Dos APK nuevos** para la demo, con todo lo de la +6 (logo nuevo y la C
  que gira en las cargas, KAN-260) más la pantalla del distribuidor en
  revisión: un proveedor cuya organización está `en_revision` entra, pero
  en vez de la barra del distribuidor ve "Tu cuenta está en revisión", con
  el nombre de su empresa, el aviso de subir los documentos desde la web y
  **Cerrar sesión**.
- **Ningún código cambió** en este paso: solo la versión, los APK y la
  documentación.

### APK

Están firmados con la keystore de la demo en la carpeta principal. Quedaron
en `~/Desktop/PROJECTS/cotizapp-apk/`, sin borrar los anteriores.

| Archivo | Versión | API | Tamaño | SHA-256 |
|---|---|---|---|---|
| `cotizapp-qa-2026-12-12-v7.apk` | 1.0.0+7 (versionCode 7) | `https://cotizapp.duckdns.org/api` (`USE_FAKES=false`) | 59.966.889 bytes (60,0 MB) | `314fcf4c35c6f8029b1b99d148083a7053dd15140b00daa8733f900bc040157f` |
| `cotizapp-fake-2026-12-12-v7.apk` | 1.0.0+7 (versionCode 7) | Ninguna (`USE_FAKES=true`, reloj fijo en el 18-11-2026) | 60.556.713 bytes (60,6 MB) | `c6e58a7d2db8da520145b273c0bab2650218747165ef9bc3fc35fe281495ff07` |

`apksigner verify --print-certs` sobre los dos dio un firmante,
`CN=Cotizapp Demo, OU=Capstone, O=Duoc UC, L=Santiago, C=CL`, con el SHA-256
de certificado `6ce373ad5c698f659cf2860d3d448a62d8bf42926ff1e3b4906d2cf79aa75230`,
el mismo de los APK anteriores.

En el `libapp.so` (arm64):

- el de QA trae `cotizapp.duckdns.org/api` y el fake no;
- los dos traen el texto de la pantalla de revisión, que el +6 no tenía.

**En QA**, la pantalla necesita el backend de KAN-259 desplegado. Si no
está, `contacto@laspalmas.test` no entra: el login responde
`403 USUARIO_NO_ACTIVO` y la app muestra "Tu cuenta todavía no está activa".
El resto de la app funciona igual que con la +6.

## Cómo se probó

- **`flutter analyze`:** sin problemas.
- **`flutter test`:** 216 en verde y 2 saltados, los de integración, que
  piden `API_LOCAL`. Los de la pantalla de revisión pasan:
  - `login_flow_test.dart`: el proveedor en revisión ve la pantalla y puede
    cerrar sesión; con la sesión guardada abre directo en ella;
  - `redireccion_test.dart`: el distribuidor en revisión solo ve su pantalla
    y nadie más entra a ella.
- **Emulador Pixel 8, con el APK fake +7** instalado (versionCode 7):
  - **Los Andes**, con la tarjeta de acceso rápido: entra al Resumen
    normal (octubre, $378.249 neto). En un arranque en frío con la sesión
    guardada se grabó la pantalla: el splash con la C girando bajo el logo
    y el Resumen cargando con el isotipo en cada sección;
  - **Las Palmas** (`contacto@laspalmas.test`): entra y ve la pantalla de
    revisión. Al cerrar y reabrir la app vuelve a ella, y **Cerrar sesión**
    lleva al login;
  - de paso, una clave mal tecleada mostró "Correo o clave incorrectos.".

  Al terminar se desinstaló la app y se apagó el emulador.

Capturas en `~/Desktop/PROJECTS/cotizapp-demo/loading/`, fuera del repo:

- `app-v7-01-login.png`: el login con las tarjetas de acceso rápido;
- `app-v7-02a-splash-cargando.png`: el splash con la C girando;
- `app-v7-02b-resumen-cargando.png`: el Resumen de Los Andes cargando;
- `app-v7-03-resumen-los-andes.png`: el Resumen cargado;
- `app-v7-04-cuenta-en-revision.png`: la pantalla de revisión de Las Palmas;
- `app-v7-05-login-tras-cerrar-sesion.png`: el login después de **Cerrar
  sesión**.

## Pendiente

- **El APK de QA +7 no se instaló.** Comparte el código del fake probado.
  Falta probar la pantalla de revisión contra QA cuando tenga el backend de
  KAN-259.
- **En la pantalla de revisión**, los íconos de la barra de estado salen
  claros sobre el fondo claro y casi no se ven. Es cosmético y no se cambió
  antes de la demo.

## Archivos

- **`apps/mobile/pubspec.yaml`:** versión 1.0.0+7.
- **`apps/mobile/README.md`:** Demo, Instalar y APK entregados.
- **`docs/epicas/EPICA-KAN-87-app-mobile.md`:** estado y párrafo de los APK.
- **`docs/desarrollo/DEMO-12-12-CHECKLIST-QA.md`** y
  **`docs/desarrollo/DEMO-12-12.md`:** el nombre del APK.
- **Esta entrada.** Su fila en `cambios/README.md` la agrega el agente docs.
