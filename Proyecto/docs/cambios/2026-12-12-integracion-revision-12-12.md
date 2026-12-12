# Integración de las ramas de la revisión del 12-12

- **Fecha:** 2026-12-12
- **Épicas:** KAN-85, KAN-86, KAN-87, KAN-88
- **Tickets:** KAN-259, KAN-245 (órdenes del proveedor), KAN-245 a 251, KAN-240 y KAN-241 (dev-benjaycosas) y los de cada rama (ver sus entradas)
- **Rama:** `worktree-agent-a2cac572568ecdce7`, creada desde `dev-smy` (`0b2f0f7`). No se subió:
  la sube el agente git.

## Qué se integró

Seis agentes trabajaron en paralelo el 12-12, cada uno en su rama local y
todas basadas en `e791583`. Las cinco primeras se fusionaron una por una, con commits de merge
`--no-ff`, en este orden. La rama con migración fue primero, para resolver
el resto sobre el schema final. La sexta (órdenes del proveedor) terminó después y se fusionó al final, sobre todo lo anterior.

| Orden | Rama | Commit | Qué trae | Entrada |
|---|---|---|---|---|
| 1 | `worktree-agent-aafd4d35b7130e56c` | `9d16afc` | KAN-259: documentos del proveedor (inicio de actividades), nómina de pago en Excel y depósito anticipado. **Migración `0009`** | [entrada](2026-12-12-documentos-y-liquidaciones-anticipadas.md) |
| 2 | `worktree-agent-a9d228d942bd9d4c3` | `2bfadd0` | KAN-86: despublicar productos (Frutas y verduras fuera del seed), pendientes en el menú, filtros, Órdenes y Reembolsos, BI descriptivo | [entrada](2026-12-12-despublicar-pendientes-y-filtros-del-admin.md), [BI](2026-12-12-bi-descriptivo-y-tecnologia-emergente.md), [órdenes](2026-12-12-ordenes-y-reembolsos-admin.md) |
| 3 | `worktree-agent-aab168c43e4c7fd9c` | `1206865` | KAN-88: recuperar contraseña, política de 12, ojito, RUT y teléfono, Mi perfil, aviso del SII | [entrada](2026-12-12-cuenta-y-seguridad.md) |
| 4 | `worktree-agent-a1bd8d24ffefc3c04` | `03f5310` | KAN-85: bienvenida y `/tienda`, carro lateral, categorías verticales, sin stock oculto | [entrada](2026-12-12-ux-tienda-del-comprador.md) |
| 5 | `worktree-agent-a4f898928155dde9d` | `ceffde3` | KAN-87: app mobile | [entrada](2026-12-12-mobile-revision-de-diseno-y-funciones.md) |
| 6 | `worktree-agent-a4f90101c4cf66d1c` | `5bc9ac5` | Órdenes del proveedor (KAN-245): detalle `/proveedor/ventas/:envioId`, anulación de productos con reembolso parcial, badge y aviso de nueva orden, correos `estado_pedido` y `productos_anulados`, filtros en la URL. Trae el merge de `origin/dev-benjaycosas` (`1e46973`: KAN-245 a 251, KAN-241, KAN-240). **Migración `0009_anulacion_lineas`, renumerada a `0010`** | [entrada](2026-12-12-ordenes-del-proveedor.md) |

Antes de fusionar, la rama avanzó de `e791583` a `0b2f0f7` (`dev-smy`, con
los dos commits de KAN-205), sin conflictos.

## Conflictos y cómo se resolvieron

En todos se conservó el comportamiento de **ambos** lados.

