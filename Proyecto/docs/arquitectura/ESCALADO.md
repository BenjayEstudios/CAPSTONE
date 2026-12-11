# Escalado

Cómo está desplegado Cotizapp hoy y qué cambia, en orden, si crece la
demanda. La primera sección describe el estado actual; las etapas son un
plan, no algo implementado. Ninguna etapa requiere rehacer el sistema.

## Hoy

- **Un solo droplet de DigitalOcean** (1 vCPU, 1 GB, 25 GB de disco) con
  nginx, backend y MySQL en contenedores (`infra/docker-compose.prod.yml`).
  Detalle en [ARQUITECTURA.md](ARQUITECTURA.md#infraestructura).
- **El backend no guarda sesión en memoria:** la autenticación es un JWT y
  todo el estado del negocio está en MySQL. Eso permite tener varias copias
  del backend.
- **Dos excepciones que atan el backend al servidor:**
  - Las imágenes y documentos se guardan en el disco del droplet
    (`STORAGE_DRIVER=local`). El punto de extensión para DigitalOcean Spaces
    ya está previsto en `apps/backend/src/lib/storage.ts`.
  - El límite de intentos (login, registro, eventos) se lleva en memoria
    (`src/lib/rate-limit.ts`). Con varias copias el límite sería por copia.
- **Redis opcional (KAN-237):** con `REDIS_URL`, los correos del pago y el
  despacho de los webhooks van por una cola BullMQ (servicio `redis` del compose, perfil `redis`, 64 MB).
  Funciona con varias copias del backend: BullMQ reparte los trabajos sin
  duplicarlos. Apagado por defecto
  ([COLAS-Y-REINTENTOS.md](../desarrollo/COLAS-Y-REINTENTOS.md)).

## Etapas

| Etapa | Cuándo | Qué se hace |
|---|---|---|
| 1. Vertical | La CPU o la memoria del droplet se saturan | Agrandar el droplet. Es un cambio de minutos y no toca el código. |
| 2. Base aparte | La base compite con el backend por memoria, o hacen falta respaldos administrados | Mover MySQL a la base administrada de DigitalOcean, con respaldos y nodo de reserva. Las réplicas de lectura sirven al BI (Metabase) y a los reportes sin cargar la principal. |
| 3. Archivos en Spaces | Antes de tener más de una copia del backend | Implementar el adaptador `spaces` del almacenamiento, con CDN para las imágenes. Resuelve además la [decisión abierta 19](../decisiones/DECISIONES-ABIERTAS.md#19-documentos-del-proveedor-en-una-url-pública) (documentos privados). |
| 4. Horizontal | Un droplet grande ya no alcanza o se quiere tolerar la caída de uno | Varias copias del backend detrás del balanceador de carga de DigitalOcean. Mover el límite de intentos y la cola de trabajos a Redis administrado. |
| 5. Módulos aparte | El módulo de inventario o las integraciones generan mucha carga propia | Separarlos en su propio servicio o en una cola de trabajos, compartiendo la base y el catálogo maestro. |

Los datos de cada proveedor ya se separan por organización
(`organizacionId`), así que sumar proveedores no cambia el diseño: son más
filas, no más bases.

## Qué mirar para decidir

`infra/deploy/vigilar.sh` ya revisa el health-check, los contenedores, el
disco, la RAM y el swap, y avisa cuando cambia el estado (KAN-163). Los umbrales para pasar de etapa se fijan con datos reales de uso,
no antes.

## Costos

No se crea ningún recurso pagado hasta que haga falta. Los precios de cada
servicio se revisan en la página de DigitalOcean al momento de decidir.
