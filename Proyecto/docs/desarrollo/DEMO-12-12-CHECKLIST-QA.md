# Demo del 12-12: checklist de verificación previa en QA

**Ticket:** KAN-225 · Parte de [DEMO-12-12.md](DEMO-12-12.md) (el recorrido y los
datos que deben existir). Se separó el 2026-12-11 porque el archivo pasaba
de 200 líneas; el contenido es el mismo, más el último punto (la integración
del 11-12).

Hacerlo el viernes 11-12 y repetir lo básico el sábado antes de entrar. Lo
marcado lo verificó Infraestructura el **2026-12-10**, por la API y en el
droplet, después del deploy del PR #27 (`7cf7529` en `main`) y del PR #29
(`e52be6a`, `main` → `dev`). El sábado hay que repetirlo igual.

- [x] `https://cotizapp.duckdns.org/api/health-check` responde `{"status":"ok"}`,
      también después del reinicio del droplet a las 18:53 UTC.
- [x] La rama desplegada es `dev` con todo lo que se va a mostrar: el run de
      `deploy-dev.yml` terminó bien y aplicó las migraciones `0004` a `0006`.
- [x] Ninguna cuenta de la tabla de arriba tiene 2FA. Si alguien enrola TOTP
      en un ensayo, tener el autenticador o restablecerlo desde Usuarios.
- [x] Búsqueda "aceite" y comparador del producto 1 como en la tabla
      (Los Andes $12.490, ★ 4,45 con 11 calificaciones; Valle Central $12.890).
- [x] `PASARELA`: no está en `infra/.env`, así que rige el valor por defecto,
      `webpay` en ambiente de integración, como dice el guion.
- [ ] **Retorno de pago, después del deploy del arreglo del 11-12**
      ([entrada](../cambios/2026-12-11-ecommerce-url-en-qa.md)). Antes del
      arreglo, el comprador caía en `localhost` y el pago no se confirmaba.
      Las dos líneas deben dar `303` a `https://cotizapp.duckdns.org/...`;
      son GET sin token y no tocan la base:
      `curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' https://cotizapp.duckdns.org/pagos/webpay/retorno`
      y lo mismo con `/api/pagos/webpay/retorno`. El deploy ya lo comprueba
      (`desplegar.sh`): si el deploy quedó en rojo por esto, avisar a
      Infraestructura antes de la demo.
- [ ] Una compra completa de ensayo con El Fogón que termine pagada. Deja
      datos de diciembre para los dashboards.
- [x] Las Palmas sigue `en_revision`, con sus tres documentos pendientes:
      aprobar los tres y después el proveedor.
- [ ] Pago desde la app contra un backend **local**: la pasarela simulada
      vuelve a `PUBLIC_BASE_URL`, que el teléfono no alcanza si es
      `http://localhost:8000`. Usar `adb reverse tcp:8000 tcp:8000` (emulador
      o teléfono por cable) o una `PUBLIC_BASE_URL` alcanzable desde el
      teléfono. Contra QA (`https://cotizapp.duckdns.org/api`) no hace falta.
- [x] Dashboard del admin con noviembre: KPIs, embudo y búsquedas con datos.
- [ ] Panel de Los Andes: dashboard, "cómo se compara tu precio", demanda y
      liquidaciones cargan sin error.
