# Mobile: diseño Laguna

**Fecha:** 2026-11-21 · **Épica:** KAN-87 · **Ticket:** — (cambio visual transversal)

La app mobile cambia de identidad visual: del esquema CMYK (tinta violeta y
magenta) pasa al diseño **Laguna**, elegido en el canvas de diseño del
proyecto (ronda 2: `Laguna-MovilLogin`, `Laguna-Comprador`,
`Laguna-Distribuidor`). No cambia ningún flujo, datasource ni endpoint.

## Por qué

El esquema anterior se veía genérico y frío para una herramienta de compras
de pymes gastronómicas. Laguna usa una paleta de agua (petróleo, turquesa,
aqua) con un acento cálido arena, y el comparador queda al centro: cada
producto muestra cuánto se ahorra eligiendo bien el proveedor.

## Qué cambió

- **Tema** (`lib/core/theme/app_theme.dart`): paleta nueva en `AppColors`
  (detalle en [IDENTIDAD-VISUAL](../diseno/IDENTIDAD-VISUAL.md)), tipografía
  **Manrope** empaquetada en `assets/fonts/manrope/` (400–800, licencia OFL,
  funciona offline), radios 16 (controles) y 18 (tarjetas), y barra inferior
  petróleo con la pestaña activa en una píldora aqua.
- **Marca** (`lib/core/widgets/marca.dart`): isotipo nuevo (cuadrado
  petróleo con dos ondas y un sol arena), `NombreCotizapp` "Coti" + "zapp"
  en aqua, `OndasLaguna`, `SolArena` y `EncabezadoLaguna` (degradado con
  ondas), que comparten el inicio del comprador y el resumen del
  distribuidor.
- **Login y splash** rehechos: héroe con degradado, ondas y sol. Etiquetas
  "Correo" y "Clave" sobre los campos, y tarjetas de acceso rápido de demo
  aqua (comprador) y arena (distribuidor). Se borraron `saludo.dart` e
  `ilustracion_productos.dart`, que eran del diseño anterior.
- **Inicio del comprador**: encabezado con saludo, iniciales de la
  organización y buscador. Las categorías van en círculos de color. Las
  tarjetas de producto muestran "Ahorras hasta $X" y traen un botón **+** que
  agrega la oferta más barata al carro sin entrar a la ficha
  (`carro/presentation/agregar_rapido.dart`). El botón también está en el
  listado.
- **Resumen del distribuidor**: encabezado con el selector Ventas / Visitas y
  la cifra principal (neto del mes con su variación, o vistas con su
  conversión). Los KPI quedan en una fila de tres tarjetas, el gráfico
  semanal usa una rampa aqua → petróleo y hay un bloque nuevo **Por
  despachar** (`por_despachar_resumen.dart`) con los 3 envíos que vencen
  primero.
- **Resto de pantallas**: los colores se renombraron
  (`tinta→petroleo`, `magenta/acento→turquesa`, `verde→exito`,
  `amarillo→arena`). Las estrellas usan `estrella` y los avisos de conexión
  usan `aviso`.
- **Android**: ícono adaptativo y legado regenerados con el isotipo nuevo
  (todas las densidades). El fondo del ícono y del splash nativo pasa a ser
  petróleo `#0B3C5D`.
- `iniciales()` pasó a `core/format/formatos.dart`, porque ahora la usan
  cuenta, inicio y el resumen.

## Diferencias deliberadas con el canvas

- En el login, el sol va más bajo, más chico y más a la derecha (112 px, a
  34 px del pie y 10 px del borde) que en el canvas (150 px, a 58 px y 40 px):
  ahí quedaba detrás del eslogan y el texto claro sobre arena no se leía.
- En las pantallas con encabezado (inicio del comprador, resumen del
  distribuidor), al hacer scroll aparece una franja petróleo detrás de la
  barra de estado (`core/widgets/barra_estado.dart`). Sin ella, los íconos
  claros quedaban sobre el contenido claro.
- En pantallas bajas, el bloque del logo del login se achica (`FittedBox`)
  en vez de desbordar.

## Retoques después de revisar todas las pantallas

Las capturas de cada pantalla de los dos perfiles se renderizaron con
`flutter test`, con Manrope y los íconos cargados, a tamaño Pixel 8.

- Los textos que no heredan la fuente del tema salían en Roboto en el
  teléfono:
  - el selector Ventas / Visitas, cuyo `textStyle` de botón no se mezcla con
    el tema;
  - los ejes y las etiquetas de los gráficos (`TextPainter`).

  Ahora fuerzan `fontFamily: 'Manrope'`.
- Quedaban colores fijos del diseño anterior: el rojo y el ámbar en alertas,
  los estados y los gráficos; el verde del check del pago; y el gris de la
  grilla de los gráficos. Pasaron a `alerta`, `aviso`, `estrella`, `exito` y
  `texto`. La pasarela simulada conserva a propósito su gris de página
  externa.
- En las tarjetas de producto, el plazo usa un espacio duro, para que "24 h"
  no se parta en dos líneas.

## Pruebas

`flutter analyze` y `flutter test` están limpios (103 tests). Se ajustaron
los tests que buscaban los campos del login por su etiqueta (ahora se buscan
por `Key('login-correo')` y `Key('login-clave')`) y los textos del saludo
anterior. El APK de demo `dist/cotizapp-demo-1.0.0.apk` se regeneró con el
diseño nuevo y se probó instalado en el emulador.

## Archivos

- **Nuevos**:
  - `apps/mobile/assets/fonts/manrope/` (5 `.ttf` + `OFL.txt`)
  - `apps/mobile/lib/core/widgets/barra_estado.dart`
  - `apps/mobile/lib/features/carro/presentation/agregar_rapido.dart`
  - `apps/mobile/lib/features/estadisticas/presentation/por_despachar_resumen.dart`
- **Borrados**:
  - `apps/mobile/lib/features/auth/presentation/saludo.dart`
  - `apps/mobile/lib/features/auth/presentation/ilustracion_productos.dart`
- **Modificados**:
  - `apps/mobile/pubspec.yaml`
  - `apps/mobile/lib/core/`: `theme/app_theme.dart`, `widgets/marca.dart`,
    `widgets/graficos.dart`, `format/formatos.dart`,
    `router/app_router.dart`, `router/perfil_shell.dart`
  - Pantallas de `apps/mobile/lib/features/`: auth, catalogo, carro,
    checkout, ordenes, estadisticas, calificaciones, alertas y conexion
  - `apps/mobile/android/app/src/main/res/`: `values/colors.xml`,
    `drawable/ic_launcher_background.xml` y `mipmap-*/ic_launcher*.png`
  - Tests de `apps/mobile/test/features/`: auth, carro, catalogo, ordenes
    y panel
