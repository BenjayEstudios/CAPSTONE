# KAN-88 — Plataforma (API, BD, infraestructura, pagos, QA)

**Estado:** 🔄 En curso

Lo transversal que usan los tres sistemas: API REST Fastify
(`apps/backend`), modelo de datos MySQL/Drizzle, infraestructura en Digital
Ocean, pasarela de pago, DTE simulado, analítica y pruebas.

## Base de datos — Samuel Alarcón

| Ticket | Historia | Estado |
|---|---|---|
| KAN-139 | Migraciones Drizzle del modelo completo | ✅ [entrada](../cambios/2026-10-22-modelo-completo-en-drizzle.md) |
| KAN-140 | Índices y restricciones especiales | ✅ [entrada](../cambios/2026-10-23-indices-restricciones-y-particiones.md) (sin commitear) |
| KAN-141 | Datos semilla y de prueba | ✅ [entrada](../cambios/2026-10-23-datos-semilla.md) |
| KAN-142 | Modelo de calificaciones | ✅ [entrada](../cambios/2026-10-23-calificaciones-de-proveedores.md) (sin commitear) |
| KAN-143 | Consultas de analítica para los paneles | ✅ [entrada](../cambios/2026-10-23-consultas-de-analitica.md); sus índices compuestos, que la consolidación de `0000` había dejado fuera, volvieron en la migración `0004` ([entrada](../cambios/2026-12-08-indices-evento-analitico.md)) |

## API — Benjamín González / Sebastián Ramírez

Las rutas de cada ticket están en `apps/backend/src/routes/` (índice en el
[README del backend](../../apps/backend/README.md)). Estado contrastado con
Jira el 2026-12-10.

| Ticket | Historia | Responsable | Estado |
|---|---|---|---|
| KAN-144 | Autenticación, roles y 2FA | Benjamín | ✅ [login y registro](../cambios/2026-11-18-login-registro-y-recuperacion-de-clave.md), [2FA TOTP](../cambios/2026-11-18-2fa-totp-para-internos.md); falta migrar Aiven |
| KAN-145 | Catálogo, búsqueda y comparador | Benjamín | ✅ [entrada](../cambios/2026-11-20-catalogo-publico-y-comparador.md) |
| KAN-146 | Ofertas del proveedor | Benjamín | ✅ [entrada](../cambios/2026-11-20-ofertas-del-proveedor.md) |
| KAN-147 | Carro y creación de orden con split por proveedor | Sebastián | ✅ |
| KAN-148 | Pagos: pasarela Webpay/MercadoPago sandbox | Sebastián | 🔄 Webpay Plus integrado en KAN-95 (iniciar, retorno, emisión de documentos; [entrada](../cambios/2026-11-20-ecommerce-checkout-con-webpay.md)). Desde el 2026-11-21 también PayPal sandbox (`PASARELA=paypal`, [entrada](../cambios/2026-11-21-paypal-sandbox-y-vigencia-de-documentos.md)). Pago aprobado, anulado, reintento y **devolución por PayPal en reembolsos** probados en el sandbox. Desde el 2026-12-08, pago desde la app y vuelta a la app ([entrada](../cambios/2026-12-08-pago-webpay-desde-mobile.md)) y **devolución por Webpay en reembolsos**, con el resultado guardado y visible en el admin-site ([entrada](../cambios/2026-12-08-devolucion-por-webpay.md); probada con fetch simulado, falta probarla contra la integración de Transbank). Falta: Webpay en producción |
| KAN-149 | Órdenes y estados de envío | Sebastián | ✅ |
| KAN-150 | Proveedores: perfil, cobertura, retiro y documentos | Sebastián | ✅ Admin, perfil, cobertura, retiro y documentos del proveedor, y job `job:vigencia-documentos` ([entrada](../cambios/2026-11-21-paypal-sandbox-y-vigencia-de-documentos.md)). Falta programar el cron en producción |
| KAN-151 | Usuarios, roles y permisos | Sebastián | ✅ |
| KAN-152 | Liquidaciones semanales | Sebastián | ✅ (job `pnpm job:liquidaciones`, sin scheduler) |
| KAN-153 | Documentos tributarios simulados (SII) | Sebastián | ✅ |
| KAN-154 | Ingesta de eventos analíticos | Sebastián | ✅ |
| KAN-155 | Auditoría y moderación automáticas | Sebastián | ✅ Casos abiertos al registrar proveedor, en precio fuera de rango y en cada reembolso ([entrada](../cambios/2026-11-21-correos-de-compra-y-caso-de-reembolso.md)) |
| KAN-156 | Correos transaccionales | Sebastián | ✅ Invitación, 2FA, recuperación de clave, confirmación de compra y aviso al proveedor ([entrada](../cambios/2026-11-21-correos-de-compra-y-caso-de-reembolso.md)). Falta SMTP real en el entorno |
| KAN-200 | Calificaciones recibidas del proveedor (`GET /calificaciones/recibidas`) | Sebastián | ✅ [entrada](../cambios/2026-11-21-calificaciones-recibidas-devolucion-paypal-y-datos-de-prueba.md) |
| KAN-217 | Aprobar un proveedor cierra su caso de moderación `alta_proveedor` | Samuel | ✅ [entrada](../cambios/2026-12-08-aprobar-proveedor-cierra-caso.md) |
| KAN-218 | Port pendiente de estadísticas: `porComuna`, días de Chile y 403 al comprador en `/estadisticas/proveedor` | Samuel | ✅ [entrada](../cambios/2026-12-08-estadisticas-por-comuna-y-dia-de-chile.md). Desde el 2026-12-09 también ventas, demanda y dashboards en días de Chile ([entrada](../cambios/2026-12-09-correcciones-del-recorrido-web.md)) |
| KAN-215 | Courier preparado vía Envíame (Blue Express): cotización, envío y seguimiento | Samuel | ✅ Puerto `ServicioCourier` con adaptador simulado (la demo) y Envíame escrito sin probar contra la red ([entrada](../cambios/2026-12-08-courier-via-enviame.md), [decisión](../negocio/LOGISTICA-BLUE-EXPRESS.md)); el seguimiento se ve en la app y en Mis pedidos del ecommerce ([entrada](../cambios/2026-12-08-seguimiento-de-envios-en-apps.md)). Falta: credenciales de Envíame y probar en stage |
| KAN-169 | Decidir Fastify vs Express | Sebastián | ✅ Se queda en Fastify ([decisiones cerradas](../decisiones/DECISIONES-CERRADAS.md)) |
| KAN-212 | Precio por mayor: el precio de la oferta es el precio por caja | Samuel | ✅ [entrada](../cambios/2026-12-08-precio-por-caja.md) |
| KAN-213 | Alerta al proveedor cuando su precio supera al más barato | Samuel | ✅ [entrada](../cambios/2026-12-08-alerta-precio-sobre-competencia.md) |