| Archivo | Ramas | Resolución |
|---|---|---|
| `docs/cambios/README.md` | todas | Todas las filas del 12-12, en orden de fusión |
| `apps/admin-site/src/app/features/README.md` | KAN-259, KAN-86, KAN-88 | Se tomó la fila más reciente de cada módulo. `proveedores` y `liquidaciones` quedaron de KAN-259; `login` y `recuperar-clave` de KAN-88; el resto de KAN-86. `usuarios` junta el texto de KAN-86 y el de KAN-88 |
| `apps/admin-site/README.md` | KAN-86, KAN-88 | Ambas secciones |
| `apps/backend/src/routes/index.ts` | KAN-86, KAN-88 | `...cuentaRoutes` y `...pendientesRoutes` en el arreglo |
| `admin-site/.../ordenes/ordenes-list.component.html` | KAN-86, KAN-88 | Bloque rediseñado de KAN-86 con el `title` del chip "Simulado" de KAN-88, que es el aviso del SII |
| `admin-site/.../usuarios/usuarios.component.spec.ts` | KAN-86, KAN-88 | Lo crearon ambas. Quedó un archivo con los dos `describe`: Editar, Suspender y filtros de KAN-86; RUT y teléfono de KAN-88 |
| `ecommerce/.../cuenta/vender.component.{html,ts}` | KAN-88, KAN-85 | El panel decorativo pasa a ser `<app-panel-cuenta variante="distribuidor">` de KAN-85. Los imports suman `CampoClaveComponent` y `RequisitosClaveComponent` de KAN-88. El texto del paso 2 del panel dice "inicio de actividades" (KAN-259) |
| `ecommerce/src/app/shared/README.md` | KAN-88, KAN-85 | Ambas listas |
| `packages/infrastructure/test/catalogo.repository.test.ts` | KAN-86, KAN-85 | Quedan los tests de ambos lados. El de "sin stock" de KAN-85 usaba la palta, que KAN-86 archivó, y ahora usa la **bebida cola** (la única ficha publicada con una sola oferta visible) |
| `DataBase/init/02-seed.sql` | KAN-259, KAN-86 | No se resolvió a mano: se regeneró con `generar-schema-init.sh --probar` |

### Conflictos de la 6ª rama (órdenes del proveedor)

| Archivo | Resolución |
|---|---|
| `migrations/meta/{_journal.json,0009_snapshot.json}` y `0009_anulacion_lineas.sql` | Se conservó la `0009` de KAN-259 y se borró la de la rama. Las 3 columnas de `orden_linea` se regeneraron con `pnpm db:generate --name anulacion_lineas` sobre el schema integrado: `0010_anulacion_lineas.sql`, con el mismo SQL y sin SQL a mano |
| `domain/dtos/plantilla-correo.dto.ts` (+ test), `application/use-cases/correos.ts`, `plantillas-correo.use-cases.test.ts`, test de rutas `plantillas-correo` | Quedan las 8 plantillas en este orden: las 4 de siempre, `revision_documento_proveedor`, `nomina_liquidaciones` (KAN-259), `estado_pedido` y `productos_anulados` (órdenes). Los tests fijan las 8 y renderizan todas |
| `backend/src/routes/index.ts` | `...cuentaRoutes`, `...pendientesRoutes` y `...ventasProveedorRoutes` |
| `ecommerce/src/app/app.component.{ts,html,css}` | El botón del carro lateral (KAN-85) y "Mi panel" con el badge de órdenes por preparar; `<app-carro-drawer>` y `<app-aviso-nueva-venta>`; en el pie, Tienda, Términos y Privacidad |
| `ecommerce/.../proveedor/panel-proveedor.component.ts` | La estructura de KAN-259 (banner de revisión con progreso, aviso de suspendida) con la pestaña Calificaciones y el badge de Órdenes de la rama |
| `ecommerce/src/app/features/README.md` | La tabla de la rama, con `inicio`, `tienda`, `carro` y `cuenta` al día (bienvenida, tienda, carro lateral, Mi perfil) |
| `CLAUDE.md` | Migraciones `0000`–`0010`; en pagos, la fórmula de KAN-259 (con la comisión de anticipo) más el párrafo de la anulación |
| `infrastructure/README.md`, `docs/decisiones/README.md`, `docs/cambios/README.md` | Ambos lados |

Además, dos ajustes después del merge, ambos por tests que fallaban:

- **`AvisosVentasService`** (badge y aviso de nueva orden) consultaba `GET /proveedor/ventas/resumen` también con la empresa **suspendida**. El backend responde 403 `PROVEEDOR_SUSPENDIDO` y el test de KAN-259 (hd-10) exige que el panel suspendido no haga llamadas. Ahora solo consulta con la empresa activa: ni en revisión ni suspendida.
- **`legal.spec.ts`**: el pie tiene ahora el enlace Tienda (KAN-85) antes de Catálogo.

