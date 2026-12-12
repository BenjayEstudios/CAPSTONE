# apps/admin-site

Frontend Angular. Interfaz de **administración del sitio** (equipo interno
Cotizapp) — separada de `apps/ecommerce` porque sirve un rol distinto
(administrador) y no debe compartir build/deploy con el frontend de clientes.

## Estructura

```
src/
├── app/
│   ├── app.config.ts     # providers raíz (router, HttpClient, etc.)
│   ├── app.routes.ts       # rutas raíz — cada feature se registra acá (lazy)
│   ├── app.component.*      # shell de la app
│   ├── core/                 # transversal: cliente API, estado de sesión,
│   │                           guards de rol, interceptors de auth
│   ├── features/               # una carpeta por feature de negocio
│   └── shared/                   # componentes/pipes de UI reutilizables
└── environments/                   # environment.ts (prod) / environment.development.ts
```

## Cómo correrlo

Requiere Angular CLI instalado globalmente (`pnpm add -g @angular/cli`) o
usar `pnpm dlx ng` como alternativa.

```bash
pnpm install
pnpm dev     # ng serve, puerto 4300 por defecto, apunta a apps/backend en :8000
pnpm build
pnpm test
```

Puerto 4300 (distinto del 4200 de `apps/ecommerce`) para poder correr ambos
frontends en paralelo con `pnpm dev` desde la raíz.

## Dónde va cada cosa

- Tipos/DTOs compartidos con el backend → idealmente reutilizar
  `@cotizapp/domain` (TypeScript puro, sin dependencias de servidor).
- Sesión del administrador → `core/state/session.state.ts` + guards en `core/`.
- Nada de lógica de negocio del backend acá — eso vive en `apps/backend` +
  `packages/application`.

## Logo y favicon

`shared/ui/marca.component.ts` dibuja la marca desde archivos SVG, no en línea.

- **Componentes:**
  - `app-marca` muestra el logo horizontal. `claro` elige la variante para fondo oscuro y `tamano` es el alto en px.
  - `app-logo` muestra el isotipo solo.
- **Dónde se usa:** el lateral, la barra superior móvil y el login son marinos, así que los tres usan `claro`.
- **Archivos:** en `src/marca/`, servidos en `/marca/`. `src/favicon.svg`, `favicon.ico` y `apple-touch-icon.png` van en la raíz. Salen de `docs/diseno/logo/`, que es la fuente; no se editan acá.

## Indicador de carga (KAN-260)

`shared/ui/cargando.component.ts` (`<app-cargando>`) es la misma pieza que en el ecommerce: el isotipo con la C que gira, en SVG en línea.

- **Al abrir:** cubre "Validando sesión...".
- **Cargas de dashboards, listados y detalles:** `<app-cargando texto="Cargando órdenes…" />`, a 72 px.
- **Línea chica:** `tamano="mini"` con `texto`.
- **Botones en espera:** `tamano="mini" sobreOscuro` junto a la etiqueta ("Guardando…").

El atenuado de la tabla que se recarga (`.tabla-wrap.cargando`) se queda. Criterios en `docs/diseno/IDENTIDAD-VISUAL.md#indicador-de-carga`.

## Dashboard según el rol (KAN-223)

`features/dashboard/` elige qué mostrar con `vistaDashboard(permisos)` (en
`dashboard.util.ts`), leyendo la matriz de permisos de la sesión, no el código
del rol:

- `ver_todas_ordenes` → dashboard de la plataforma (`GET /dashboard/resumen`,
  `/estadisticas/plataforma`): admin_general y soporte.
- `crear_producto`, o `cargar_imagenes` en total, sin órdenes → dashboard de
  catálogo (`DashboardCatalogoComponent`, `GET /dashboard/catalogo`): salud del
  catálogo y búsquedas sin resultado. Es el del editor de catálogo.
- Ninguno → bienvenida.

Los paneles "Salud del catálogo" y "Búsquedas sin resultado" son componentes
propios (`salud-catalogo.component`, `busquedas-sin-resultado.component`) que
comparten los dos dashboards.

## Plantillas de correo (KAN-234)

`features/plantillas-correo/`: lista de los correos del sistema (activa,
editada), editor de asunto, cuerpo HTML y texto alternativo con las
variables del evento para insertar donde está el cursor, vista previa con
datos de ejemplo (la arma el backend con el mismo render del envío, con
debounce, dentro de un `iframe` con `sandbox` vacío), activar o desactivar,
restaurar el original y "Enviar prueba". Se ve con `cambiar_permisos` (el
backend exige `total`).

