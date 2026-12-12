# features

Pantallas de negocio del ecommerce, una carpeta por área. Cada componente es
standalone y se carga con lazy loading desde `app.routes.ts` (no hay
`<feature>.routes.ts` por carpeta). Los servicios HTTP y los tipos viven en
`core/`; lo compartido entre pantallas, en `shared/`.

Comprador y distribuidor comparten esta misma app. La administración del
sitio (aprobación de distribuidores, categorías, moderación, métricas
globales) vive en `apps/admin-site`, no acá.

| Carpeta | Qué tiene | Tickets |
|---|---|---|
| `tienda` | Portada y tienda del comprador (`/`; `/tienda` redirige): franja de bienvenida que se puede cerrar, panel vertical de categorías, carruseles y catálogo | revisión del 2026-12-12 |
| `como-funciona` | `/como-funciona`: la explicación completa (propuesta, cómo funciona, para compradores y distribuidores, mayor diferencia de precio); fue la bienvenida en `/` (`inicio`) hasta el 2026-12-12 | KAN-89, revisión del 2026-12-12 |
| `catalogo` | Catálogo con filtros y búsqueda | KAN-90, KAN-91 |
| `producto` | Ficha con el comparador en tabla y lado a lado | KAN-92, KAN-93 |
| `carro` | Carro multiproveedor: página `/carro` y carro lateral (`carro-drawer`, 2026-12-12) | KAN-94, revisión del 2026-12-12 |
| `checkout` | Checkout único, pago (Webpay o PayPal) y su resultado | KAN-95, KAN-233 |
| `pedidos` | Mis pedidos, detalle con seguimiento del courier y calificar el envío | KAN-96, KAN-98, KAN-99, KAN-215 |
| `cuenta` | Ingresar, registro, recuperar y restablecer clave, Mi perfil (`/mi-perfil`) y "Vender en Cotizapp" | KAN-97, KAN-100, cuenta y seguridad (2026-12-12) |
| `proveedor` | Panel del distribuidor: dashboard, productos, inventario, órdenes con su detalle (página `/proveedor/ventas/:envioId`, anulación de productos con reembolso), badge y aviso de nueva orden, filtros en la URL, clientes, calificaciones, demanda, perfil, cobertura, documentos, liquidaciones, integraciones e importaciones | KAN-101 a 111, KAN-227, KAN-228, KAN-230, KAN-236, KAN-245, KAN-246, revisión del 2026-12-12 |
| `legal` | Política de privacidad y Términos (borrador para la demo) y la página 404 de la ruta comodín | KAN-247 |
| `status` | `/estado`: verifica que el front llega al backend | — |

El detalle de cada pantalla está en el [README del ecommerce](../../../README.md).