**Contrato con la app mobile.** Se verificó contra el backend real con una orden pagada (CM-90012):
- `GET /proveedor/ventas/resumen` trae `{porDespachar, enPreparacion, pendientes, ultima: {envioId, ordenId, folio, cliente, fecha}}`.
- `GET /proveedor/ventas/:envioId` trae `puedeAnular`, `cliente.contacto`, `lineas[].anulada: {en, motivo, motivoTexto, detalle}`, `montos: {productos, anulado, despacho, despachoDevuelto, comision, recibes}`, `historial[]: {fecha, tipo, texto, usuario}` y `calificacion`.
- `POST /proveedor/ventas/:envioId/anular` responde `201 {estado, monto, despachoDevuelto, reembolso: {resultado}, correo}`. Sin detalle con `otro` da 400 y una segunda anulación da 409 `ENVIO_NO_ANULABLE`.

Coincide con lo que la app lee (`apps/mobile/API_CONTRACT.md` y `ventas_proveedor_data.dart`). No hubo que cambiar la app.

Lo que git fusionó solo también se revisó: `CLAUDE.md`,
`application/use-cases/index.ts`, `seed.ts`, `app.routes.ts` (`/tienda`,
`/mi-perfil` y las rutas de recuperación conviven) y `usuarios.component.{ts,html}`.

## Coherencias cruzadas que se corrigieron

- **Inicio de actividades en todo.** Después de la `0009`, el enum de
  `proveedor_documento.tipo` ya no acepta `carpeta_tributaria`, pero
  `datos-qa` (regenerado por KAN-86) seguía insertando ese tipo. Re-aplicarlo
  en QA habría fallado. Se corrigió `datos-qa/generar.ts` y se regeneró
  `01-organizaciones-y-usuarios.sql`: cambian 6 líneas y el resto sale igual.
  También se corrigieron el panel de `/vender`, el ejemplo de
  `apps/mobile/API_CONTRACT.md`, un comentario del fake de la app,
  `dbDiagram.sql`, `INFRA-COMO-CODIGO.md` e `INCORPORACION-DE-PROVEEDORES.md`.
- **Frutas y verduras despublicada también en la app.** En
  `apps/mobile/lib/core/fake/seed.dart`, la categoría 4 queda `oculta`, la
  palta y el tomate `archivado` y sus 4 ofertas `pausada`, igual que
  `seed.ts`. Se ajustaron los tests de la app que fijaban conteos y montos
  del seed: 14 productos, 13 categorías y el nuevo total del carro.
- **Carro de El Fogón.** En `seed.ts`, la tercera línea era el tomate de
  Valle Central, que tras KAN-86 aparecía como "no disponible" en el carro de
  la demo. Ahora son 2 cajas de **lentejas 6 mm** de Valle Central
  ($24.900 la caja), en `seed.ts` y en el fake de la app
  (`seedCarroElFogon`). El total del carro queda en **$156.870**.
- **Catálogos de documentos y bancos en la web.** El ecommerce
  (`catalogos-proveedor.ts`, tipos de `panel-proveedor.service.ts`) y el
  admin-site (`proveedores.models.ts`) tenían copias a mano. Ahora los leen de
  `packages/domain` con los alias `@cotizapp/documentos-proveedor` y
  `@cotizapp/bancos` de su `tsconfig.json`. Es el mismo mecanismo que
  `@cotizapp/reglas-cuenta` de KAN-88. Los dos archivos de domain no importan
  nada, y así lo dice un comentario al inicio de cada uno. El build de nginx
  los compila porque copia `packages/` (`COPY . .`). Se probó con
  `pnpm build` de ambas apps.
- **Política de contraseña.** Ningún seed ni test de las otras ramas crea
  claves que la incumplan: los seeds usan `Cotizapp.2026` (13 caracteres,
  con mayúscula, minúscula, número y símbolo) y los tests de cambio de clave
  usan `Cotizapp#2027`.
- **Contenedor de 1680 px.** El panel del proveedor ocupa el ancho del
  contenedor: el dashboard reparte sus tarjetas y no se ve roto. Documentos y
  Liquidaciones mantienen un ancho de lectura de unos 900 px alineado a la
  izquierda. A 1920 px queda espacio libre a la derecha, sin solaparse ni
  cortarse. No se cambió.

## Migración final

