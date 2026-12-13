# Correo real en QA (KAN-234)

Cómo hacer que QA envíe correos de verdad (confirmación de compra, aviso de
venta al proveedor, recuperación de clave, invitación al panel) y cómo
probarlo desde el admin. El código ya está listo: solo hacen falta una cuenta
en un proveedor SMTP y las variables en `infra/.env` del droplet.

**Por qué no Resend ni un dominio propio:** Resend exige un dominio
verificado con registros DNS, y DuckDNS no permite agregar registros (SPF,
DKIM). Las dos opciones de abajo funcionan sin dominio.

**El remitente es siempre `SMTP_FROM`.** Las plantillas del admin cambian el
asunto y el cuerpo, nunca el remitente: tiene que ser la dirección
verificada en el proveedor (con Gmail, la misma cuenta).

## Diseño de los correos

Desde el 2026-12-11 todos los correos salen con el diseño de Cotizapp
([cambio](../cambios/2026-12-11-diseno-de-los-correos.md)): preheader
oculto, encabezado petróleo `#0B3C5D` con el logo, tarjeta blanca de 600 px
sobre fondo `#EAF4F3`, botón turquesa `#13807B` y pie con el lema, un enlace
a la tienda y por qué se recibe el correo. Siempre van con texto plano.

- **El admin edita el contenido, no el marco.** El cuerpo de cada plantilla
  es HTML **parcial** (`<h1>`, `<p>`, `<strong>`, `<a>`, `<ul>`); el marco y
  los estilos en línea se agregan al enviar y en la vista previa. Las
  plantillas guardadas antes siguen funcionando: se envuelven igual.
- **Bloques del sistema.** `{{detalle_compra}}`, `{{detalle_orden}}`,
  `{{datos_acceso}}` y los botones (`{{boton_pedido}}`, `{{boton_orden}}`,
  `{{boton_recuperacion}}`, `{{boton_panel}}`) los arma el código con los
  datos del evento. En el editor aparecen con la marca **Bloque**.
- **Sin fila, inactiva o con la base caída** se envía el contenido por
  defecto del catálogo, con el mismo diseño.
- **Logo:** PNG en `https://<tienda>/marca/logo-correo.png`
  (`apps/ecommerce/src/marca/`; la tienda es `ECOMMERCE_URL`). Hasta que el
  ecommerce se despliegue con ese archivo, el encabezado muestra el texto
  alternativo "Cotizapp" en blanco.

Variables, bloques, criterios técnicos y cómo ver las muestras:
[CORREO-DISENO.md](CORREO-DISENO.md).

## Antes de elegir: el droplet puede tener bloqueado el SMTP

DigitalOcean bloquea por defecto la salida SMTP (puertos 25, 465 y 587) en
cuentas nuevas. Probar desde el droplet antes de crear nada:

```bash
timeout 5 bash -c '</dev/tcp/smtp-relay.brevo.com/587' && echo "587 abierto" || echo "587 bloqueado"
timeout 5 bash -c '</dev/tcp/smtp-relay.brevo.com/2525' && echo "2525 abierto" || echo "2525 bloqueado"
timeout 5 bash -c '</dev/tcp/smtp.gmail.com/587' && echo "gmail 587 abierto" || echo "gmail 587 bloqueado"
```

- **587 abierto:** sirven las dos opciones.
- **587 bloqueado y 2525 abierto:** usar **Brevo con `SMTP_PORT=2525`**
  (Gmail no ofrece ese puerto).
- **Todo bloqueado:** pedir el desbloqueo a soporte de DigitalOcean (tarda),
  o mostrar los correos en la demo con el plan B del final.

### Resultado en el droplet de QA (verificado el 2026-12-11)

| Destino | Resultado |
|---|---|
| `smtp-relay.brevo.com:587` | bloqueado |
| `smtp.gmail.com:587` | bloqueado |
| `smtp.gmail.com:465` | bloqueado |
| `smtp-relay.brevo.com:2525` | **abierto** |

