# Datos de QA

Datos de prueba **adicionales** para la base de QA (el MySQL del droplet
`cotizapp-dev`), para que parezca un marketplace con movimiento: más
proveedores, compradores, productos, ofertas, órdenes de los últimos 3 meses,
calificaciones y analítica. Van **encima del seed** (`pnpm db:seed`), nunca en
su lugar.

Solo hay datos inventados: los correos son `@*.test` y la clave de todas las
cuentas es la del seed (`Cotizapp.2026`).

## Archivos

| Archivo | Qué carga |
|---|---|
| `01-organizaciones-y-usuarios.sql` | 5 proveedores (Huerta del Maipo, Panificadora Los Aromos, Distribuidora Andina, Carnes Austral y Pesquera Caleta Sur, esta última **en revisión** con documentos pendientes) y 5 compradores (casino, hotel, cafetería, minimarket, food truck), con su usuario, dirección, cobertura, puntos de retiro, documentos, auditoría de aprobación y el caso de moderación del alta pendiente |
| `02-productos-y-ofertas.sql` | 75 productos en las 15 categorías (2 en borrador; los 8 de "Aseo y desechables" (KAN-222) y, desde el 2026-12-12, los 10 de "Frutas y verduras" archivados, con sus ofertas pausadas), ofertas de 1 a 3 proveedores por producto (también sobre productos del seed), historial de precios, 2 ofertas pausadas y una sobre el tope de referencia con su caso de moderación. El precio de cada oferta es el de **una caja** (precio por unidad x unidades por caja, KAN-212); el tope se compara por unidad |
| `03-ordenes.sql` | 42 órdenes del 21-ago al 18-nov de 2026 con sus envíos, líneas, liquidaciones semanales, guías/facturas/nota de crédito, calificaciones y 2 carros abiertos. Estados: 34 entregadas, despachadas, en preparación, pagada, 2 pendientes de pago (una con pago fallido) y una reembolsada |
| `04-analitica.sql` | ~4.250 eventos (vistas, clicks con conversión y búsquedas, algunas sin resultados) del 21-ago al 19-nov de 2026 |
| `generar.ts` | El generador de los cuatro `.sql` |

Cuentas nuevas, todas con clave `Cotizapp.2026`:

| Correo | Rol | Organización |
|---|---|---|
| ventas@huertadelmaipo.test | proveedor | Huerta del Maipo |
| pedidos@losaromos.test | proveedor | Panificadora Los Aromos |
| comercial@andina-dist.test | proveedor | Distribuidora Andina |
| ventas@carnesaustral.test | proveedor | Carnes Austral |
| contacto@caletasur.test | proveedor (invitado) | Pesquera Caleta Sur (en revisión) |
| abastecimiento@casinolibertadores.test | comprador | Casino Los Libertadores |
| compras@hotelplazaprovidencia.test | comprador | Hotel Plaza Providencia |
| hola@cafebarrioitalia.test | comprador | Café Barrio Italia |
| donlucho@minimarket.test | comprador | Minimarket Don Lucho |
| pedidos@lapicarodante.test | comprador | La Picá Rodante |

## Reglas que cumplen

- **Solo DML**: `INSERT ... AS nuevo ON DUPLICATE KEY UPDATE`. Nada de
  DDL, `DELETE`, `TRUNCATE` ni filas del seed modificadas.
- **Idempotentes**: cada archivo es una transacción; aplicarlo dos veces no
  duplica ni falla, y si se cambió el generador, la segunda pasada actualiza
  las filas.
- **IDs reservados**: 1000-4999 en todas las tablas, salvo
  `evento_analitico`, que usa desde 10000 (el seed ocupa 1-2002). Lo que el
  equipo cree a mano en QA toma IDs por encima del último cargado; si algún
  día se agregan filas aquí, que sea dentro del rango y sin pisar lo creado
  a mano.
- **Coherentes con el seed**: mismas reglas de montos que
  `src/db/seed/seed.ts` (subtotal = suma de líneas, despacho 0 si es retiro o
  supera el umbral de despacho gratis, comisión del proveedor, liquidaciones
  por semana lun-dom en UTC). Las entregas de Los Andes, Valle Central y
  FrigoSur no caen en las semanas que el seed ya liquidó (31-ago a 18-oct),
  para no repetir cortes. Folios de DTE propios (guías 2001+, facturas 6001+,
  notas de crédito 7001+).
- **Productos archivados** (KAN-222): las categorías de
  `CATEGORIAS_ARCHIVADAS` (`src/db/seed/catalogo.ts`) salen con la ficha
  archivada y todas sus ofertas pausadas, también la que compite sobre los
  guantes del seed. Las órdenes, liquidaciones, calificaciones y la analítica
  se generan con el estado que tenían en su fecha (publicadas), así que el
  historial no cambia; los carros abiertos nunca llevan esas ofertas. Una
  auditoría `editar` por ficha deja el motivo (IDs 1030+ para Aseo; desde 4900
  para las categorías archivadas después, como Frutas y verduras el
  2026-12-12, para no pisar auditoría creada a mano en QA). En una base de QA
  ya cargada, Frutas y verduras se aplica con
  `scripts/qa/2026-12-12-despublicar-frutas-y-verduras.sql` (idempotente). La categoría misma
  queda **oculta** desde el seed (datos-qa no crea ni toca categorías), así
  que `GET /categorias` no la devuelve.
- **Fechas**: en UTC, como guarda Drizzle, y dentro de las particiones de
  `evento_analitico` (hasta `p202702`). Las imágenes quedan en `NULL`, como en
  el seed.

## Cómo se aplican

Después del seed (y de nuevo cada vez que alguien lo recargue, porque el
seed vacía todas las tablas). Primero el respaldo y después los cuatro
archivos en orden, desde `Proyecto/packages/infrastructure`:

```bash
SSH="ssh -i ~/.ssh/cotizapp_deploy -o UserKnownHostsFile=$HOME/.ssh/known_hosts_cotizapp -o StrictHostKeyChecking=yes -o BatchMode=yes deploy@167.71.17.12"
MYSQL='cd /opt/cotizapp/Proyecto/infra && docker compose -f docker-compose.prod.yml exec -T mysql sh -c "mysql -ucotizapp -p\"\$MYSQL_PASSWORD\" cotizapp"'

$SSH 'mkdir -p ~/respaldos && cd /opt/cotizapp/Proyecto/infra && docker compose -f docker-compose.prod.yml exec -T mysql sh -c "mysqldump -uroot -p\"\$MYSQL_ROOT_PASSWORD\" --single-transaction cotizapp" | gzip > ~/respaldos/antes-datos-qa-$(date +%F-%H%M).sql.gz'
for f in datos-qa/0*.sql; do echo "$f"; $SSH "$MYSQL" < "$f" || break; done
```

Si un archivo falla, su transacción se revierte entera y el `break` corta
los siguientes.

## Cambiar los datos

No editar los `.sql` a mano: cambiar `generar.ts` y regenerar con
`pnpm datos-qa:generar`. Es determinista (semilla fija y bcrypt con sal
fija): generar dos veces da exactamente los mismos archivos, así que el diff
del commit muestra solo lo que cambió. La fecha de referencia (`HOY`,
2026-11-20) está fija en el generador; para "rejuvenecer" los datos se cambia
ahí. Si se agregan columnas al schema, hay que agregarlas también en el
generador, o el `INSERT` las dejará en su valor por defecto.
