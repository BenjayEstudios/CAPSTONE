# Despublicar productos, pendientes en el menú, usuarios y filtros del admin

**Fecha:** 2026-12-12 · **Épica:** KAN-86 · **Tickets:** KAN-116, KAN-118,
KAN-114, KAN-121, KAN-124, KAN-167 (revisión de Samuel antes de la
presentación)

Este archivo cubre los puntos 1, 2, 5 y 6 de la revisión. El análisis
descriptivo del Dashboard está en
[2026-12-12-bi-descriptivo-y-tecnologia-emergente.md](2026-12-12-bi-descriptivo-y-tecnologia-emergente.md).
Órdenes y Reembolsos están en
[2026-12-12-ordenes-y-reembolsos-admin.md](2026-12-12-ordenes-y-reembolsos-admin.md).

## 1. Despublicar y publicar productos

### Qué cambió

- **Catálogo maestro:** cada fila tiene **Despublicar** o **Publicar**. Hay
  selección múltiple (casilla por fila y "todos los de esta página") con una
  barra **N seleccionados · Despublicar · Publicar · Quitar selección**.
- **Acciones masivas:**
  - **Despublicar los que no tienen imagen**.
  - **Despublicar la categoría completa**, cuando hay una categoría filtrada.
    Incluye sus subcategorías.
- **Filtro rápido "Sin imagen"** (`?sinImagen=1`) y botón "Limpiar filtros".
- **Motivo obligatorio:** toda acción pide un motivo, que queda en la
  auditoría. En las masivas, antes de confirmar se dice cuántos productos
  cambian ("Se despublicarán 14 productos").
- **Resultado:** se muestra cuántos cambiaron y cuáles quedaron sin cambios,
  agrupados por motivo.
- **Endpoint:** `POST /productos/publicacion`, con permiso `crear_producto`.
  Body:
  - `accion`: `despublicar` o `publicar`;
  - `motivo`: de 3 a 300 caracteres;
  - y **uno** de estos dos:
    - `ids`: hasta 500;
    - `seleccion`: `{ sinImagen?: true, categoriaId? }`, hasta 2.000 fichas.

  Responde `{ accion, solicitados, cambiados[], omitidos[{ id, nombre, motivo }] }`.
- **`GET /productos`** acepta `sinImagen=true`.

### Por qué así

**Se reutilizó el estado `archivado`** de KAN-222, sin crear un concepto nuevo:

- **En la tienda:** el catálogo, la búsqueda, la ficha pública (404, que el
  ecommerce ya muestra como "no encontrado" amable), el resumen de la portada,
  las sugerencias y el carro filtran por `producto.estado = 'publicado'`. Una
  ficha despublicada desaparece de todo eso y no se puede comprar.
- **Lo que se conserva:** la ficha, sus ofertas, las órdenes, las
  liquidaciones y la analítica siguen intactas.
- **En el admin** el estado se muestra como **"Despublicado"**.
- **No hizo falta migración.**

**Reglas de cada acción:**

- **Despublicar** solo cambia lo que está `publicado`.
- **Publicar** pasa por `validarPublicable`: imagen principal y precio de
  referencia, igual que `PATCH /productos/:id`. Una ficha del seed sin foto
  queda "sin cambios" con el motivo "falta imagen principal".
- **Las ofertas no se tocan:** al volver a publicar, todo vuelve como estaba.

**Auditoría:** cada ficha que cambia deja una fila `editar` en `auditoria_log`,
en la misma transacción que el `UPDATE` (con `SELECT … FOR UPDATE`):

- `datos_despues = { operacion: despublicar_producto | publicar_producto, estado, motivo, masivo? }`.
- Lo que otra sesión cambió entre la lectura y la escritura queda como
  omitido.

**Arquitectura:** la regla vive en
`application/use-cases/publicacion-productos.use-case.ts`. El puerto es
`PublicacionProductosRepository`, separado de `ProductoRepository` para no
romper los fakes existentes. `DrizzleProductoRepository` implementa los dos.

### Frutas y verduras despublicada

