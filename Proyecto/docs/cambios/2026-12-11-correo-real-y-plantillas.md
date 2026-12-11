# Correo real en QA y plantillas de correo administrables

**Fecha:** 2026-12-11 · **Épica:** KAN-88 (plataforma; confirmar en Jira) · **Ticket:** KAN-234

## Qué cambió

- **Plantillas en base de datos.** Tabla nueva `plantilla_correo` (migración
  `0007_kan234_plantillas_correo.sql`): una fila por correo del sistema, con
  clave de evento única, asunto, cuerpo HTML y texto alternativo con
  variables `{{variable}}`, activa, variables disponibles (JSON) y quién la
  editó. El seed carga una fila activa por correo con el mismo contenido que
  el código enviaba antes:
  - `confirmacion_compra`: al comprador cuando el pago queda aprobado;
  - `nueva_orden_proveedor`: a cada proveedor de la orden;
  - `recuperacion_clave`: compradores y proveedores que piden recuperar la clave;
  - `invitacion_usuario`: usuario interno invitado desde el admin.

  No hay más correos en el sistema: el 2FA del admin es TOTP (sin correo) y
  los documentos y reembolsos no envían correo hoy.
- **Render con respaldo.** Cada correo lleva la clave de su evento y sus
  variables. `conPlantillasCorreo` (application) busca la plantilla
  **activa** y arma asunto, HTML (valores escapados) y texto. Si no existe,
  está inactiva o la base falla, sale el texto de `correos.ts`: un correo
  nunca deja de enviarse por la plantilla.
- **Envío real.** `CorreoSmtp` acepta `SMTP_SECURE` (vacío = automático) y
  tiene timeouts para que un SMTP caído no cuelgue el retorno del pago.
  `MAIL_REDIRIGIR_A` (nuevo, opcional) manda todos los correos a una casilla
  con `[para: <destinatario>]` en el asunto. `infra/docker-compose.prod.yml`
  pasa `MAIL_DRIVER` (default `consola`, igual que antes), `SMTP_*` y
  `MAIL_REDIRIGIR_A`; documentadas en `infra/.env.example`.
- **Admin-site:** módulo **Plantillas de correo** (`cambiar_permisos`):
  lista, editor con variables para insertar, vista previa con datos de
  ejemplo, activar o desactivar, restaurar el original y enviar un correo de
  prueba.
- **API** (todas con `requirePermiso({ codigo: "cambiar_permisos", minimo: "total" })`):

  | Método y ruta | Qué hace |
  |---|---|
  | `GET /plantillas-correo` | Lista las del catálogo (las no guardadas, con el contenido original) |
  | `GET /plantillas-correo/:clave` | Una plantilla; 404 `PLANTILLA_NO_ENCONTRADA` |
  | `PUT /plantillas-correo/:clave` | Guarda asunto, cuerpos y activa; 400 `VARIABLE_DESCONOCIDA`; auditado |
  | `POST /plantillas-correo/:clave/restaurar` | Vuelve al contenido original; auditado |
  | `POST /plantillas-correo/:clave/vista-previa` | Render del borrador con datos de ejemplo |
  | `POST /plantillas-correo/:clave/prueba` | Envía el borrador a `para`; 502 `CORREO_NO_ENVIADO` con el motivo; auditado como `correo_prueba` |

  Ejemplo:

  ```bash
  curl -X PUT "$API/plantillas-correo/confirmacion_compra" \
    -H "Authorization: Bearer $TOKEN_ADMIN" -H "Content-Type: application/json" \
    -d '{"asunto":"Tu pedido {{folio}} esta confirmado","cuerpoHtml":"<p>Hola {{nombre}}</p>","activa":true}'
  ```

## Por qué así

- **El catálogo de eventos vive en código** (`CATALOGO_PLANTILLAS_CORREO`,
  domain): solo el código sabe qué variables entrega cada evento, así que el
  admin no crea ni borra plantillas, solo edita las existentes. De ahí salen
  el seed, "Restaurar" y la validación de variables. Un test comprueba que
  el contenido por defecto reproduce exactamente el texto del código.
- **Decorador en vez de tocar cada caso de uso:** `conPlantillasCorreo`
  envuelve el `ServicioCorreo` en el composition root (`lib/mail.ts`), así
  que el checkout, la recuperación de clave y las invitaciones no cambiaron.
  El retorno de pago sigue igual: los correos van en `alPagar`, dentro de su
  try/catch, y no cambian el resultado del pago.
- **Permiso reutilizado** (`cambiar_permisos` en total, el de la matriz de
  roles): un código nuevo en `rol.permisos` habría dejado sin acceso al
  administrador de QA hasta editar la matriz a mano.
- **Proveedor SMTP:** Resend exige dominio verificado y DuckDNS no deja
  agregar registros DNS. Brevo (remitente individual) o Gmail (contraseña de
  aplicación) funcionan sin dominio: paso a paso en
  [CORREO.md](../desarrollo/CORREO.md), incluido el bloqueo de puertos SMTP
  de DigitalOcean (Brevo ofrece el 2525).

## Comportamiento que cambia

- Con plantilla activa, los correos salen con HTML además del texto. El
  contenido sembrado es el mismo de antes.
- Checkout, pagos y liquidaciones: sin cambios. Con `MAIL_DRIVER=consola`
  (default) QA sigue sin enviar correos hasta que se configure el SMTP.

## Archivos

- Domain: `entities/plantilla-correo.entity.ts`,
  `dtos/plantilla-correo.dto.ts`, `repositories/plantilla-correo.repository.ts`,
  `services/servicio-correo.ts` (campo `plantilla`).
- Application: `use-cases/plantillas-correo.use-cases.ts` (+ test),
  `use-cases/correos.ts`.
- Infrastructure: `db/schema/plantilla-correo.schema.ts`,
  `repositories/plantilla-correo.repository.ts`,
  `correo/correo-redirigido.ts`, `correo/correo-smtp.ts` (+ test con un
  servidor SMTP en memoria), `correo/correo-consola.ts` (escribe también el
  `.html`), `db/seed/seed.ts`, migración `0007` y
  `test/plantilla-correo.repository.test.ts`.
- Backend: `routes/plantillas-correo/`, `lib/mail.ts`, `config/env.ts`,
  `server/app.ts`, `jobs/datos-de-prueba.ts`, `.env.example`.
- Admin-site: `features/plantillas-correo/`,
  `core/models/plantillas-correo.models.ts`, `app.routes.ts`,
  `core/navigation/modulos.config.ts`.
- Base: `DataBase/dbDiagram.sql`, `DataBase/init/01-schema.sql` y
  `02-seed.sql` (regenerados con `generar-schema-init.sh --probar`).
- Infra: `infra/docker-compose.prod.yml`, `infra/.env.example`.
- Docs: `docs/desarrollo/CORREO.md`, `docs/desarrollo/DEMO-12-12.md`
  (paso 6), `docs/arquitectura/MODELO-DE-DATOS.md` y los README de backend,
  application, infrastructure y admin-site.
