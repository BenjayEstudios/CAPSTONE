# Épicas — Cotizapp

El plan del proyecto vive en Jira, en cuatro épicas. Un archivo por épica,
con su alcance, el estado de cada ticket y lo pendiente.

Se llaman épicas y no fases porque así está armado el backlog, y porque
"Fase" ya es el nombre de las etapas del ramo (`Fase1/`).

Al cerrar un ticket: actualizar su fila en el archivo de la épica y, si
cambia el resumen, esta tabla. La entrada de qué se hizo va en
[../cambios/](../cambios/README.md).

## Estado general

| Épica | Contenido | Responsable | Estado |
|---|---|---|---|
| [KAN-85](EPICA-KAN-85-ecommerce-web.md) | Ecommerce web: sitio de compra del cliente y panel web del proveedor | Benjamín González | ✅ Todos sus tickets listos: el lado del cliente (cuenta, inicio, catálogo, búsqueda, ficha con comparador, carro, checkout con Webpay, confirmación, mis pedidos y calificaciones, KAN-89 a 99) y el panel del proveedor (alta, dashboard, publicar oferta, mis productos, cómo se compara tu precio, órdenes de venta, clientes, demanda, perfil de empresa, cobertura, documentos y liquidaciones, KAN-100 a 111) |
| [KAN-86](EPICA-KAN-86-admin-site.md) | Página administradora | Sebastián Ramírez | ✅ Sus 15 tickets listos (KAN-112 a 124, 166 y 167): login con 2FA, shell por permisos, dashboard, moderación, proveedores, catálogo maestro, categorías, órdenes, reembolsos, usuarios, roles y permisos, liquidaciones y auditoría; en producción en `admin.cotizapp.duckdns.org` |
| [KAN-87](EPICA-KAN-87-app-mobile.md) | App mobile para comprador y distribuidor | Samuel Alarcón | 🔄 Los 14 tickets listos contra fakes y APK de demo; falta la integración real (bloqueada por `POST /auth/login`). KAN-229 (ofertas del proveedor en la app) cerrado el 2026-12-10 |
| [KAN-88](EPICA-KAN-88-plataforma.md) | Plataforma: BD, API, infraestructura, pagos, QA | Equipo | 🔄 BD casi completa e infra servible; API sin empezar. Incorporación de proveedores cerrada el 2026-12-10: Excel de ofertas (KAN-227), API con token y webhook (KAN-228) e inventario MVP (KAN-230) |

Leyenda: ✅ listo · 🔄 en curso o parcial · ⏳ pendiente.

## Carta Gantt (KAN-207)

Planificación del proyecto completo: Fase 1 y Fase 2 con lo realizado
(fechado con git y [../cambios/](../cambios/README.md)), y Fase 3 con lo
planificado en Jira hasta la presentación del 12-12-2026, con hitos.
Actualizada al 2026-12-09 (incluye lo de la noche del 08-12, PR #27).

| Archivo | Para qué |
|---|---|
| [GANTT-COTIZAPP.xlsx](GANTT-COTIZAPP.xlsx) | **Fuente editable.** Hoja `Tareas` con fechas, estado y fuente de cada fila, más dos Gantt que se dibujan solas desde ella: una por semana (todo el proyecto) y otra por día (Fase 3). |
| [GANTT-COTIZAPP.png](GANTT-COTIZAPP.png) | Imagen para el informe y la presentación. |
| [GANTT-COTIZAPP.pdf](GANTT-COTIZAPP.pdf) | La misma Gantt en PDF. |
| [generar_gantt.py](generar_gantt.py) | Dibuja la imagen y el PDF desde la hoja `Tareas` del Excel (instrucciones en su encabezado). |

La imagen y el PDF **no se actualizan solos**: si cambian las fechas o los
estados en el Excel, hay que correr `generar_gantt.py` y volver a exportarlos
con Chrome. Los conteos de tickets y commits del encabezado están arriba del
script y se cambian a mano.

Estado **Entregado** = listo pero sin cerrar: falta la revisión del equipo
(documentos) o el merge del PR (código).

## Numeración

El export del backlog ([../jira/](../jira/README.md)) usa IDs propios
(`E1`…`E4`, `S001`…`S081`). En Jira las épicas son KAN-85 a KAN-88 y cada
historia es **`S` + 88**: `S037` → KAN-125, `S070` → KAN-158, `S081` →
KAN-169.

Las decisiones que cruzan varias épicas viven en
[../decisiones/](../decisiones/README.md), no acá.
