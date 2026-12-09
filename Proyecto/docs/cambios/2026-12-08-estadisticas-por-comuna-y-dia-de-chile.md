# Estadísticas del proveedor: `porComuna`, días de Chile y 403 al comprador

**Fecha:** 2026-12-08 · **Épica:** KAN-88 · **Ticket:** KAN-218 (app mobile
KAN-134)

## De dónde viene

- El 2026-11-21 se portaron sobre un `main` de esa fecha los pendientes del
  backend de `dev-smy`
  ([entrada](2026-11-21-pendientes-backend-sobre-main.md)), pero quedaron sin
  commitear en la carpeta `capstone-port` (rama `port/pendientes-backend`).
- De ese trabajo, **calificaciones recibidas** y **`TRUST_PROXY`** ya
  llegaron a `main` de otra forma (KAN-200 y la config de Benjamín/Sebastián),
  así que **no se portaron**.
- Este cambio trae solo `porComuna` y los días de Chile, y suma el 403 que esa
  entrada dejó pendiente.

## Qué cambió

1. **`porComuna` en `GET /estadisticas/proveedor`** (aditivo):
   - forma: `[{ comunaId, comuna, vistas, clicks, cubre }]`;
   - son las mismas vistas y clicks de `porOferta`, agrupadas por
     `evento_analitico.comuna_id` (sin los NULL) y ordenadas por vistas desc;
   - `cubre` = el proveedor tiene `proveedor_cobertura` para la comuna o para
     toda su región;
   - viene de `EventoAnaliticoRepository.conteoPorComuna` (nuevo).
2. **Visitas por día de Chile** en `/estadisticas/plataforma` y
   `/estadisticas/proveedor`:
   - antes se agrupaba por día UTC, y los eventos de 21:00 a 24:00 de Chile
     caían en el día siguiente;
   - `conteoPorDia` y `conteoPorOfertaDia` devuelven `hora: 'AAAA-MM-DDTHH'`
     (hora UTC) en vez de `fecha`;
   - la aplicación pasa cada hora a su día de Chile con `diaChileDeHora`;
   - el rango sale de `resolverRangoChile` (medianoche de Chile a medianoche
     de Chile, con horario de verano), que usa `fechaChile`, `inicioDiaChile`
     y `sumarDias` de `liquidaciones.use-cases.ts`;
   - no se usa `CONVERT_TZ` porque las bases no tienen cargadas las zonas
     horarias de MySQL;
   - **`resolverRango` sigue en UTC** para `ventasProveedor` y
     `demandaProveedor`.
3. **403 a un comprador en `GET /estadisticas/proveedor`:**
   - antes recibía `200` vacío, porque también tiene `ver_ordenes_propias`;
   - ahora el caso de uso relee la organización del token con
     `ProveedorRepository.buscarPorId` (que solo devuelve organizaciones tipo
     proveedor) y responde `403 FORBIDDEN` sin leer eventos;
   - la firma `estadisticasProveedor(deps)(query, proveedorId)` no cambia: se
     suma la dependencia `proveedorRepository`;
   - se mantiene el `403` para un token sin organización.

## Cómo se portó

- Los cuatro archivos de analítica (`eventos-analiticos.use-cases.ts` y su
  test, el puerto y el repositorio de eventos) seguían idénticos en `main` a
  la base del port, así que el diff se aplicó tal cual.
- El test de integración se separó del `pendientes-backend.repository.test.ts`
  del port quitando la parte de calificaciones.
- El test de ruta del port se completó con el caso del comprador.

## Tests

- `packages/application/src/use-cases/eventos-analiticos.use-cases.test.ts`:
  conteos por hora UTC, medianoche de Chile, `porComuna`, `resolverRangoChile`,
  `resolverRango` en UTC y el 403 a una organización que no es proveedor.
- `apps/backend/src/routes/estadisticas/proveedor.test.ts` (nuevo):
  `porComuna`, días de Chile, 403 sin organización y 403 a un comprador.
- `packages/infrastructure/test/estadisticas-proveedor.repository.test.ts`
  (nuevo, contra la MySQL local): conteos por hora y `conteoPorComuna`.

## Archivos

- `packages/domain/src/repositories/evento-analitico.repository.ts`
- `packages/application/src/use-cases/eventos-analiticos.use-cases.ts` y su
  test
- `packages/infrastructure/src/repositories/evento-analitico.repository.ts`
  y `test/estadisticas-proveedor.repository.test.ts`
- `apps/backend/src/routes/estadisticas/index.ts` y `proveedor.test.ts`
- `apps/backend/README.md`, `docs/arquitectura/ARQUITECTURA.md` y
  `apps/mobile/API_CONTRACT.md`