Hay dos migraciones nuevas, una por tema:

- **`0009_docs_y_liquidaciones_anticipadas`** (KAN-259):
  - tabla nueva `liquidacion_corrida`;
  - `proveedor_documento.tipo`, con SQL a mano en 3 pasos: amplía el enum, pasa las filas a `inicio_actividades` y quita el valor viejo;
  - columnas nuevas `organizacion.tipo_cuenta_bancaria`, y en `liquidacion`: `tipo`, `comision_anticipo` y `corrida_id`;
  - `UPDATE` a mano de la descripción de la tarea `liquidaciones`.
- **`0010_anulacion_lineas`** (órdenes del proveedor): `orden_linea.anulada_en`, `motivo_anulacion` y `detalle_anulacion`, todas NULL. En su rama era `0009_anulacion_lineas`; se regeneró como `0010` con `db:generate` sobre el schema integrado. Es el mismo SQL y no tiene SQL a mano.

Verificación:

- `pnpm db:generate` sobre el schema integrado: "No schema changes, nothing to migrate".
- `generar-schema-init.sh --probar`: 11 migraciones aplicadas y 0 pendientes sobre `01-schema.sql` + `02-seed.sql`.
- `01-schema.sql` suma las 3 columnas y la fila de la `0010` en `__drizzle_migrations`. `02-seed.sql` se regeneró: frutas archivadas, `inicio_actividades` y el carro nuevo.

## Variables nuevas para QA

- **`LIQUIDACIONES_CORREO_BANCO`** (KAN-259): hasta 5 casillas, separadas por
  coma, que reciben el Excel de cada nómina. Es **opcional**: vacía, no se
  envía, y el Excel se baja desde el admin.
  - El compose de producción ya la pasa.
  - `cargar-secretos.sh` tiene la sección 6, "Nómina de pago de
    liquidaciones", y la acepta en `--desde`. Valida 1 a 5 correos, porque el
    backend no arranca con una lista inválida.
  - `guardar-secretos-local.sh` también la pide.
  - Documentada en [CARGAR-SECRETOS-QA.md](../desarrollo/CARGAR-SECRETOS-QA.md).
- **`ADMIN_SITE_URL` y `ECOMMERCE_URL`:** el compose de producción ya las arma
  con `PUBLIC_SCHEME`, `ADMIN_DOMAIN` y `APP_DOMAIN`, así que no hay que
  cargarlas. Desde el 12-12 los enlaces de recuperación de contraseña
  dependen de ellas. Se documentó en CARGAR-SECRETOS-QA.md. No se cambió
  ningún valor de QA.

## Pendiente en QA (no se ejecutó nada)

- **Despublicar Frutas y verduras:**
  `packages/infrastructure/scripts/qa/2026-12-12-despublicar-frutas-y-verduras.sql`
  (KAN-86). Es idempotente, busca la categoría por slug y espera el OK de
  Samuel.
  - Pausa solo las ofertas `publicada`; el seed también pausa las
    `borrador`.
  - Si el carro abierto de El Fogón en QA todavía tiene el tomate, esa línea
    queda como "no disponible" hasta que el comprador la quite.
