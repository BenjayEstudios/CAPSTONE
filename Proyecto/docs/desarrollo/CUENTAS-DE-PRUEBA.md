# Cuentas de prueba

Las crea `pnpm --filter @cotizapp/infrastructure db:seed` (ver
[OPERAR-LA-BASE.md](OPERAR-LA-BASE.md)). Mobile en modo fake usa una copia
de los mismos datos (`apps/mobile/lib/core/fake/seed.dart`), así que las
cuentas sirven igual con o sin backend.

**Clave de todas:** `Cotizapp.2026` (constante `CLAVE_PRUEBA` en
`packages/infrastructure/src/db/seed/seed.ts`). Están cargadas en local y en
QA (droplet, ver [OPERAR-LA-BASE.md](OPERAR-LA-BASE.md#base-de-qa-droplet-de-digital-ocean)).

| Correo | Rol | Organización | Para qué sirve |
|---|---|---|---|
| admin@cotizapp.test | admin_general | Cotizapp | Panel de administración. Mobile lo rechaza (rol interno). |
| catalogo@cotizapp.test | editor_catalogo | Cotizapp | Catálogo maestro y categorías en el admin-site. Su dashboard es el de catálogo (salud del catálogo y búsquedas sin resultado), sin órdenes (KAN-223). |
| soporte@cotizapp.test | soporte | Cotizapp | Moderación y soporte (admin-site, cuando exista). |
| ventas@losandes.test | proveedor | Los Andes Food Service | Distribuidor principal de la demo (mejor calificado, 4,67). |
| pedidos@vallecentral.test | proveedor | Valle Central Mayorista | Distribuidor con peor calificación (3,80), para contrastar en el comparador. |
| comercial@frigosur.test | proveedor | FrigoSur | Tercer distribuidor (4,40). |
| contacto@laspalmas.test | proveedor (invitado) | Las Palmas | Cuenta **en revisión**: prueba el rechazo de cuentas no activas. Tiene sus tres documentos (carpeta tributaria, resolución sanitaria y vigencia) pendientes: aprobando los tres en el admin-site se puede aprobar el proveedor. |
| compras@elfogon.test | comprador | Restaurante El Fogón | Comprador principal de la demo. |
| compras@dulcehogar.test | comprador | Pastelería Dulce Hogar | Segundo comprador. |

El rol administrador se llama `admin_general` en todos los seeds (KAN-223):
este (`db:seed`, el principal), el de arranque del MySQL de Docker
(`DataBase/init/02-seed.sql`, solo con volumen vacío; generado desde este mismo seed, con las mismas cuentas) y el
que crea solo un administrador para una base sin demo (`db:seed:admin`).

**Metabase local (KAN-221).** La cuenta de administrador de Metabase es
`metabase@cotizapp.test`, con la misma clave. No está en la base de
Cotizapp: la crea `DataBase/bi/armar-tableros.py` en el Metabase del
computador (ver [METABASE.md](METABASE.md)).

En mobile con `USE_FAKES=true`, el login muestra dos tarjetas de acceso
rápido: **Comprador · El Fogón** y **Distribuidor · Los Andes**.

## Qué datos hay

7 organizaciones, 9 usuarios, 17 productos en 15 categorías, 34 ofertas (cada
producto con 1 a 3 proveedores a precios distintos), 11 órdenes
multiproveedor entre septiembre y octubre de 2026 (9 entregadas, 1 en
preparación, 1 recién pagada), 16 calificaciones (los dos envíos de
`CM-10010` quedan sin calificar, para probar calificar), cortes de
liquidación semanales, DTE, cobertura, documentos, analítica, auditoría y
casos de moderación.

Los IDs son fijos: se pueden referenciar desde los frontends y los tests.

Producto bueno para mostrar el comparador: **Aceite vegetal maravilla**
(Los Andes: caja de 4 bidones a $49.960 = $12.490 c/u, ★ 4,7, 24 h vs.
Valle Central: caja de 3 bidones a $38.670 = $12.890 c/u, ★ 3,8, 48 h). El
precio de la oferta es el de la caja (KAN-212): la caja de Valle Central es
más barata, pero el bidón de Los Andes sale $400 menos, y por eso gana en el
comparador.

Alerta de precio sobre la competencia (KAN-213): entra como **Los Andes**
(`ventas@losandes.test`). Su **Harina sin polvos de hornear** está a $22.490
el saco contra $20.990 de Valle Central: $1.500 (7,1 %) más, sobre el umbral
de $1.049 (el mayor entre $1.000 y 5 % del más barato). Aparece en "Requiere
atención" del panel del ecommerce, en "Cómo se compara tu precio" y en la
pestaña Alertas de mobile. Su **Posta negra** ($12.490 contra $11.490 de
FrigoSur) queda justo en el borde ($1.000 = umbral) y no avisa. Valle Central
y FrigoSur no tienen alertas.

## Rearmarlas

```bash
cd Proyecto
pnpm --filter @cotizapp/infrastructure db:migrate
pnpm --filter @cotizapp/infrastructure db:seed
```

El seed **vacía todas las tablas** antes de cargar. Contra una base remota
(Aiven) se niega a correr salvo con `-- --allow-remote`.
