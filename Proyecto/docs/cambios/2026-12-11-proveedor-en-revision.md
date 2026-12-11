# El proveedor nuevo entra en revisión, sube sus documentos y el admin los abre con permisos

**Fecha:** 2026-12-11 · **Épica:** KAN-88 (plataforma) · **Ticket:** KAN-259 ·
**Rama:** `kan-259-proveedor-revision` · **Sin migración**

## Antes

Un proveedor nuevo **nunca podía ser aprobado**:

1. El registro (`/vender`) dejaba la organización `en_revision`.
2. El login (`login.use-case.ts`) rechazaba toda organización que no
   estuviera activa (`403 USUARIO_NO_ACTIVO`).
3. Subir documentos (`POST /proveedor/documentos`) exige sesión.
4. Aprobar exige los tres documentos aprobados (`409 REQUISITOS_INCOMPLETOS`).

Los proveedores de la demo funcionaban porque el seed trae sus documentos.
Además, no había forma de abrir un documento: en QA nginx responde 404 a todo
lo que no sea foto de producto, y en local el backend los servía sin
autenticación ([era la decisión abierta 19](../decisiones/DECISIONES-CERRADAS.md#documentos-del-proveedor-por-un-endpoint-con-permisos-era-la-abierta-19)).

## Qué cambió

### Backend y paquetes

- **Login** (`puedeIniciarSesion`): entra la organización activa y también
  el proveedor `en_revision`. El suspendido y el cliente o interno no activo
  siguen con `403 USUARIO_NO_ACTIVO`. El comprador no cambia.
- **`usuario.organizacion.estado`** en `POST /auth/login` y `GET /auth/me`
  (`OrganizacionSesionDto`, aditivo).
- **Bloqueo central** (`verificar-permisos.use-case.ts`):
  `exigirOrganizacionOperativa` lee el estado de la organización **de la
  base** (no del JWT). Lo aplican `requirePermiso` y el nuevo `requireSesion`:
  - proveedor en revisión: `403 PROVEEDOR_EN_REVISION`;
  - proveedor suspendido: `403 PROVEEDOR_SUSPENDIDO` (**cambio**: antes un JWT
    vigente de un proveedor suspendido seguía funcionando hasta vencer).
- **Lista blanca** (`requirePermisoEnRevision` en `plugins/auth.ts`): solo
  `GET/POST /proveedor/documentos`, `GET /proveedor/documentos/:id/archivo` y
  `GET/PATCH /proveedor/perfil`, más `GET /auth/me`. Todo lo demás responde
  403: ofertas, importar Excel o IA, ventas, clientes, demanda, cobertura,
  inventario, tokens y webhook, calificaciones, alertas, estadísticas y
  liquidaciones. `GET /despachos/cotizar` pasó de `requireAuth` a
  `requireAuth + requireSesion`.
- **API de integración:** el token de un proveedor en revisión responde
  `403 PROVEEDOR_EN_REVISION` (`autenticarTokenApi`).
- **Descarga con permisos** (`leerArchivoDocumento`, `lib/archivo-documento.ts`):

  ```bash
  # El dueño (también en revisión). Ajeno o inexistente: 404 DOCUMENTO_NO_ENCONTRADO.
  curl -s -D - $API/proveedor/documentos/14/archivo -H "authorization: Bearer $TOKEN" -o doc.pdf
  # HTTP/1.1 200 · content-type: application/pdf
  # content-disposition: inline; filename="carpeta-tributaria-14.pdf" · cache-control: no-store

  # Admin con aprobar_proveedor (parcial o total). El documento debe ser del proveedor de la URL.
  curl -s $API/proveedores/12/documentos/14/archivo -H "authorization: Bearer $TOKEN_ADMIN" -o doc.pdf
  # 404 ARCHIVO_NO_DISPONIBLE si la URL guardada no es del almacén (las del seed) o el archivo no existe
  ```

  El archivo se lee con el puerto `AlmacenArchivos`, que suma `leer(clave)` y
  `claveDeUrl(url)` (`AlmacenLocal` no sale de la raíz). Solo se sirven claves
  bajo `proveedores/<id>/documentos/`, con el Content-Type por firma binaria
  y un nombre armado por el servidor. La descarga del admin queda en el log
  del backend: no va a `auditoria_log` porque su enum no tiene una acción
  "ver" y agregarla pide migración.
- **El backend ya no sirve `/uploads/proveedores/...`** en local
  (`allowedPath` en `server/app.ts`), igual que nginx en QA. Las fotos de
  producto siguen públicas.
- **Mensaje del registro:** "Recibimos tu solicitud. Ya puedes ingresar con
  tu correo y clave para subir tus documentos; …".

### Cómo se garantiza el 403 en todas las rutas

`apps/backend/src/routes/proveedor-en-revision.test.ts` recorre **todas** las
rutas de `routes/index.ts` (se exportó `routes`) con un proveedor en revisión
que tiene todos los permisos en `total`:

- toda ruta con `requireAuth` fuera de la lista blanca debe responder
  `403 PROVEEDOR_EN_REVISION` (hoy son más de 80 combinaciones de método y
  ruta);
- toda ruta de la lista blanca debe existir, llevar `requireAuth` y dejar
  pasar;
- toda ruta sin `requireAuth` debe estar clasificada como pública o con otra
  autenticación. Una ruta nueva hace fallar la prueba hasta clasificarla.

### Catálogo, búsqueda y comparador

Revisados, sin cambios: `DrizzleCatalogoRepository` ya filtra
`org.estado = 'activa'` en el listado, la búsqueda, la ficha con el
comparador y el resumen, y el checkout rechaza un proveedor no activo
(`PROVEEDOR_NO_DISPONIBLE`). Además, un proveedor en revisión no puede
publicar ofertas.

### Ecommerce

- `/vender`: la confirmación dice que ya puede ingresar y tiene el botón
  **Ingresar y subir documentos** (`/ingresar?returnUrl=/proveedor/documentos`).
- **Panel en revisión:** aviso "Cuenta en revisión" con **Revisar si ya está
  aprobada** (relee `/auth/me`), solo las pestañas Documentos y Perfil de
  empresa, y los tres documentos con su estado (falta, en revisión, aprobado,
  rechazado con motivo).
- **Ver** en cada documento (también en el panel activo): blob desde
  `GET /proveedor/documentos/:id/archivo` en una pestaña nueva.
- `proveedorEnRevisionGuard`: lista blanca (documentos y perfil); lo demás
  redirige a `/proveedor/documentos`. El perfil en revisión no llama a
  `/alertas/proveedor`.
- `USUARIO_NO_ACTIVO` (suspendido) tiene un texto nuevo.

### Admin-site

- **Ver documento** en la ficha del proveedor (blob desde el endpoint de
  admin; un documento del seed dice "Este documento no tiene archivo (dato de
  ejemplo)").
- **Para aprobar faltan: …** con el motivo por documento (sin subir,
  pendiente de revisión o rechazado), y **Aprobar proveedor** deshabilitado
  con la explicación.

### App móvil

- La sesión guarda `organizacion.estado` (sin el campo, `activa`).
- El distribuidor en revisión va a `/en-revision`: "Tu cuenta está en
  revisión. Sube tus documentos desde la web en cotizapp.duckdns.org", con
  **Cerrar sesión**. El fake sigue la misma regla de login que el backend. Sin
  cambios en los indicadores de carga.

## Por qué así

- **Lista blanca y no lista negra:** una ruta nueva con `requirePermiso` queda
  cerrada para el proveedor en revisión sin que nadie se acuerde. Va en
  `requirePermiso`, y no en un hook global, por la regla de `preHandler` por
  ruta; `requirePermiso` ya leía el usuario de la base, así que no agrega
  consultas.
- **Endpoint en vez de esperar Spaces:** cierra el flujo hoy sin
  infraestructura nueva. Cuando exista el bucket privado, el endpoint puede
  redirigir a una URL firmada sin cambiar el contrato.

## Correo de aprobación

No existe un correo que avise al proveedor cuando se aprueba (no se agregó
ahora): se entera al ingresar o con **Revisar si ya está aprobada**.

## Cómo se probó

- `pnpm lint` y `pnpm check-types` en verde. Pruebas: domain 13, application
  534, backend 229 (incluye la prueba que recorre las rutas),
  infrastructure 211 contra una base local propia sembrada, ecommerce 203,
  admin-site 210, `flutter analyze` sin problemas y `flutter test` 209.
- Prueba de punta a punta en local (base propia `cotizapp_kan259`, backend en
  `:8000`, ecommerce en `:4200` y admin en `:4300`): registrar un proveedor,
  ingresar al panel en revisión, subir los tres PDF, `POST /ofertas` con 403
  `PROVEEDOR_EN_REVISION`, abrir los documentos como admin, aprobarlos,
  aprobar la empresa y volver a ingresar con el panel completo. Capturas en
  `/home/smyca/Desktop/PROJECTS/cotizapp-demo/proveedor-revision/`.

## Para la demo y QA

- `contacto@laspalmas.test` (en revisión) **ahora entra** al panel en
  revisión en la web y a la pantalla de revisión en la app. Sus documentos del
  seed tienen URL de ejemplo: **Ver** dice que no hay archivo. Para mostrar
  **Ver**, sube uno nuevo desde su panel.
- Sin migración ni variables nuevas.

## Archivos

- `packages/domain/src/dtos/cuenta.dto.ts`, `src/services/almacen-archivos.ts`
- `packages/application/src/use-cases/{login,registro,verificar-permisos,documentos-proveedor,integracion}*.ts` y sus pruebas
- `packages/infrastructure/src/storage/almacen-local{,.test}.ts`
- `apps/backend/src/plugins/auth.ts`, `src/server/app.ts`,
  `src/lib/archivo-documento.ts`, `src/routes/index.ts`,
  `src/routes/panel-proveedor/index.ts`,
  `src/routes/proveedores/{document-file,index}.ts`,
  `src/routes/despachos/cotizar.ts`,
  `src/routes/proveedor-en-revision.test.ts` y pruebas de `auth`,
  `panel-proveedor` y `proveedores`
- `apps/ecommerce/` (sesión, guard, panel, documentos, perfil, `/vender`,
  `/ingresar`), `apps/admin-site/src/app/features/proveedores/`,
  `apps/mobile/` (sesión, router, `cuenta_en_revision_page.dart`)
- Docs: `CLAUDE.md` (Auth), READMEs de backend, ecommerce, admin-site,
  mobile, domain e infrastructure, `decisiones/` (la 19 pasa a cerradas),
  `negocio/INCORPORACION-DE-PROVEEDORES.md`,
  `desarrollo/CUENTAS-DE-PRUEBA.md`, `arquitectura/INFRA-COMO-CODIGO.md`,
  `arquitectura/ESCALADO.md` y `epicas/` (KAN-88).