- **Seed:** `CATEGORIAS_ARCHIVADAS` en
  `packages/infrastructure/src/db/seed/catalogo.ts` pasa a ser un `Map` con
  motivo por categoría y suma la 4 (Frutas y verduras). El seed y `datos-qa`
  hacen lo mismo que KAN-222:
  - categoría oculta;
  - fichas archivadas;
  - ofertas pausadas;
  - una fila de auditoría por ficha con el motivo "Frutas y verduras no
    corresponde al rubro".
- **Archivos regenerados:**
  - `DataBase/init/02-seed.sql`, con `generar-schema-init.sh` (01-schema no
    cambió);
  - `datos-qa/02-productos-y-ofertas.sql`: 10 fichas archivadas y 17 ofertas
    pausadas.

  `03-ordenes.sql` y `04-analitica.sql` salen idénticos.
- **IDs de auditoría:** las filas nuevas de datos-qa van desde 4900, para no
  pisar auditoría creada a mano en QA si se re-aplica el archivo. Las de
  "Aseo" siguen en 1030 y siguientes.
- **Efecto en el seed:**
  - productos visibles: 16 → **14** (salen la palta y el tomate);
  - categorías activas: 14 → **13**.
- **Para QA (no se ejecutó):**
  `packages/infrastructure/scripts/qa/2026-12-12-despublicar-frutas-y-verduras.sql`.
  - Es idempotente y busca la categoría por slug.
  - Audita, archiva las fichas, pausa las ofertas y oculta la categoría con
    sus subcategorías, en una transacción. Al final imprime un resumen.
  - Se probó dos veces seguidas sobre una copia local: la segunda pasada no
    hizo nada.
  - Lo corre Samuel o el agente infra, con su OK.
- **Ojo en QA:** Huerta del Maipo solo vende frutas y verduras, así que queda
  sin ofertas visibles.

## 2. Contadores de pendientes en el menú

- **Endpoint:** `GET /admin/pendientes`, con `requireAuth` + `requireSesion`.
  - Solo atiende a organizaciones `interna`; otro tipo de organización recibe 403.
  - Responde solo las claves de los módulos que el permiso del usuario deja
    ver:

    | Clave | Qué cuenta | Permiso |
    |---|---|---|
    | `moderacion` | Casos abiertos | `aprobar_proveedor` |
    | `proveedores` | Proveedores en revisión, o activos con documentos pendientes de revisar | `aprobar_proveedor` |
    | `ordenes` | **Con problema:** pago fallido sin pagar, o pagadas hace más de 48 h (`HORAS_ATRASO_DESPACHO`) sin despachar | `ver_todas_ordenes` |
    | `reembolsos` | Casos de moderación tipo reembolso abiertos, más notas de crédito cuya devolución en la pasarela falló | `emitir_reembolso` |
    | `liquidaciones` | Por pagar | `liquidar_proveedor` |

  - Cada clave es un `COUNT` sobre columnas con índice, pedido en paralelo.
    Responde con `Cache-Control: no-store`.
- **Admin-site:**
  - `core/navigation/pendientes.service.ts` pide los números al entrar, en
    cada navegación y cada 60 s, y no pide si la pestaña está oculta.
  - El intervalo corre fuera de la zona de Angular, para no dejar la app
    "inestable".
  - Un error deja los números anteriores.
- **El badge:**
  - es un círculo al lado del label, y sobre 99 muestra "99+";
  - el enlace se anuncia como "Moderación, 3 casos abiertos";
  - sin pendientes no aparece.
- **Órdenes:** tiene el filtro **"Con problema"** (`?problema=1`, y
  `GET /admin/ordenes?problema=1`), con la misma regla que el contador. Un test
  de integración comprueba que dan el mismo número.

## 5. Usuarios: Editar y Suspender

**Lo que se comprobó contra un backend local:**

- **Suspender:**
  - pide confirmación;
  - registra `suspender` en la auditoría;
  - el token que el usuario ya tenía deja de servir (401 en `/auth/me` y en
    rutas con permiso);
  - el login responde `CREDENCIALES_INVALIDAS`.
- **Reactivar** vuelve a dejarlo entrar.
- **Filtros:** estado, rol, búsqueda y organización llegan al backend y
  filtran.

**El problema de "Editar":** el formulario aparece arriba del listado. Al
pulsar **Editar** en una fila de más abajo quedaba fuera de la vista y parecía
no hacer nada.