## Infraestructura — Samuel Alarcón

| Ticket | Historia | Estado |
|---|---|---|
| KAN-158 | Servir el build de `apps/ecommerce` en producción | ✅ [entrada](../cambios/2026-10-23-stack-de-produccion-servible.md) |
| KAN-168 | Servir el build de `apps/admin-site` | ✅ [entrada](../cambios/2026-11-18-admin-site-en-produccion.md) |
| KAN-157 | Almacenamiento de imágenes y documentos | ✅ [entrada](../cambios/2026-11-18-almacenamiento-de-archivos-en-volumen.md) (endpoint de documentos de proveedor queda en KAN-150) |
| KAN-161 | Pipeline de despliegue (CI/CD) | ✅ [entrada](../cambios/2026-11-19-deploy-con-imagenes-en-ghcr-y-migraciones.md) — desplegando: droplet `cotizapp-dev` (167.71.17.12) y primer deploy OK el 2026-11-20 ([entrada](../cambios/2026-11-20-droplet-de-dev-creado.md)). Alternativa gratis en Oracle Cloud ([entrada](../cambios/2026-11-19-qa-en-oracle-cloud-always-free.md)), apagada hasta `ORACLE_ENABLED` |
| KAN-160 | Respaldos automáticos de MySQL | 🔄 Scripts listos ([entrada](../cambios/2026-12-08-respaldos-de-mysql-y-archivos.md)). **Activo en QA desde el 2026-12-10**: `respaldar.sh` diario a las 03:30 UTC; el respaldo previo a la recarga (`2026-12-10_181408`) se verificó ([QA lista](../cambios/2026-12-10-qa-lista-para-la-demo.md)). Falta: simulacro de `restaurar.sh` en el droplet y copia fuera del droplet (decisión abierta 6), después del 12-12 |
| KAN-159 | HTTPS con Let's Encrypt | ✅ [código](../cambios/2026-11-21-https-con-lets-encrypt.md); activo en QA con DuckDNS desde el 2026-11-21 ([entrada](../cambios/2026-11-21-https-activo-en-qa.md)) |
| KAN-162 | Hardening y control de accesos del droplet | 🔄 `endurecer.sh` y cloud-init listos ([entrada](../cambios/2026-12-08-hardening-del-droplet.md)); falta correrlo en el droplet, después del 12-12. Trae la rotación de los logs del crontab |
| KAN-163 | Monitoreo y logs | 🔄 Tope de logs en el compose, backend en JSON y `vigilar.sh` ([entrada](../cambios/2026-12-08-monitoreo-y-logs.md)). **Crontab activo en QA desde el 2026-12-10**: `vigilar.sh` cada 5 min y `db:particiones` el día 1 de cada mes, con particiones hasta `p202703` ([QA lista](../cambios/2026-12-10-qa-lista-para-la-demo.md)). Falta: rotación de logs (viene con `endurecer.sh`, KAN-162), el webhook de aviso y un monitor externo |
| KAN-222 | Fotos de productos desde Open Food Facts | 🔄 Script `fotos:off` y atribución visible en la ficha ([entrada](../cambios/2026-12-08-fotos-de-productos-desde-open-food-facts.md)); catálogo de la demo solo con alimentos ([entrada](../cambios/2026-12-10-catalogo-de-la-demo-solo-con-alimentos.md)). En QA desde el 2026-12-10: 75 de 80 productos con foto ([QA lista](../cambios/2026-12-10-qa-lista-para-la-demo.md)) |
| KAN-224 | Cabeceras de seguridad en la API | ✅ [entrada](../cambios/2026-12-08-cabeceras-de-seguridad-en-la-api.md) — `@fastify/helmet`; en QA desde el deploy del 2026-12-10 |
| KAN-225 | Desplegar la última versión en QA y dejarla lista para la demo | 🔄 **Hecho el 2026-12-10** ([QA lista](../cambios/2026-12-10-qa-lista-para-la-demo.md)): PR #27 a `main` (`7cf7529`) y PR #29 a `dev` (`e52be6a`), `deploy-dev` OK, migraciones `0004` a `0006`, QA recargada solo con alimentos, EAN de prueba, fotos y crontab. Falta repetir la checklist el 11 y el 12-12 ([DEMO-12-12.md](../desarrollo/DEMO-12-12.md)) |

