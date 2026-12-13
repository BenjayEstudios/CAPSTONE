# Cuenta y seguridad: recuperar contraseña, política de contraseña, ojito, RUT y teléfono, Mi perfil y aviso del SII

**Fecha:** 2026-12-12 · **Épica:** KAN-88 (plataforma), KAN-85 (ecommerce), KAN-86 (admin) ·
**Origen:** observaciones de la revisión previa a la presentación (login, registro y usuarios) ·
**Sin migración** (no cambia el esquema)

## Por qué

En la revisión se pidieron, para la presentación del 12-12:

- **Recuperación de contraseña** para todos los usuarios ("IMPORTANTE").
  El backend y las páginas del ecommerce existían desde KAN-144/KAN-97,
  pero el admin-site no tenía las suyas: el enlace del correo de un
  administrador abría una ruta que no existía.
- **Contraseñas con validación mínima:** 12 caracteres, mayúsculas,
  minúsculas, número y símbolo. Antes bastaban 8 con letras y números.
- **Ojito** para ver la contraseña.
- **Validaciones de formato:** el RUT ya validaba el dígito verificador,
  pero no se formateaba al escribir. El teléfono se aceptaba en cualquier
  formato. En el admin, el RUT de los usuarios no se validaba.
- **Mi perfil del comprador:** no existía. El comprador no podía cambiar sus
  datos, los de facturación, su dirección ni su contraseña.
- **Aviso del SII en los PDF:** decía que la integración estaba "fuera del
  alcance del MVP", sin tildes y sin explicar cómo se hará en producción.

## Qué cambió

### Reglas de la cuenta, en un solo lugar (domain)

- **Reglas:** `packages/domain/src/validaciones/reglas-cuenta.ts` es TS puro,
  sin imports. Contiene:
  - RUT: `normalizarRut` (módulo 11), `formatearRut` y `formatearRutParcial`
    (puntos y guion mientras se escribe).
  - Teléfono chileno: `normalizarTelefono`, que devuelve `+56 9 1234 5678`
    (9 dígitos que empiezan en 2–9, con o sin +56).
  - Política de contraseña: `REQUISITOS_CLAVE`, `evaluarClave` y
    `erroresClave`.
- **Esquemas Zod:** `dtos/validaciones.ts` exporta `rutSchema`,
  `telefonoSchema`, `emailSchema` y `claveNuevaSchema`. Los usan:
  - el registro de comprador y de proveedor;
  - el restablecimiento de clave;
  - el cambio de clave;
  - Mi perfil;
  - la creación y edición de usuarios del admin.

  **El login no aplica la política**: las cuentas de prueba (`Cotizapp.2026`)
  siguen entrando.
- **Uso desde los frontends:** el ecommerce y el admin-site importan ese
  mismo archivo con el alias `@cotizapp/reglas-cuenta` de su `tsconfig.json`.
  No dependen del paquete `@cotizapp/domain` (no tiene `dist` en su build,
  ni en el Dockerfile de nginx). Así las reglas no se copian.
- **Clave temporal del admin:** `generarClaveTemporal` ya cumplía la
  política. Ahora un test lo comprueba.

### Recuperación de contraseña (completada)

- **Auditoría:** queda en `auditoria_log` (entidad `usuario`, acción
  `editar`) con dos operaciones:
  - `solicitar_recuperacion_clave`, solo si la cuenta existe; un fallo aquí
    no cambia la respuesta;
  - `restablecer_clave`, en la misma transacción que el cambio de la clave.
- **Rate limit de `POST /auth/recuperar`:** además del límite por IP (5 cada
  15 min), ahora hay uno **por correo** (3 cada 15 min). Así nadie puede
  llenar de correos la casilla de otra persona rotando IPs.
- **Mensajes:** con tildes. La descripción de la plantilla
  `recuperacion_clave` ahora menciona también a los administradores.
- **Admin-site:**
  - enlace "¿Olvidaste tu contraseña?" en el login;
  - rutas públicas `/recuperar-clave` y `/restablecer-clave?token=`;
  - el interceptor no redirige al login en esas llamadas.

### Mi perfil (nuevo)

- **Rutas:** `src/routes/cuenta/`, con `requireAuth` + `requireSesion`.
  Casos de uso en `application/use-cases/perfil-cuenta.use-cases.ts`.
- **`GET /cuenta/perfil`:** devuelve el usuario, la organización (con
  `editable`), la dirección principal y las direcciones usadas.
- **`PATCH /cuenta/perfil`:**
  - Cualquier rol puede cambiar nombre y teléfono.
  - Solo una organización cliente puede cambiar los datos de la empresa y la
    dirección principal. Si otra organización lo intenta: 403
    `ORGANIZACION_NO_EDITABLE`.
  - La dirección nueva es una **fila nueva** de `direccion` y no pisa la
    anterior, porque las órdenes pasadas la citan.
  - RUT de otra organización: 409 `RUT_EN_USO`.
  - Auditoría `editar_perfil_comprador` con solo lo que cambió.
- **`POST /cuenta/contrasena`:**
  - Pide la contraseña actual.
  - Responde 400 `CLAVE_ACTUAL_INCORRECTA` o 400 `CLAVE_REPETIDA`. Es 400 y
    no 401 porque un 401 cierra la sesión en los clientes.
  - Límite de 10 intentos por usuario cada 15 min.
  - Auditoría `cambiar_clave`.
