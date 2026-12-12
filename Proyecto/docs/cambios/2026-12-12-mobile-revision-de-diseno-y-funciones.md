# App mobile: revisión de diseño y funciones de la revisión del 12-12

- **Fecha:** 2026-12-12
- **Épica:** KAN-87 (app mobile)
- **Ticket:** — (observaciones de Samuel para la presentación del 12-12)
- **Autor:** agente mobile
- **Contratos:** "Cuenta y seguridad", "Documentos del proveedor y
  liquidaciones" y "Órdenes de venta del proveedor" del agente backend
  (2026-12-12). La forma que usa la app quedó en
  [`apps/mobile/API_CONTRACT.md`](../../apps/mobile/API_CONTRACT.md#endpoints-del-2026-12-12).

Samuel pidió revisar el diseño de toda la app ("en una pantalla vi dos
loadings") y sumar lo que aplica a la app de su lista de observaciones.

## A. Revisión de diseño

| Hallazgo | Dónde | Cómo quedó |
|---|---|---|
| **Dos cargas a la vez** | Inicio del comprador: categorías y destacados tenían un isotipo cada uno | Una sola carga hasta que llegan las dos (`primeraCargaPendiente` en `core/widgets/estado_views.dart`) |
| **Dos cargas a la vez** | Resumen del distribuidor: KPIs del mes y venta semanal | Una sola carga en la primera lectura; al cambiar de mes solo recargan los KPIs |
| **Dos cargas a la vez** | Carro: tirar para refrescar mostraba el RefreshIndicator y la barra fina de guardado | La barra fina sale solo al guardar un cambio (`copyWithPrevious(isRefresh: false)` → `isReloading`) |
| Varios isotipos girando | Pedido con varios envíos despachados: "Consultando el seguimiento…" con un isotipo por envío | Texto quieto con un ícono; la pantalla ya tuvo su carga |
| **Barra de estado mal** | Distribuidor en revisión: sin encabezado ni estilo propio, heredaba los íconos blancos del login sobre fondo claro (no se veían) | Encabezado Laguna con `BarraEstadoLaguna` (íconos claros sobre petróleo), como el Inicio y el Resumen |
| Desborde a 360 dp con letra al 130 % | Login ("Acceso rápido de demo"), selector Ventas/Visitas del Resumen, tarjeta de orden ("Listo para retiro"), fila del carro (cantidad, quitar y total) | Texto flexible, opciones a media fila, folio con `Expanded`, controles del carro en `Wrap` con el total |
| Nombre largo | Tarjeta de Cuenta | Máximo 2 líneas con puntos suspensivos |

Además:

- **Modo oscuro:** la app no tiene tema oscuro (solo `theme`, sin
  `darkTheme`), así que se ve igual con el teléfono en modo oscuro. No se
  agregó: los colores de marca están pensados sobre fondo claro.
- **Tablet (1280 × 800):** las pantallas no se desbordan; el contenido
  ocupa el ancho completo.
- **Tamaños táctiles:** los botones nuevos respetan 44-48 dp de alto
  ("¿Olvidaste tu contraseña?" con 44 dp mínimo).
- Test `test/features/diseno/pantallas_tamanos_test.dart`: recorre las
  pantallas de los dos perfiles y del distribuidor en revisión en 360 × 640
  con letra al 130 % y en 1280 × 800, y falla con cualquier desborde.
  `una_sola_carga_test.dart` mira cuadro a cuadro (con latencia en los
  fakes) que nunca haya más de una carga; con el Inicio anterior da 2.

## B. Funciones

### Cuenta y seguridad (feature nueva `cuenta`)

1. **Ojito en todos los campos de contraseña:** `CampoClave`
   (`core/widgets/campo_clave.dart`), usado en el login y en Cambiar
   contraseña. El login dice "Contraseña" (como la web).
2. **Política de contraseña** (12 a 72 caracteres, mayúscula, minúscula,
   número y símbolo; `core/format/politica_clave.dart`, mismos textos que la
   web) con **indicador en vivo** (`IndicadorPoliticaClave`) en Cambiar
   contraseña. El login no la valida. En la app no hay registro ni
   restablecer: se hacen en la web.
3. **RUT y teléfono:** `RutInputFormatter` pone puntos y guion mientras se
   escribe y `validarRut` revisa el dígito verificador (módulo 11); se manda
   la forma canónica `12345678-5`. El teléfono lleva `+56` fijo y agrupa los
   9 dígitos (`9 1234 5678`); se manda `+56 9 1234 5678`, y `null` si queda
   vacío. Aplican en Mi perfil y en el RUT de la factura del checkout.
4. **Recuperar contraseña:** "¿Olvidaste tu contraseña?" en el login abre
   `/recuperar-clave` (pública), con el correo ya escrito. `POST
   /auth/recuperar` responde lo mismo exista o no la cuenta; el aviso dice
   que el enlace se abre en el navegador, vence en 30 minutos y sirve una
   vez (la web fija la clave nueva).
5. **Mi perfil** (Cuenta → Mi perfil, `GET/PATCH /cuenta/perfil`): datos
   personales y, el comprador, los de su empresa (razón social, RUT, nombre
   de fantasía, giro, teléfono); la dirección principal se muestra. Al
   distribuidor los datos de la empresa se le muestran solo para leer.
   **Cambiar contraseña** (`POST /cuenta/contrasena`) para los dos perfiles.

### Comprador

6. **Sin stock no se muestra:** las ofertas con cupo 0 salen de la ficha (y
   del listado en el fake); "sin cifra" sí se muestra. El distribuidor ve
   "Sin cupo: los compradores no la ven hasta que le subas el cupo".
   **Despacho vs. retiro:** cada oferta del comparador tiene un bloque
   "Despacho a domicilio · $3.990 · gratis desde $X" y "Retiro en bodega ·
   sin costo", con check o cruz según lo ofrezca. **Imágenes completas:**
   `BoxFit.contain` sobre blanco en la ficha, las tarjetas y Mis ofertas.

### Distribuidor

7. **Órdenes:**
   - **detalle** (tocar una orden) ampliado con `GET
     /proveedor/ventas/:envioId`: contacto del cliente, productos anulados
     con su motivo, monto anulado, calificación del comprador e historial.
     Si la ruta no existe (backend anterior), sigue con la orden sola;
   - **badge** "por preparar" en la pestaña Órdenes (`GET
     /proveedor/ventas/resumen`, cada 45 s; si da 404, cuenta con `GET
     /ordenes`) y **aviso de orden nueva** con "Ver";
   - **filtros:** búsqueda por folio, cliente o producto y chips Vigentes,
     Por preparar, En preparación, Despachados o listos, Entregados,
     Cancelados y Todas, con contadores;
   - **anular productos con motivo** (sin stock, producto dañado, error de
     precio, otro con detalle) antes de despachar: `POST
     /proveedor/ventas/:envioId/anular`. Muestra cuánto se devuelve (y que
     el envío se cancela si se anula todo).
   - **Calificaciones:** además de Reseñas, cada orden muestra la suya.
8. **Documentos** (Alertas o Cuenta → Documentos de la empresa, `GET
   /proveedor/documentos`): estado por documento (aprobado, en revisión,
   rechazado con su motivo, sin subir), vigencia y resumen. "Inicio de
   actividades" reemplaza a "Carpeta tributaria" (también en las alertas).
   El distribuidor en revisión ve lo mismo en su pantalla. Se suben desde la
   web: la app no maneja archivos.
9. **Liquidaciones y depósito anticipado** (Alertas → Liquidaciones y
   depósito anticipado): lo entregado sin liquidar, el botón **Pedir depósito
   anticipado** con la comisión por tramos (menos de $300.000: $3.000;
   $300.000 a $1.999.999: 1,5 % con tope de $10.000; $2.000.000 o más: 1 %),
   y la lista de liquidaciones semanales y anticipadas. Confirma con el neto
   que se vio (`POST /liquidaciones/anticipada`); si cambió
   (`ACUMULADO_CAMBIO`), se recarga.

### Fakes

El modo fake cubre todo con las reglas del contrato (`core/fake/`):
`fake_cuenta.dart`, `fake_proveedor_extra.dart` (documentos y
liquidaciones) y `fake_ventas_proveedor.dart` (resumen, detalle y
anulación). Cambios en `FakeBackend`:

- la clave cambiada vale para el login;
- una línea anulada no suma al subtotal ni a la liquidación;
- el proveedor ya no cancela por PATCH de estado (`USAR_ANULACION`);
- el usuario invitado ya activado (Las Palmas) puede leer sus documentos.

En el seed todo lo entregado ya está en un corte semanal: para mostrar el
depósito anticipado, primero se marca entregado un envío (CM-10002 de Los
Andes).

## Qué depende del backend

Sin el backend del 12-12, la app sigue funcionando como antes: el badge cae
a `GET /ordenes`, el detalle de la orden queda sin anulaciones ni
historial y los documentos se leen en la forma anterior. Mi perfil, Cambiar
contraseña, Liquidaciones (depósito anticipado) y la anulación necesitan
las rutas nuevas en QA.

## Archivos

- `apps/mobile/lib/core/`: `format/{politica_clave,telefono,rut}.dart`,
  `widgets/{campo_clave,estado_views}.dart`, `router/{app_router,rutas,
  redireccion,perfil_shell}.dart`, `fake/{fake_cuenta,fake_proveedor_extra,
  fake_ventas_proveedor,fake_backend,fake_panel_proveedor}.dart`.
- `apps/mobile/lib/features/`: `cuenta/` y `documentos/` y `liquidaciones/`
  (nuevas); `ordenes/` (ventas del proveedor, detalle, anulación, badge,
  filtros); `auth/` (login, Cuenta, pantalla en revisión, sesión);
  `catalogo/`, `carro/`, `checkout/`, `estadisticas/`, `alertas/`,
  `ofertas/`.
- Tests nuevos: `test/core/validaciones_cuenta_test.dart`,
  `test/features/cuenta/`, `test/features/panel/proveedor_revision_12_12_test.dart`,
  `test/features/diseno/`.
- `apps/mobile/README.md`, `lib/features/README.md`, `API_CONTRACT.md`.
