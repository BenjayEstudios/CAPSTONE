# Arquitectura

Cómo son las cosas hoy. La historia de cómo llegaron a serlo vive en
[../cambios/](../cambios/README.md).

| Archivo | Qué contiene |
|---|---|
| [ARQUITECTURA.md](ARQUITECTURA.md) | Monorepo, capas y regla de dependencia, cada app (backend, ecommerce, admin-site, mobile) e infraestructura. |
| [PAGOS-COURIER-E-INTEGRACIONES.md](PAGOS-COURIER-E-INTEGRACIONES.md) | Pasarela de pago, courier, API para proveedores con token y webhook, reglas compartidas de edición de ofertas (también la carga con IA, KAN-236) y lo que se engancha al pago aprobado. |
| [COLA-DE-TRABAJOS.md](COLA-DE-TRABAJOS.md) | Cola de trabajos con Redis + BullMQ (KAN-237): puerto y adaptadores, correos del pago, webhooks con la tabla de entregas como outbox, barrido de huérfanas y agotados. |
| [ESCALADO.md](ESCALADO.md) | Cómo está desplegado hoy, qué lo ata a un solo servidor y en qué etapas crecería en DigitalOcean. |
| [MODELO-DE-DATOS.md](MODELO-DE-DATOS.md) | Base MySQL: tablas, migraciones, cliente de base de datos y tests de repositorios. Es el índice del modelo: lo demás está en los dos archivos siguientes. |
| [MODELO-INDICES-Y-ANALITICA.md](MODELO-INDICES-Y-ANALITICA.md) | Índices y restricciones especiales, precio por caja, `evento_analitico` particionada y las consultas de analítica de los paneles. |
| [MODELO-TABLAS-DEL-PROVEEDOR.md](MODELO-TABLAS-DEL-PROVEEDOR.md) | Calificaciones, integración de proveedores (token y webhook) e inventario del proveedor. |

El modelo entidad-relación completo (DBML) es
[`DataBase/dbDiagram.sql`](../../DataBase/dbDiagram.sql); las notas de cada
tabla explican sus decisiones.