- **Ecommerce:** página `/mi-perfil`, con enlace "Mi perfil" en la cabecera
  (salvo para el proveedor en revisión). Tiene cuatro tarjetas:
  - tus datos;
  - facturación (de solo lectura para el proveedor, que la edita en
    `/proveedor/perfil`);
  - dirección de despacho;
  - cambiar contraseña.

### Cambio de comportamiento en el checkout (pequeño)

`GET /carro/opciones-entrega` ahora devuelve **primero la dirección principal**
de la organización, la que se edita en Mi perfil. Antes las ordenaba por id.
Como el checkout preselecciona la primera, ahora propone la principal. No
cambian el cálculo, el pago ni las liquidaciones.

### Formularios (ecommerce y admin-site)

- **Ojito:** el componente `campo-clave` (`type="button"`, `aria-label`,
  `aria-pressed` y `aria-controls`) está en todos los campos de contraseña:
  - ecommerce: ingresar, registro, vender, restablecer y Mi perfil;
  - admin-site: login y restablecer.
- **Indicador en vivo de requisitos:** el componente `requisitos-clave`
  (ícono y texto "cumplido/pendiente") está en todo formulario de contraseña
  nueva.
- **RUT:** se formatea automáticamente al escribir y valida el dígito
  verificador.
- **Teléfono:** se valida el formato chileno y se normaliza al salir del
  campo.
- **Mensajes claros** para campos obligatorios y de formato. Los errores 400
  `VALIDACION` del backend ya vienen en español y el ecommerce los muestra.

### Aviso del SII

- **PDF de los DTE:** el pie ahora dice "Documento de demostración, sin
  validez tributaria. En producción, Cotizapp emitirá los documentos a
  través de un proveedor de facturación electrónica autorizado por el SII
  (integración vía API), no con un desarrollo propio."
  - Va con tildes, porque el PDF usa WinAnsi, que las incluye.
  - Se parte en dos líneas (`AVISO_SII` y `partirEnLineas` en
    `documento-pdf.ts`).
- **Admin-site:** el `title` del badge "Simulado" de órdenes dice lo mismo.
- **Mobile:** no tiene el texto antiguo.

## Contrato para otros clientes

El contrato para la app mobile, con rutas, cuerpos, códigos de error y las
reglas exactas, se entregó al agente mobile. Su resumen está en
`apps/backend/README.md` (secciones "Mi perfil y cambio de contrasena" y
"Cuentas"). Para la app, lo que cambia es la política de contraseña y el
teléfono: el backend rechaza `"telefono": ""`, así que hay que omitirlo.

## Cómo se probó

- **Tests:** domain, application, infrastructure (contra una base local
  sembrada), backend, ecommerce y admin-site. Los conteos están en el
  informe del agente.
- **Backend real:** se levantó en un puerto libre contra una base local
  propia y se probó:
  - login y GET/PATCH del perfil;
  - RUT malo (400) y RUT de otra organización (409);
  - cambio de clave (actual mala, débil y correcta; la vieja deja de
    servir);
  - recuperación con enlace al ecommerce (comprador) y al admin-site
    (interno), restablecimiento, reuso (`ENLACE_INVALIDO`) y el 429;
  - filas en `auditoria_log`;
  - PDF de un DTE con el aviso nuevo.
- **Capturas:** Mi perfil (1280 px y 390 px) y registro, con el ojito y el
  indicador.

## Archivos

- **Domain:**
  - `validaciones/reglas-cuenta.ts` y su test;
  - `dtos/validaciones.ts` y `dtos/perfil.dto.ts`;
  - `dtos/cuenta.dto.ts`, `dtos/usuario.dto.ts` y
    `dtos/plantilla-correo.dto.ts`;
  - `repositories/cuenta.repository.ts`.
- **Application:**
  - `perfil-cuenta.use-cases.ts` y su test;
  - `recuperacion-clave.use-case.ts`;
  - `documento-pdf.ts`;
  - tests de cuenta, MFA y documentos.
- **Infrastructure:** `repositories/cuenta.repository.ts`,
  `repositories/carro.repository.ts` y `test/cuenta.repository.test.ts`.
- **Backend:**
  - `routes/cuenta/`;
  - `routes/auth/recuperacion.ts` y `routes/auth/cuenta.test.ts`;
  - `routes/index.ts`.
- **Ecommerce:**
  - `shared/campo-clave/`, `shared/requisitos-clave/` y
    `shared/validacion/validadores.ts`;
  - `core/cuenta/` y `core/models/cuenta.models.ts`;
  - `features/cuenta/` (mi-perfil, registro, vender, ingresar, restablecer y
    specs);
  - `app.routes.ts`, `app.component.html` y `tsconfig.json`.
- **Admin-site:** `shared/ui/campo-clave` y `shared/ui/requisitos-clave`,
  `shared/validacion/`, `features/recuperar-clave/`, `features/login/`,
  `features/usuarios/`, `core/auth/auth.interceptor.ts`, `app.routes.ts`,
  `tsconfig.json` y el badge de `features/ordenes`.
- **Docs:** `CLAUDE.md` y los README de backend, domain, ecommerce y
  admin-site.
