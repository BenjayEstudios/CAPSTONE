# Correos a varias casillas: `MAIL_REDIRIGIR_A` y "Enviar prueba"

- **Fecha:** 2026-12-11
- **Épica:** KAN-88
- **Ticket:** KAN-234

## Qué cambió

1. **`MAIL_REDIRIGIR_A` acepta hasta 5 casillas separadas por coma**, por
   ejemplo `MAIL_REDIRIGIR_A='a@x.cl, b@y.cl, c@z.cl'`.
   - Quita espacios y repetidos (sin distinguir mayúsculas). Un correo
     inválido, una lista vacía o más de 5 impiden arrancar el backend con un
     mensaje que nombra el problema (`MAIL_REDIRIGIR_A: Correo invalido: b@`).
   - Cada correo redirigido sale **una vez, con todas las casillas en
     «Para»**. El asunto conserva `[para: <original>]`.
   - El log de inicio las lista: `MAIL_REDIRIGIR_A activo: todos los correos
     se envian a 3 casillas: a@x.cl, b@y.cl, c@z.cl`. Con una casilla, el
     mensaje y el envío son los de siempre.
2. **"Enviar prueba" del admin (Plantillas de correo) acepta varios
   destinatarios**, hasta 5.
   - `POST /plantillas-correo/:clave/prueba`: `para` puede ser un string con
     uno o varios correos separados por coma (el contrato de siempre sigue
     igual) o un arreglo. Respuesta: `{ enviado, para, destinatarios, asunto }`,
     con `para` = la lista unida por `", "`.
   - La auditoría (`correo_prueba`) guarda `para` y `destinatarios`.
   - En el admin-site el campo parte con el correo del admin conectado, acepta
     correos separados por coma, muestra un texto de ayuda y "Se enviará a N
     destinatarios", y avisa un correo inválido o más de 5 sin llamar al
     backend.
3. **Scripts de secretos:** la pregunta de `MAIL_REDIRIGIR_A` en
   `cargar-secretos.sh` y `guardar-secretos-local.sh` dice que acepta varias
   casillas separadas por coma. Además, `-` deja la variable vacía: antes,
   Enter tomaba el remitente y no había cómo dejarla vacía desde el script.

Ejemplo:

```http
POST /plantillas-correo/confirmacion_compra/prueba
{ "para": "ana@x.cl, beto@y.cl, ANA@x.cl, caro@z.cl" }

200 { "enviado": true, "para": "ana@x.cl, beto@y.cl, caro@z.cl",
      "destinatarios": ["ana@x.cl", "beto@y.cl", "caro@z.cl"],
      "asunto": "[Prueba] Confirmación de compra CM-10042" }

{ "para": "ana@x.cl, beto" }
400 { "error": { "code": "VALIDACION", "message": "para: Correo invalido: beto" } }
```

## Por qué

Samuel pidió que los correos de QA lleguen a los 3 integrantes del equipo
para verificarlos antes de la presentación del 12-12.

## Decisiones

- **«Para» y no copia oculta.** Un solo envío con todas las casillas en
  «Para»:
  - cada integrante ve a quién más le llegó;
  - el puerto `ServicioCorreo` no cambia, porque `para` ya es un string y
    nodemailer lo acepta como lista (manda un `RCPT TO` por casilla; lo prueba
    un test con un SMTP en memoria);
  - un SMTP que falla falla una sola vez, como antes.

  La copia oculta obligaba a agregar un campo al puerto en domain y a tocar
  los adaptadores, sin ganar nada: las casillas son del equipo.
- **La prueba respeta `MAIL_REDIRIGIR_A`,** como antes. Es lo más seguro en QA:
  ningún correo sale del equipo, ni siquiera una prueba. El asunto dice a
  quiénes iba. Con `MAIL_REDIRIGIR_A` = las 3 casillas, todo llega a las 3.
- **Mismo campo `para`, no uno nuevo.** El admin manda un arreglo y un
  cliente viejo sigue mandando un string. La regla vive en un solo lugar,
  `listaCorreosSchema` en domain (`lista-correos.dto.ts`), que usan tanto
  `env.ts` como el DTO de la prueba. Acepta coma y punto y coma (lo que pega
  Outlook).
- **Máximo 5**, después de quitar los repetidos.
- **Comillas en el `.env`.** Con espacios, los scripts escriben el valor
  entre comillas simples. Comprobado con `docker compose config`: Compose
  pasa `a@x.cl, b@y.cl, c@z.cl` literal, y dotenv del backend local también.
  Sin espacios no hacen falta comillas.

Checkout, pagos y liquidaciones no cambian. Los correos de compra, de aviso al
proveedor, de recuperación de clave y de invitación solo cambian de
destinatario cuando `MAIL_REDIRIGIR_A` tiene varias casillas.

## Archivos

- `packages/domain/src/dtos/lista-correos.dto.ts` y su test (nuevos),
  `dtos/index.ts`, `dtos/plantilla-correo.dto.ts`
- `packages/application/src/use-cases/plantillas-correo.use-cases.ts` y su test
- `packages/infrastructure/src/correo/correo-redirigido.ts`,
  `correo-consola.ts` (nombre de archivo acotado), `correo-smtp.test.ts`
- `apps/backend/src/config/env.ts` y su test, `src/lib/mail.ts`,
  `src/routes/plantillas-correo/prueba.ts` y `plantillas-correo.test.ts`
- `apps/admin-site/src/app/features/plantillas-correo/` (componente, HTML,
  servicio, util y spec), `core/models/plantillas-correo.models.ts`
- `infra/deploy/cargar-secretos.sh`, `infra/deploy/guardar-secretos-local.sh`,
  `infra/.env.example`, `infra/docker-compose.prod.yml` (comentario),
  `apps/backend/.env.example`
- Docs: `docs/desarrollo/CORREO.md`, `docs/desarrollo/CARGAR-SECRETOS-QA.md`,
  READMEs de `apps/backend`, `apps/admin-site`, `packages/domain` y
  `packages/infrastructure`, `CLAUDE.md`

## Cómo se probó

- Tests de domain, application, infrastructure y backend, y Karma del
  admin-site: una casilla, tres, repetidos, un correo inválido y más de 5.
  `pnpm lint` y `pnpm check-types` en verde.
- Backend real en `:8123` contra una base local propia, con `MAIL_DRIVER=consola`
  y `MAIL_REDIRIGIR_A='samuel@equipo.test, sebastian@equipo.test , benjamin@equipo.test, Samuel@equipo.test'`:
  - el log de inicio listó las 3 casillas, sin el repetido;
  - la prueba (uno, tres y lista) y una recuperación de clave dejaron cada
    una **un** archivo con
    `Para: samuel@equipo.test, sebastian@equipo.test, benjamin@equipo.test`;
  - un destinatario inválido y seis destinatarios respondieron 400;
  - `MAIL_REDIRIGIR_A='samuel@equipo.test, sebastian@'` no arrancó.
  No se envió ningún correo real.