**Arreglos:**

- El formulario se lleva a la vista y enfoca el primer campo.
- Después de guardar, suspender o reactivar aparece un aviso de qué se hizo.
  Por ejemplo, "Se suspendió a X: ya no puede iniciar sesión…".
- El texto sobre 2FA, que estaba desactualizado, ahora explica que se pide un
  código por correo.
- Tests nuevos: `usuarios.component.spec.ts`.

## 6. Filtros en el resto de los módulos

| Módulo | Agregado | Dónde se filtra |
|---|---|---|
| Catálogo | "Sin imagen" y "Limpiar filtros" | Backend (`sinImagen`) |
| Categorías | Búsqueda por nombre o slug (sin tildes), estado y "Limpiar filtros". Mientras se filtra no se reordena. Cada categoría raíz trae "Ver productos", que abre el catálogo filtrado | Cliente (`filtrarArbol`) |
| Moderación | Búsqueda en el detalle o por número de caso o de entidad, y "Limpiar filtros" | Backend (`GET /moderacion/casos?q=`) |
| Auditoría | "ID del registro" y nombres legibles de entidad (incluye "Lista de precios con IA") | Backend (`GET /auditoria?entidadId=`) |
| Plantillas de correo | Búsqueda y estado (activas, inactivas, editadas) | Cliente (`filtrarPlantillas`) |
| Tareas programadas | Resultado del historial (correctas, con error, en curso) | Backend (`GET /tareas-programadas/ejecuciones?estado=`) |

Proveedores y Liquidaciones no se tocaron (son de otro agente).

## Archivos

- **Backend:**
  - `apps/backend/src/routes/productos/{publicacion.ts,publicacion.test.ts,index.ts}`
  - `apps/backend/src/routes/pendientes/{index.ts,pendientes.test.ts}`
  - `apps/backend/src/routes/index.ts`
  - `apps/backend/src/routes/ordenes/admin-list.test.ts`
- **domain:**
  - `packages/domain/src/dtos/{producto,moderacion,auditoria,tarea-programada,admin-ordenes}.dto.ts`
  - `packages/domain/src/repositories/{producto,pendientes,moderacion,auditoria,tarea-programada,admin-ordenes,index}.repository.ts`
- **application:**
  - `packages/application/src/use-cases/{publicacion-productos.use-case.ts,publicacion-productos.use-case.test.ts,pendientes.use-case.ts,pendientes.use-case.test.ts,listar-productos.use-case.ts,admin-ordenes.use-cases.ts,index.ts}`
- **infrastructure, repositorios:**
  - `packages/infrastructure/src/repositories/{producto,pendientes,moderacion,auditoria,tarea-programada,admin-ordenes,index}.repository.ts`
- **infrastructure, tests:**
  - `packages/infrastructure/test/{catalogo,oferta,pendientes,filtros-admin}.repository.test.ts`
- **Seed, datos de QA y script:**
  - `packages/infrastructure/src/db/seed/{catalogo,seed}.ts`
  - `packages/infrastructure/datos-qa/{generar.ts,02-productos-y-ofertas.sql}`
  - `packages/infrastructure/scripts/qa/2026-12-12-despublicar-frutas-y-verduras.sql`
  - `DataBase/init/02-seed.sql`
- **Admin-site:**
  - `catalogo/*`
  - `shell/*`
  - `core/navigation/{modulos.config.ts,pendientes.service.ts}`
  - `usuarios/*`
  - `categorias/*`
  - `moderacion/*`
  - `auditoria/*`
  - `plantillas-correo/*`
  - `tareas-programadas/{historial-ejecuciones.*,tareas-programadas.service.ts}`
  - `ordenes/{ordenes-list.*,ordenes.util.ts,ordenes.service.ts,ordenes.service.spec.ts}`
  - modelos en `core/models/`

## Pendiente

- **App mobile:** su modo fake (`apps/mobile/lib/core/fake/seed.dart`) todavía
  tiene la palta y el tomate. Lo debe replicar el agente mobile.
- **Documentos con conteos del seed:** los que citan "16 productos visibles"
  (presentación, demo) quedan con el número anterior.
- **QA:** el script de frutas y verduras espera el OK de Samuel.
