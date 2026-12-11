# Búsquedas sin resultado para el proveedor

**Fecha:** 2026-12-11 · **Épica:** KAN-88 (plataforma) · **Ticket:** KAN-241 ·
**Rama:** `dev-benjaycosas`

## Antes

Las búsquedas sin resultado solo se veían en los dashboards del administrador
y del editor de catálogo (`dashboard.use-cases.ts`, KAN-223), sumando toda la
plataforma. Son parte de la analítica avanzada del plan Premium
(`docs/negocio/PLANES-DEL-PROVEEDOR.md`), pero el proveedor no las veía.

## Qué cambió

- **Endpoint nuevo:** `GET /proveedor/demanda/busquedas-sin-resultado?desde&hasta`.
  - Usa el mismo permiso (`publicar_precio_stock`), la organización del token
    y el mismo rango que `/proveedor/demanda`: por defecto los últimos 30
    días, en días de Chile.
  - Caso de uso: `busquedasSinResultadoProveedor` en application.
- **Filtro por comuna**
  (`AnaliticaRepository.terminosSinResultadosEnCobertura`):
  - La comuna de cada búsqueda es la del evento. Si no la trae, se usa la de
    la dirección de la organización del comprador.
  - Se cuenta solo si el proveedor la cubre, por comuna o por región. Una
    búsqueda anónima y sin comuna no se cuenta.
- **Filtro por categoría** (`categoriaDelTermino` y
  `AnaliticaRepository.vocabularioDeMisCategorias`). Una búsqueda sin
  resultado no trae categoría, porque no hubo producto, así que se relaciona
  por texto:
  - Las categorías que vende son las de sus ofertas no borrador, más su
    categoría padre.
  - El término se relaciona con ellas si una de sus palabras clave coincide
    con el nombre de una de esas categorías o de un producto del catálogo en
    ellas. Palabra clave: 4 letras o más, sin números, tildes ni palabras
    vacías como "sin", "extra" o "kilo". Coincide en singular o plural, o si
    una empieza con la otra (5 letras o más).
  - Ejemplo: "leche sin lactosa" → "Leche entera" → Leches y cremas.
- **Respuesta:**
  - `totalEnCobertura`: todas las búsquedas sin resultado de sus comunas.
  - `enMisCategorias`: las que además se relacionan con lo que vende.
  - `terminos`: los 10 más buscados, con su categoría, 3 comunas y cuántas
    comunas más.
- **Ecommerce:** en "Demanda y cobertura" se agregó el bloque "Lo que buscan y
  no encuentran", con el mismo período de la pantalla (30 o 90 días).
  - Cada término muestra su categoría, sus comunas, las veces y una barra, y
    abajo el resumen "N de M".
  - Se carga aparte: si falla, el resto de la pantalla sigue y tiene su propio
    "Reintentar".

## Por qué así

- **Sin cambios en la ingesta ni migraciones a un día de la demo.** El
  ticket pide filtrar por categoría, pero el evento no la guarda.
- **Alternativa descartada:** guardar la categoría filtrada en la búsqueda.
  Solo serviría para búsquedas futuras hechas dentro de una categoría.
- **Límite conocido de la aproximación por texto:** un término sin ninguna
  palabra en común con el catálogo no se relaciona. Por ejemplo,
  "mantequilla" no aparece aunque el proveedor venda lácteos. Se prefirió
  perder algunos antes que mostrar términos que no tienen que ver.
- **El resumen "N de M"** deja ver cuánto queda fuera.

## Pruebas

- **Infraestructura** (`analitica.repository.test.ts`, contra el MySQL local
  dentro de una transacción que se revierte): eventos en enero de 2027.
  - Solo cuentan las comunas cubiertas: Concepción no.
  - Sin comuna en el evento, se usa la de El Fogón (Ñuñoa).
  - Un anónimo sin comuna y una búsqueda con resultados no cuentan.
  - El vocabulario trae la categoría, su padre y sus productos.
- **Application** (`panel-proveedor.use-cases.test.ts`, 3 casos):
  - relación por palabra clave, tildes y plurales;
  - totales y top 10 con comunas;
  - 403 sin proveedor.
- **Backend** (`ordenes.test.ts`): 401, 403, 200 con el filtro, y 400 con un
  rango inválido.
- **Ecommerce** (`demanda.spec.ts`, 4 casos): bloque con términos y resumen,
  los dos vacíos, error con reintento sin afectar el resto, y
  `textoComunas`.
- **Con la API real y Los Andes** (base local):
  - en 30 días, vacío (los datos de búsquedas son de septiembre y octubre);
  - en 90 días, "harina integral" (21 veces, Harinas) y "leche sin lactosa"
    (17 veces, Leches y cremas): 38 de 93 búsquedas sin resultado de sus
    comunas. "levadura" y "mantequilla" quedan fuera.
- **Resultados de la suite:**
  - domain, application, infrastructure y backend: tipos, lint y pruebas en
    verde (backend: 221);
  - ecommerce: 243 pruebas en verde, `ng lint` y `tsc` sin errores.
- **Datos de la base local:** tres pruebas existentes de
  `analitica.repository.test.ts` comparan contra todos los eventos de la base
  y fallaron por 3 eventos que dejaron las pruebas en el navegador de ese
  día. Se borraron esos eventos y pasaron las 15.

## Archivos

- `packages/domain/src/entities/analitica.entity.ts` y
  `repositories/analitica.repository.ts`: `TerminoSinResultadosEnCobertura`,
  `VocabularioCategoria` y los dos métodos.
- `packages/infrastructure/src/repositories/analitica.repository.ts` y
  `test/analitica.repository.test.ts`.
- `packages/application/src/use-cases/panel-proveedor.use-cases.ts` y su test.
- `apps/backend/src/routes/panel-proveedor/index.ts` y
  `routes/ordenes/ordenes.test.ts`.
- `apps/ecommerce/src/app/core/proveedor/panel-proveedor.service.ts` y
  `features/proveedor/demanda.component.{ts,html,css}` y `demanda.spec.ts`.
- `apps/backend/README.md`, `apps/ecommerce/README.md`,
  `docs/arquitectura/ARQUITECTURA.md` y las épicas KAN-88 y KAN-85.