- [ ] APK instalado en el teléfono o emulador de la demo, probado en modo
      avión: `cotizapp-qa-2026-12-12-v8.apk` (1.0.0+8: lo del +7, con el
      logo, las cargas con la C que gira y la pantalla del distribuidor en
      revisión, más la integración del 12-12) y, de respaldo,
      `cotizapp-fake-2026-12-12-v8.apk`. Se instalan encima de los +7
      (`*-v7.apk`), de los +6 (`*-v6.apk`), de los +5 (`*-logo.apk`), de
      los +4 y de los del 11-12 (misma firma). Revisar que el ícono del
      launcher sea la C con el check y no las ondas Laguna, y que al abrir el
      Resumen o el Inicio la carga sea el isotipo girando.
      Sin el deploy del PR #36, el checkout de la app no muestra el selector
      de pasarela y paga con Webpay. Sin el backend de KAN-259 en QA,
      `contacto@laspalmas.test` no entra (403 `USUARIO_NO_ACTIVO`: "Tu
      cuenta todavía no está activa") en vez de ver la pantalla de revisión;
      con el APK fake se ve siempre.
- [x] **Catálogo solo con alimentos (KAN-222):** QA recargada el 10-12 con
      el seed y los cuatro archivos de `datos-qa/`, con un respaldo previo en
      `/home/deploy/respaldos/2026-12-10_181408/`. Resultado: 80 productos
      visibles (81 publicados en la base; uno no sale en el catálogo
      público), 14 categorías sin "Aseo y desechables" y 53 órdenes de
      agosto a noviembre. Falta comprobar en el navegador que buscar
      "guantes" no devuelve nada.
- [x] **Fotos:** 75 de los 80 productos tienen foto (subidas con
      `fotos:off`, con la atribución "Jumbo.cl" o "Unsplash · Imagen
      referencial, solo demo"). Los 5 sin foto están en la tabla del paso 1.
- [x] **EAN de prueba** en los productos 1, 3 y 5, todos con oferta de Los
      Andes. Son códigos de prueba con prefijo GS1 interno `20`, no de
      productos reales: `2001000000012` aceite vegetal, `2001000000029` arroz
      grado 1 y `2001000000036` harina.
      - **Se cargaron por SQL en QA**, no desde el admin-site, porque el
        admin no deja guardar el EAN de un producto sin imagen principal
        (regla de KAN-116/117).
      - Para deshacerlo: `UPDATE producto SET ean = NULL WHERE id IN (1, 3, 5);`.
      - En Aiven no se cargan.
      - Detalle de los códigos en la
        [entrada de KAN-230](../cambios/2026-12-10-modulo-de-inventario.md#datos-para-la-demo-cargar-ean).
- [x] **Cron de `job:webhooks`** activo en el droplet (cada minuto,
      `apps/backend/dist/jobs/webhooks.js`), junto con `respaldar.sh`
      (diario), `vigilar.sh` (cada 5 min) y `db:particiones` (día 1 de cada
      mes). Desde el 11-12 (02:17 UTC) también `job:liquidaciones` (lunes
      05:00 UTC) y `job:vigencia-documentos` (diario 05:30 UTC). Detalle en
      [infra/deploy/README.md](../../infra/deploy/README.md#tareas-programadas-en-qa-al-2026-12-10).
- [ ] Planilla de ofertas para la simulación guardada en el computador de la
      demo (paso 5).
- [ ] Probar en QA, como Los Andes, **Integraciones** e **Inventario** (que
      cargan sin error). El 10-12 no había tokens de ensayo; revocar los que
      se creen en los ensayos.
- [ ] Video grabado del recorrido completo (plan C).
- [ ] Si se vuelve a recargar el seed en QA, aplicar otra vez `datos-qa/` y
      los EAN de prueba (ver
      [OPERAR-LA-BASE.md](OPERAR-LA-BASE.md#datos-extra-de-qa-datos-qa)).
- [ ] **Si se despliega la integración del 11-12** (KAN-233 a KAN-236,
      rama `integracion-noche-1211`): el deploy debe aplicar las migraciones
      `0007` (plantillas de correo) y `0008` (tareas programadas). Después,
      **Plantillas de correo** y **Tareas programadas** cargan en el admin, y
      si se enciende `SCHEDULER_ENABLED` se quitan del crontab las líneas de
      jobs ([TAREAS-PROGRAMADAS.md](TAREAS-PROGRAMADAS.md)). Sin
      `ANTHROPIC_API_KEY`, **Cargar lista con IA** responde que no está
      configurada ([IA-LISTA-DE-PRECIOS.md](IA-LISTA-DE-PRECIOS.md)).