Por lo tanto, **en QA se usa Brevo por el puerto 2525** (opción A con
`SMTP_PORT=2525` y `SMTP_SECURE=false`, es decir, STARTTLS sobre el 2525).
Gmail (opción B) no sirve desde este droplet: solo ofrece 587 y 465. Si el
droplet se recrea o se cambia de proveedor de nube, repetir la prueba de
arriba (agregando `smtp.gmail.com/465`) antes de tocar `infra/.env`.

## Opción A: Brevo (SMTP gratis, remitente individual sin dominio)

Plan gratuito con un tope diario de envíos (suficiente para la demo). Verifica una dirección
suelta como remitente, sin DNS.

1. Crear una cuenta en <https://www.brevo.com> (plan Free) y confirmar el
   correo. Conviene una casilla del equipo, por ejemplo una Gmail creada para
   la demo (`cotizapp.demo@gmail.com` en los ejemplos).
2. **Verificar el remitente:** menú *Senders, Domains & Dedicated IPs* →
   *Senders* → *Add a sender*. Nombre `Cotizapp`, email
   `cotizapp.demo@gmail.com`. Brevo manda un código o enlace a esa casilla:
   confirmarlo.
3. **Credenciales SMTP:** menú *SMTP & API* → pestaña *SMTP*. Anotar:
   - *SMTP server*: `smtp-relay.brevo.com`
   - *Port*: `587` (o `2525` si el droplet bloquea el 587; en el droplet de
     QA, `2525`, ver arriba)
   - *Login*: algo como `xxxxxx@smtp-brevo.com`
   - *Generate a new SMTP key* → copiar la clave (se ve una sola vez).
4. Si Brevo pide **activar la cuenta** para enviar (formulario con datos de
   la empresa o del uso), completarlo: mientras no esté activa, el SMTP
   rechaza los envíos y el "Enviar prueba" del admin lo muestra como error.
   Si no se activa a tiempo, pasar a la opción B.
5. Variables para `infra/.env` del droplet:

   ```bash
   MAIL_DRIVER=smtp
   SMTP_HOST=smtp-relay.brevo.com
   SMTP_PORT=587
   SMTP_SECURE=
   SMTP_USER=xxxxxx@smtp-brevo.com
   SMTP_PASS=<la SMTP key>
   SMTP_FROM=Cotizapp <cotizapp.demo@gmail.com>
   MAIL_REDIRIGIR_A=cotizapp.demo@gmail.com
   ```

   Un remitente `@gmail.com` enviado por Brevo no pasa la alineación DMARC
   del dominio de Gmail: puede llegar a **Spam**. Antes de la demo, mandar
   una prueba, buscarla en Spam y marcarla como "No es spam".

## Opción B: Gmail con contraseña de aplicación

Lo más rápido si el puerto 587 está abierto. Gmail firma el correo, así que
suele llegar a la bandeja de entrada. Tope de unos cientos de correos al día.

1. Usar una cuenta Gmail **del equipo**, no una personal
   (`cotizapp.demo@gmail.com` en el ejemplo).
2. Activar la verificación en 2 pasos:
   <https://myaccount.google.com/security>.
3. Crear la contraseña de aplicación: <https://myaccount.google.com/apppasswords>,
   nombre `Cotizapp QA`. Google muestra 16 letras: copiarlas **sin espacios**.
4. Variables para `infra/.env` del droplet:

   ```bash
   MAIL_DRIVER=smtp
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_SECURE=
   SMTP_USER=cotizapp.demo@gmail.com
   SMTP_PASS=<las 16 letras>
   SMTP_FROM=Cotizapp <cotizapp.demo@gmail.com>
   MAIL_REDIRIGIR_A=cotizapp.demo@gmail.com
   ```

   Gmail siempre envía como la cuenta autenticada: `SMTP_FROM` debe ser esa
   misma dirección.

## Aplicar en el droplet

1. Editar `infra/.env` (nunca se versiona) con las variables de la opción
   elegida. `SMTP_SECURE` vacío = automático (STARTTLS en 587 y 2525; TLS
   directo solo en 465).
2. Recrear el backend para que lea el `.env`:

   ```bash
   cd infra
   docker compose -f docker-compose.prod.yml config --quiet
   docker compose -f docker-compose.prod.yml up -d --no-build backend
   docker compose -f docker-compose.prod.yml logs --tail 50 backend
   ```

   Con `MAIL_REDIRIGIR_A` el log dice al arrancar `MAIL_REDIRIGIR_A activo:
   todos los correos se envian a ...` (con varias casillas,
   `... se envian a 3 casillas: a@x.cl, b@y.cl, c@z.cl`).