- **La `0009` y la `0010` las aplica el deploy.** Pasa las filas `carpeta_tributaria` a
  `inicio_actividades` conservando su revisión. Si se quiere volver a
  revisarlas, el `UPDATE` opcional está en
  [DECISIONES-CERRADAS](../decisiones/DECISIONES-CERRADAS.md#inicio-de-actividades-reemplaza-a-la-carpeta-tributaria-2026-12-12).
- **`datos-qa/01-*.sql`** ya trae `inicio_actividades`. Re-aplicarlo después
  de la `0009` solo actualiza la URL y el texto del caso de moderación.

## Cómo se probó

Contra una base propia en el MySQL de Docker (`cotizapp_integ1212`, migrada
y sembrada, borrada al terminar):

| Qué | Resultado |
|---|---|
| `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm check-types`, `pnpm build` | verdes |
| domain | 55 tests |
| application | 621 tests |
| infrastructure (contra la base local) | 248 tests |
| backend | 272 tests |
| ecommerce (Karma) | 315 tests |
| admin-site (Karma) | 296 tests |
| mobile `flutter analyze` / `flutter test` | sin issues / 253 (+2 omitidos) |

Los conteos son de la integración completa, con la 6ª rama. Con las cinco primeras eran: application 604, infrastructure 242, backend 267 y ecommerce 246.

**Prueba real.** Backend en `:8000`, ecommerce en `:4200` y admin en
`:4300`, con capturas:

- **Comprador:** login de El Fogón y `/tienda`, con 14 productos y sin Frutas
  y verduras. El carro lateral tiene las 3 líneas disponibles y suma
  $156.870. `/mi-perfil` y `POST /auth/recuperar` funcionan: el correo trae el
  enlace `/restablecer-clave`.
- **Proveedor:** Los Andes ve Documentos con "Inicio de actividades" aprobado
  y Liquidaciones con "Pedir depósito anticipado". El dashboard se probó a
  1920 px.
- **Admin:** el Dashboard tiene el análisis descriptivo y los badges de
  pendientes. El catálogo maestro muestra la palta, el tomate y los guantes
  como "Despublicado". La ficha de Las Palmas tiene el checklist de tres
  documentos con los nombres que vienen de domain. Liquidaciones muestra las
  columnas Tipo y Comisión anticipo.
- **API:** `GET /catalogo/productos/14` responde 404 y `?q=palta` no trae
  nada.
- **Órdenes del proveedor** (con la 6ª rama; base `cotizapp_integ1212b`):
  - El Fogón compró su carro y pagó con la pasarela simulada: CM-90012, $156.870.
  - FrigoSur ve el badge "1 orden por preparar" en Mi panel y en Órdenes, la lista filtrada y el detalle.
  - FrigoSur anuló su producto por "Producto dañado": devuelve $69.930 con nota de crédito, su parte queda cancelada y el comprador recibe el correo `productos_anulados`.
  - Los Andes anuló por API: 201, nota de crédito y correo.
  - El comprador ve la anulación en `/pedidos/12`.
  - El admin ve CM-90012 en Órdenes y en Reembolsos, y las 8 plantillas.
  - A 1920 px el panel y la tabla de órdenes usan el contenedor de 1680 px sin desbordar; a 390 px la tabla de órdenes se ve completa.

## Archivos que tocó la integración (además de los merges)

- `.gitignore` en la raíz del repo, nuevo, con `.turbo/`. Turborepo dejaba
  `CAPSTONE/.turbo/` sin ignorar.
- `Proyecto/CLAUDE.md`
- `DataBase/dbDiagram.sql`
- `DataBase/init/02-seed.sql`
- `apps/admin-site/tsconfig.json`
- `apps/admin-site/src/app/core/models/proveedores.models.ts`
- `apps/admin-site/src/app/features/README.md`
- `apps/ecommerce/tsconfig.json`
- `apps/ecommerce/README.md`
- `apps/ecommerce/src/app/core/proveedor/{catalogos-proveedor,panel-proveedor.service}.ts`
- `apps/ecommerce/src/app/features/cuenta/{vender.component.*,panel-cuenta.component.ts}`
- `apps/mobile/API_CONTRACT.md`
- `apps/mobile/lib/core/fake/{seed,seed_operacion}.dart`
- 8 tests de `apps/mobile/test/features/{carro,catalogo,checkout,ofertas,ordenes}/`
- `packages/domain/src/entities/{banco,proveedor-documento}.entity.ts`, solo
  el comentario.
- `packages/infrastructure/datos-qa/{generar.ts,01-organizaciones-y-usuarios.sql}`
- `packages/infrastructure/src/db/seed/seed.ts`
- `packages/infrastructure/test/catalogo.repository.test.ts`
- `infra/deploy/{cargar-secretos.sh,guardar-secretos-local.sh,README.md}`
- `docs/arquitectura/{MODELO-DE-DATOS,INFRA-COMO-CODIGO}.md`
- `docs/desarrollo/CARGAR-SECRETOS-QA.md`
- `docs/negocio/INCORPORACION-DE-PROVEEDORES.md`
- `apps/ecommerce/src/app/core/proveedor/avisos-ventas.service.ts` y `features/legal/legal.spec.ts` (6ª rama);
- `docs/arquitectura/MODELO-DE-DATOS.md` (fila de la `0010`);
- esta entrada y su fila en el índice.