El orden de la tabla es el orden acordado en
[infra/README.md](../../infra/README.md#pendiente).

## QA — Benjamín González

| Ticket | Historia | Estado |
|---|---|---|
| KAN-164 | Pruebas end-to-end del flujo de compra | ✅ [entrada](../cambios/2026-11-20-pruebas-e2e-flujo-de-compra.md) |
| KAN-165 | Pruebas de usabilidad con usuarios piloto | 🔄 Guion, formulario y plantilla listos ([entrada](../cambios/2026-11-20-material-pruebas-de-usabilidad.md)); faltan las sesiones y el informe |

## Fase 3: roles, analítica y BI para la presentación del 12-12

Lo que refuerza la demo del administrador ("dashboard con KPIs → aprobar
proveedor en revisión → matriz de permisos y 2FA") y la tecnología emergente
(análisis descriptivo y BI, [decisión abierta 14](../decisiones/DECISIONES-ABIERTAS.md#14-tecnología-emergente-que-pide-la-rúbrica)).

| Ticket | Historia | Estado |
|---|---|---|
| KAN-220 | KPIs de plataforma y búsquedas sin resultado con ruta y en el dashboard; conversión real (la marca el backend al pagarse la orden) | ✅ [entrada](../cambios/2026-12-08-conversion-real-en-kpis.md) |
| KAN-221 | Metabase como herramienta de BI: servicio opcional (perfil `bi`), usuario de solo lectura y guía con el SQL de 4 tableros; corre en local | ✅ [entrada](../cambios/2026-12-08-metabase.md), [guía](../desarrollo/METABASE.md) |
| KAN-223 | Rol `admin_general` en todo el código y dashboard del editor de catálogo | ✅ [entrada](../cambios/2026-12-08-rol-admin-general-y-dashboard-del-editor.md) |

## Incorporación de proveedores (hoja de ruta de KAN-210)

Estrategia en
[../negocio/INCORPORACION-DE-PROVEEDORES.md](../negocio/INCORPORACION-DE-PROVEEDORES.md).
Las tres se integraron en la rama `integracion-kan227-230` junto con KAN-229
(KAN-87).

| Ticket | Historia | Estado |
|---|---|---|
| KAN-227 | Importar ofertas desde Excel (precio, mínimo y cupo), con simulación antes de aplicar | ✅ [entrada](../cambios/2026-12-10-importar-ofertas-desde-excel.md) |
| KAN-228 | API para proveedores con token propio (`/integracion/v1`) y aviso de cada venta por webhook `venta.pagada` | ✅ [entrada](../cambios/2026-12-10-api-para-proveedores-con-token.md), [contrato](../desarrollo/API-PARA-PROVEEDORES.md) — migración `0005`; en QA desde el 2026-12-10, con el cron de `job:webhooks` cada minuto activo ([QA lista](../cambios/2026-12-10-qa-lista-para-la-demo.md)) |
| KAN-230 | Módulo de inventario con lector de códigos de barras (MVP, plan Empresa en vista previa) | ✅ [entrada](../cambios/2026-12-10-modulo-de-inventario.md) — migración `0006`; sin cámara del celular ni cobro por plan |

## Implementado el 11-12

Cuatro tickets hechos en ramas paralelas (`kan-233` a `kan-236`) e
integrados la noche del 11-12 en la rama `integracion-noche-1211`, con lint,
tipos, builds y tests en verde y una prueba de humo contra una base nueva.
Al integrar, la migración de KAN-234 quedó como `0007` y la de KAN-235 como
`0008`. Ninguno está en QA todavía: el deploy aplica las dos migraciones.

| Ticket | Historia | Estado |
|---|---|---|
| KAN-233 | El comprador elige la pasarela de pago (Webpay o PayPal) en el ecommerce y en la app (`PASARELAS`, `GET /pagos/metodos`); sin migración | 🔄 [entrada](../cambios/2026-12-11-pasarela-elegible.md) — en `dev-smy`, pendiente de desplegar |
| KAN-234 | Correo real (SMTP con Brevo o Gmail) y plantillas de correo administrables desde el admin (`MAIL_REDIRIGIR_A` para la demo) | 🔄 [entrada](../cambios/2026-12-11-correo-real-y-plantillas.md) — migración `0007`; en `dev-smy`, pendiente de desplegar |
| KAN-235 | Tareas programadas configurables desde el admin: planificador en el backend (`SCHEDULER_ENABLED`), candado, historial y "Ejecutar ahora"; permiso `gestionar_tareas` | 🔄 [entrada](../cambios/2026-12-11-tareas-programadas.md) — migración `0008`; en `dev-smy`, pendiente de desplegar (al activarlo en QA se quitan del crontab las líneas de jobs) |
| KAN-236 | Carga de la lista de precios con IA (foto, PDF o texto) en Mis productos, con simulación antes de aplicar (`ANTHROPIC_API_KEY`, `IA_EXTRACTOR`); sin migración | 🔄 [entrada](../cambios/2026-12-11-lista-de-precios-con-ia.md) — en `dev-smy`, pendiente de desplegar |
| KAN-259 | El proveedor nuevo entra en revisión con acceso restringido (solo documentos, perfil y `/auth/me`; lo demás 403 `PROVEEDOR_EN_REVISION`), sube sus documentos y el admin los abre con permisos (`GET /proveedor/documentos/:id/archivo`, `GET /proveedores/:id/documentos/:documentoId/archivo`) para aprobarlo. Antes un proveedor nuevo nunca podía ser aprobado; sin migración | 🔄 [entrada](../cambios/2026-12-11-proveedor-en-revision.md) — en la rama `kan-259-proveedor-revision`, pendiente de PR y deploy |

## Asignados al equipo el 11-12

Tickets nuevos con lo que falta en el sistema, repartidos según los roles del
informe: Benjamín, ecommerce y calidad; Sebastián, API y administración. Las
ramas parten de `main` después del merge del PR #36 y entran por PR.

| Ticket | Historia | Responsable | Cuándo |
|---|---|---|---|
| KAN-238 | Regresión manual en QA con `DEMO-12-12-CHECKLIST-QA.md` después del deploy | Benjamín | Antes del 12-12 |
| KAN-239 | Protección de `main` y `dev` con los checks Node y E2E obligatorios, sin exigir revisiones (Benjamín es el administrador del repo) | Benjamín | Después del deploy del PR #36 |
| KAN-240 | Medir la cobertura de pruebas en CI, sin bloquear al principio. ✅ Finalizado el 11-12 ([entrada](../cambios/2026-12-11-cobertura-de-pruebas-en-ci.md)) | Benjamín | Ahora |
| KAN-241 | Búsquedas sin resultado en el panel del proveedor (analítica del plan Premium). ✅ Finalizado el 11-12 ([entrada](../cambios/2026-12-11-busquedas-sin-resultado-para-el-proveedor.md)) | Benjamín | Ahora |
| KAN-226 | Vencer las órdenes impagas y devolver su stock (ver abajo; necesita migración, así que no entra en el deploy del 12-12) | Sebastián | Ahora |
| KAN-242 | Health-check de disponibilidad que pruebe MySQL y Redis | Sebastián | Ahora |
| KAN-243 | Plan del proveedor y control de acceso por plan. **Decidido el 11-12:** Básico, Premium ($29.990) y Empresa ($59.990 + IVA); falta el plan en la organización, `requirePlan`, el tope mensual de IA del Básico (con migración), el cobro con la liquidación y el aviso del fin de la gracia ([PLANES-DEL-PROVEEDOR.md](../negocio/PLANES-DEL-PROVEEDOR.md#qué-falta-para-implementarlo)) | Sebastián | Ahora |
| KAN-244 | Escaneo de seguridad en CI (CodeQL, `pnpm audit`, Trivy) | Sebastián | Ahora |

## Pendiente transversal

- **KAN-226, vencer órdenes impagas y devolver su stock (después del
  12-12).**
  - **Problema:** el stock se descuenta al confirmar la orden, antes de
    pagar. Si el pago se rechaza o se abandona, la orden queda en
    `pendiente_pago` para poder reintentar, y su stock queda reservado para
    siempre.
  - **Propuesta:** estado "cancelada" (migración nueva: `0005` y `0006` ya
    son de KAN-228 y KAN-230) y un job que venza las
    órdenes impagas pasadas N horas y devuelva el stock.
- **KAN-231, precios por presentación (unidad, caja) y por volumen.
  ⚠ NO iniciar: requiere decisión.** Avance posterior a la presentación del
  12-12. En Jira tiene prioridad Low y las etiquetas `post-presentacion` y
  `no-iniciar`. El modelo vigente sigue siendo KAN-212: un precio por caja
  por oferta.
  - **Por qué:** hoy no se puede publicar "1 unidad a $12.990 y caja de 4 a
    $48.960", porque la segunda oferta da `OFERTA_DUPLICADA`.
  - **Antes de empezar:** el equipo tiene que cerrar la
    [decisión abierta 20](../decisiones/DECISIONES-ABIERTAS.md#20-precios-por-presentación-y-por-volumen-kan-231),
    que tiene las opciones, la migración y el impacto.
- **KAN-232, documentos tributarios por proveedor. ⚠ NO iniciar: requiere
  decisión y contador.** Avance posterior a la presentación del 12-12. En
  Jira tiene prioridad Low y las etiquetas `post-presentacion` y
  `no-iniciar`. El modelo vigente sigue siendo el simulado de KAN-153: un
  documento por el total con el RUT de la plataforma y una guía por envío.
  - **Propuesta:** cada proveedor factura su venta al comprador, Cotizapp
    factura la comisión y todo se gestiona desde el admin.
  - **Antes de empezar:** cerrar la
    [decisión abierta 21](../decisiones/DECISIONES-ABIERTAS.md#21-documentos-tributarios-por-proveedor-kan-232)
    y validarla con un contador.
- **Lo que quedó de la incorporación de proveedores** (KAN-227, KAN-228 y
  KAN-230 cerrados, ver arriba):
  - Cámara del celular como lector de códigos para el inventario (KAN-230):
    necesita una dependencia nativa de escaneo en `apps/mobile`.
  - Cobro por plan (KAN-230): hoy el inventario es una vista previa del plan
    Empresa, sin gating ni cobro.
- Commitear lo de KAN-140, KAN-142, KAN-143, el catálogo mobile y los tests/lint de
  Angular, que están en el working tree de `dev-smy`.
- Traer `main` a `dev-smy` (trae el compose secuencial de Sebastián).
- Tarea mensual `pnpm db:particiones` en Aiven y en las bases locales (ver
  [../desarrollo/OPERAR-LA-BASE.md](../desarrollo/OPERAR-LA-BASE.md)). En QA
  la corre el cron desde el 2026-12-10 (KAN-163).