## Probar con "Enviar correo de prueba"

1. Entrar a <https://admin.cotizapp.duckdns.org> con `admin@cotizapp.test`
   → menú **Plantillas de correo**.
2. Elegir "Confirmación de compra", escribir la casilla en **Enviar correo de
   prueba** y pulsar **Enviar prueba**. El campo parte con el correo del
   admin conectado y acepta **hasta 5 correos separados por coma**
   (`a@x.cl, b@y.cl, c@z.cl`): sale un solo correo con todos en «Para»; los
   repetidos se descartan y un correo mal escrito se avisa antes de enviar.
   Llega con `[Prueba]` en el asunto y los datos de ejemplo.
   **La prueba respeta `MAIL_REDIRIGIR_A`** a propósito: si está activa, va a
   esas casillas con `[para: <lo escrito>]` delante, así en QA ningún correo
   sale del equipo. Con las 3 casillas del equipo ahí, la prueba llega a las 3.
3. Si falla, el admin muestra el motivo que dio el servidor SMTP:

   | Mensaje | Causa |
   |---|---|
   | `535 ... Authentication failed` / `Username and Password not accepted` | `SMTP_USER` o `SMTP_PASS` mal (en Gmail, la contraseña de aplicación, no la de la cuenta) |
   | `connect ETIMEDOUT` / `ECONNREFUSED` | Puerto bloqueado en el droplet o `SMTP_HOST`/`SMTP_PORT` mal (ver arriba) |
   | Remitente no válido o no verificado | `SMTP_FROM` no es el remitente verificado |
   | Cuenta no activada (Brevo) | Falta el paso 4 de la opción A |

Cada intento queda en **Auditoría** (entidad `correo_prueba`), con todos los
destinatarios (`para` y `destinatarios`) y el error si lo hubo.

## `MAIL_REDIRIGIR_A`: para la demo

Las cuentas de prueba son `@cotizapp.test` y no reciben correo. Con
`MAIL_REDIRIGIR_A=<casilla>` **todos** los correos van a esa casilla y el
asunto dice a quién iban, por ejemplo
`[para: compras@elfogon.test] Confirmación de compra CM-10042`. Después de la
demo, dejarla vacía para que cada correo vaya a su destinatario real.

### Varias casillas (el equipo completo)

Acepta hasta 5 casillas separadas por coma, para que el equipo completo
verifique los correos: `MAIL_REDIRIGIR_A='a@x.cl, b@y.cl, c@z.cl'`.

- Quita espacios y repetidos. Un correo mal escrito o más de 5 **impiden
  arrancar** con un mensaje claro (`MAIL_REDIRIGIR_A: Correo invalido: b@`).
- Cada correo sale **una vez, con todas las casillas en «Para»** (no un envío
  por casilla ni en copia oculta): cada uno ve a quién más le llegó y el
  asunto conserva `[para: <original>]`. Con una casilla, igual que antes.
- Con espacios va **entre comillas simples** en el `.env`; Compose y dotenv
  las quitan y pasan el texto literal. Los scripts de secretos las ponen solos.
- En local sin enviar nada (`MAIL_DRIVER=consola`, `MAIL_OUT_DIR=/tmp/correos`),
  cada correo queda en `/tmp/correos/<hora>-a@x.cl__b@y.cl__c@z.cl.txt` con
  `Para: a@x.cl, b@y.cl, c@z.cl`.

## Volver atrás

`MAIL_DRIVER=consola` (o borrar las variables) y recrear el backend: deja de
enviar y solo registra destinatario y asunto en el log. Las plantillas no
dependen del driver.

## Plan B si el SMTP no sale del droplet

En local, con `MAIL_DRIVER=consola` y `MAIL_OUT_DIR=/tmp/correos`, cada
correo queda como `.txt` y `.html` en ese directorio (el `.html` se abre en el
navegador). Sirve para mostrar el contenido y la plantilla editada aunque no
llegue a una casilla.
