# features

Features de negocio, cada una en su propia carpeta con sus rutas
(`<feature>.routes.ts`), componentes, servicios y tipos. Pensadas para
lazy loading vía `app.routes.ts`.

Previstas (según el dominio de Cotizapp — cliente/pyme y distribuidor
comparten esta misma app):

- `catalogo` — exploración y comparador de productos/distribuidores.
- `carro` — carrito multiproveedor.
- `checkout` — pago único (Webpay/MercadoPago sandbox) y detalle consolidado.
- `panel-distribuidor` — perfil, catálogo, precios por volumen, estadísticas.

(La administración del sitio — aprobación de distribuidores, categorías,
moderación, métricas globales — vive en `apps/admin-site`, no acá.)

Hoy existen: `inicio` (bienvenida, `/`), `tienda` (home de productos,
`/tienda`, 2026-12-12), `catalogo` (catálogo y búsqueda), `producto` (ficha y
comparador), `carro` (`/carro` y el carro lateral), `checkout`, `pedidos`,
`cuenta`, `proveedor` (panel del distribuidor) y `status`. El detalle de cada
una está en el README del ecommerce.