"Enviar prueba" (2026-12-11) parte con el correo del admin conectado y acepta
hasta 5 correos separados por coma (`leerDestinatarios` en
`plantillas-correo.util.ts`: sin espacios ni repetidos, avisa un correo mal
escrito o más de 5 sin llamar al backend) y los manda como lista en `para`.
Sale un solo correo con todos en «Para»; si el backend tiene
`MAIL_REDIRIGIR_A`, la prueba va a esas casillas.

Desde el 2026-12-11 la vista previa es el correo completo con el diseño de
Cotizapp, con selector **Escritorio · 680 px / Móvil · 375 px**. El cuerpo
que se edita es HTML parcial: el encabezado, los estilos y el pie los agrega
el backend. Las variables de bloque (detalle, botones), que arma el sistema,
llevan la marca **Bloque** (`docs/desarrollo/CORREO-DISENO.md`).

## Recuperar la contraseña y campos de contraseña (2026-12-12)

- **Rutas públicas** (sin guard, con o sin sesión), en `features/recuperar-clave/`:
  - `/recuperar-clave`: pide el correo y llama a `POST /auth/recuperar`. El mensaje es siempre el mismo, exista o no la cuenta. Un 429 (`RATE_LIMIT`) dice cuánto esperar si llega `Retry-After`.
  - `/restablecer-clave?token=…`: el backend arma este enlace con `ADMIN_SITE_URL`. Pide la contraseña nueva dos veces, con el indicador en vivo de requisitos, y llama a `POST /auth/restablecer`. Si sale bien, vuelve a `/login?motivo=clave-actualizada` con el aviso "Tu contraseña se actualizó…". `ENLACE_INVALIDO` muestra "Pedir un enlace nuevo"; sin token, avisa que el enlace llegó incompleto.
- **Login:** enlace "¿Olvidaste tu contraseña?". El marco Laguna (hero y tarjeta) es `features/login/pantalla-acceso.component` y el contenido común de la tarjeta está en `features/login/acceso.css`. Lo comparten las tres pantallas.
- **Interceptor:** `RUTAS_API_PUBLICAS` (login, recuperar, restablecer) van sin token y su 401 no redirige al login.
- **`shared/ui/campo-clave.component.ts`** (`<app-campo-clave para="id">`): envuelve el `<input type="password">`, que conserva su `formControlName`, y agrega el botón ojito. El botón es `type="button"`, con `aria-label` Mostrar/Ocultar contraseña, `aria-pressed`, `aria-controls`, 44 px y SVG en línea. Va en todos los campos de contraseña; el código 2FA no lo lleva.
- **`shared/ui/requisitos-clave.component.ts`** (`<app-requisitos-clave [clave]>`): lista cada requisito de `evaluarClave()` con ícono y el texto "cumplido"/"pendiente" para lectores de pantalla, en `aria-live="polite"`.
- **`shared/validacion/validadores.ts`:** `rutValidator`, `telefonoValidator`, `claveValidator`, `clavesIgualesValidator` y los mensajes `mensajeRut` y `mensajeTelefono`. Las reglas no se duplican: vienen de `packages/domain/src/validaciones/reglas-cuenta.ts`, con el alias `@cotizapp/reglas-cuenta` de `tsconfig.json`.
- **Usuarios:**
  - en crear y editar, cada campo muestra su error debajo, al salir del campo o al intentar guardar;
  - el RUT, solo al crear y opcional, exige el dígito verificador y se formatea al salir (`12.345.678-5`);
  - el teléfono chileno es opcional, con placeholder `+56 9 1234 5678`;
  - al backend van normalizados: RUT `12345678-5` y teléfono `+56 9 1234 5678`, o `null` si se borra al editar.

## Estado actual

Scaffold mínimo, sin features implementadas. Ver
[docs/arquitectura/ARQUITECTURA.md](../../docs/arquitectura/ARQUITECTURA.md#admin-site-appsadmin-site)
para los módulos previstos y
[docs/epicas/EPICA-KAN-86-admin-site.md](../../docs/epicas/EPICA-KAN-86-admin-site.md)
para el estado de cada ticket.
